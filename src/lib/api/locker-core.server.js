import { audit, fail, notify, phashSimilarity } from "@/lib/fv.server";

/**
 * Shared locker logic used by the staff simulator AND the ESP32 HTTP endpoints.
 * Nothing here ever delivers an object to an artist: staff clearance is always required.
 */

export async function validatePass({ db, token, lockerId, actor }) {
  const clean = (token || "").trim();
  if (!clean) throw fail("Missing access token", 400);

  const { sha256 } = await import("@/lib/fv.server");
  const hash = await sha256(clean);
  const passes = await db.entities.AccessPass.filter({ token_hash: hash });
  const pass = passes[0];

  const deny = async (reason, status = 403) => {
    await audit(
      db,
      actor,
      "access_denied",
      "AccessPass",
      pass?.id ?? null,
      { reason, locker_id: lockerId ?? null },
      "critical",
    );
    throw fail(reason, status);
  };

  if (!pass) await deny("Invalid access pass — this code does not exist.", 404);
  if (pass.revoked) await deny("This pass has been revoked.");
  if (pass.used_at) await deny("This pass has already been used. Staff must issue a new one.");
  if (!pass.authorized) await deny("Physical inspection has not been approved for this pass.");
  if (pass.expires_at && new Date(pass.expires_at).getTime() < Date.now()) {
    await deny("This access pass has expired.");
  }

  const submission = await db.entities.Submission.get(pass.submission_id).catch(() => null);
  if (!submission) await deny("The linked submission no longer exists.", 404);

  // Event eligibility is revalidated here: a festival ticket never unlocks a locker directly.
  const { verifiedPassFor } = await import("@/lib/ticket-eligibility.server");
  const festivalPass = await verifiedPassFor(db, submission.user_id, submission.event_id);
  if (!festivalPass) {
    await deny(
      "A verified festival pass for this event is required before locker access. A festival ticket alone never opens a locker.",
    );
  }

  if (submission.status !== "ACCESS_AUTHORIZED" || submission.user_id !== pass.user_id)
    await deny("This submission is not authorized.");
  if (lockerId && pass.locker_id && pass.locker_id !== lockerId) await deny("Use the assigned station.");
  lockerId = pass.locker_id || lockerId;
  let locker = null;
  if (lockerId) {
    locker = await db.entities.Locker.get(lockerId).catch(() => null);
    if (!locker) throw fail("Locker not found", 404);
  } else {
    const lockers = await db.entities.Locker.filter({ event_id: submission.event_id });
    locker = lockers[0] ?? null;
  }
  if (locker && locker.event_id !== submission.event_id) await deny("Wrong festival station.");
  if (!locker) throw fail("No locker is registered for this event.", 409);

  let compartment = null;
  if (pass.compartment_id) {
    compartment = await db.entities.Compartment.get(pass.compartment_id).catch(() => null);
  }

  if (
    pass.compartment_id &&
    (!compartment ||
      compartment.locker_id !== locker.id ||
      compartment.reserved_submission_id !== submission.id ||
      compartment.status !== "reserved")
  )
    await deny("Reservation unavailable.");
  const now = new Date().toISOString();
  const { change } = await import("@/lib/hardware.server");
  const claim = () => change(db.entities.AccessPass, {id:pass.id,authorized:true,revoked:false,used_at:null}, {used_at:now});

  if (!compartment) {
    const available = (await db.entities.Compartment.filter({ locker_id: locker.id, status: "available" })).sort(
      (a, b) => a.compartment_number - b.compartment_number,
    )[0];
    if (!available) throw fail("No compartment is available at this locker.", 409);
    await claim();
    compartment = await db.entities.Compartment.update(available.id, {
      status: "reserved",
      reserved_submission_id: submission.id,
      door_status: "open",
      last_event_at: now,
    });
  } else {
    await claim();
    compartment = await db.entities.Compartment.update(compartment.id, {
      door_status: "open",
      last_event_at: now,
    });
  }

  await db.entities.AccessPass.update(pass.id, {
    compartment_id: compartment.id,
    locker_id: locker.id,
    used_at: now,
  });
  await db.entities.Submission.update(submission.id, { status: "ACCESS_AUTHORIZED" });
  await audit(
    db,
    actor,
    "access_granted",
    "AccessPass",
    pass.id,
    {
      locker: locker.name,
      compartment: compartment.compartment_number,
      submission: submission.id,
      mode: locker.mode,
    },
    "warning",
  );

  return {
    compartment,
    locker,
    submission,
    pass: { ...pass, used_at: now, compartment_id: compartment.id },
    door_seconds: 8,
  };
}

export async function recordDeposit({ db, token, lockerId, depositedImage, phash, weight, doorClosed, actor }) {
  const clean = (token || "").trim();
  if (!clean) throw fail("Missing access token", 400);

  const { sha256 } = await import("@/lib/fv.server");
  const hash = await sha256(clean);
  const pass = (await db.entities.AccessPass.filter({ token_hash: hash }))[0];
  if (!pass) throw fail("Invalid access pass", 404);
  if (!pass.authorized || pass.revoked || !pass.used_at || (lockerId && lockerId !== pass.locker_id))
    throw fail("Deposit not authorized", 403);
  if (!pass.compartment_id) throw fail("No compartment was opened for this pass.", 409);

  const submission = await db.entities.Submission.get(pass.submission_id).catch(() => null);
  if (!submission) throw fail("Submission not found", 404);

  const existing = await db.entities.Deposit.filter({ submission_id: submission.id });
  if (existing.length > 0) throw fail("A deposit is already recorded for this pass.", 409);

  const compartment = await db.entities.Compartment.get(pass.compartment_id).catch(() => null);
  if (!compartment) throw fail("Compartment not found", 404);
  const locker = await db.entities.Locker.get(compartment.locker_id).catch(() => null);

  const clearances = await db.entities.SecurityClearance.filter({
    submission_id: submission.id,
    clearance_type: "physical_inspection",
    result: "approved",
  });
  if (
    !clearances.length ||
    submission.status !== "ACCESS_AUTHORIZED" ||
    compartment.reserved_submission_id !== submission.id ||
    locker?.event_id !== submission.event_id
  )
    throw fail("Inspection or reservation missing", 409);
  const referenceWeight = clearances[0]?.reference_weight ?? null;

  const similarity = phashSimilarity(submission.reference_phash, phash);
  const reasons = [];
  let verdict = "consistent";

  if (similarity === null) {
    verdict = "manual_review";
    reasons.push("No visual hash was available for comparison.");
  } else if (similarity < 70) {
    verdict = "failed";
    reasons.push(`Visual similarity is ${similarity}% — far below the approved reference.`);
  } else if (similarity < 88) {
    verdict = "manual_review";
    reasons.push(`Visual similarity is ${similarity}% — a human check is required.`);
  }

  if (referenceWeight && weight) {
    const delta = Math.abs(referenceWeight - weight) / referenceWeight;
    if (delta > 0.25) {
      if (verdict !== "failed") verdict = "manual_review";
      reasons.push(`Deposited weight differs by ${Math.round(delta * 100)}% from the reference.`);
    }
  }

  if (doorClosed === false) {
    verdict = "failed";
    reasons.push("The door sensor did not confirm closure.");
  }

  const now = new Date().toISOString();
  const deposit = await db.entities.Deposit.create({
    submission_id: submission.id,
    compartment_id: compartment.id,
    locker_id: compartment.locker_id,
    reference_image: submission.reference_images?.[0] ?? null,
    deposited_image: depositedImage ?? null,
    deposited_phash: phash ?? null,
    reference_weight: referenceWeight,
    deposited_weight: weight ?? null,
    similarity_score: similarity,
    similarity_method: "average-hash (aHash 8×8, Hamming)",
    category_match: true,
    door_closed: doorClosed !== false,
    verification_status: verdict,
    verification_notes: reasons.join(" "),
    deposited_at: now,
    mode: locker?.mode ?? "demo",
  });

  await db.entities.Compartment.update(compartment.id, {
    status: verdict === "failed" ? "manual_review" : "occupied",
    door_status: doorClosed === false ? "open" : "closed",
    last_event_at: now,
  });

  await db.entities.Submission.update(submission.id, {
    status: verdict === "consistent" ? "DEPOSITED" : "FINAL_SECURITY_REVIEW",
  });

  await notify(
    db,
    submission.user_id,
    "deposit_confirmed",
    verdict === "consistent" ? "Deposit confirmed" : "Deposit needs a check",
    verdict === "consistent"
      ? `“${submission.title}” is in compartment ${compartment.compartment_number}. Staff perform final clearance before delivery.`
      : `“${submission.title}” was deposited and is held for staff review.`,
    `/gifts/${submission.id}`,
  );

  await audit(
    db,
    actor,
    "deposit_recorded",
    "Deposit",
    deposit.id,
    {
      submission: submission.id,
      compartment: compartment.compartment_number,
      similarity,
      verdict,
      mode: locker?.mode ?? "demo",
    },
    verdict === "consistent" ? "info" : "warning",
  );

  return { deposit, verdict, similarity, reasons, compartment, submission };
}

export async function heartbeat({ db, lockerId, actor }) {
  const locker = await db.entities.Locker.get(lockerId).catch(() => null);
  if (!locker) throw fail("Locker not found", 404);
  const updated = await db.entities.Locker.update(locker.id, {
    connection_status: "online",
    last_heartbeat: new Date().toISOString(),
  });
  return updated;
}

export async function reportError({ db, lockerId, compartmentId, message, actor }) {
  const locker = await db.entities.Locker.get(lockerId).catch(() => null);
  if (!locker) throw fail("Locker not found", 404);

  await db.entities.Locker.update(locker.id, {
    last_error: message || "Hardware error reported",
    connection_status: "online",
    last_heartbeat: new Date().toISOString(),
  });

  if (compartmentId) {
    await db.entities.Compartment.update(compartmentId, {
      status: "out_of_service",
      last_event_at: new Date().toISOString(),
    });
  }

  await audit(
    db,
    actor,
    "hardware_error",
    "Locker",
    locker.id,
    {
      message: message || "Hardware error reported",
      compartment_id: compartmentId ?? null,
    },
    "critical",
  );

  return { ok: true };
}
