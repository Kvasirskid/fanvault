import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, cvConfig, fail, notify, randomToken, requireStaff, secureShuffle, sha256 } from "@/lib/fv.server";

async function signImages(db, images = []) {
  return Promise.all(
    images.map(async (uri) => {
      if (!uri) return null;
      if (uri.startsWith("http") || uri.startsWith("data:image/jpeg;base64,")) return uri;
      try {
        const signed = await db.integrations.Core.CreateFileSignedUrl({ file_uri: uri, expires_in: 3600 });
        return signed.signed_url;
      } catch {
        return null;
      }
    }),
  );
}

async function decorate(db, submission) {
  const images = await signImages(db, submission.reference_images ?? []);
  return { ...submission, signed_images: images.filter(Boolean) };
}

/* ------------------------------------------------------------------ overview */

export const getAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { db } = await requireStaff(context, ["moderator", "organizer"]);

    const [submissions, campaigns, compartments, lockers, deposits, auditPage, artists] = await Promise.all([
      db.entities.Submission.list("-created_date", 500),
      db.entities.ArtistCampaign.list("-created_date", 100),
      db.entities.Compartment.list("-created_date", 200),
      db.entities.Locker.list("-created_date", 20),
      db.entities.Deposit.list("-created_date", 200),
      db.entities.AuditLog.list("-created_date", 12),
      db.entities.Artist.list("-created_date", 100),
    ]);

    const countBy = (status) => submissions.filter((s) => s.status === status).length;
    const compartmentCount = (status) => compartments.filter((c) => c.status === status).length;
    const cv = cvConfig();
    const visionService =
      (await db.entities.AIServiceConfiguration.filter({ service_type: "object_classification" }))[0] ?? null;
    const visionLive = visionService?.mode === "live" && Boolean(visionService.endpoint);

    return {
      counts: {
        total: submissions.length,
        approved: countBy("APPROVED") + countBy("SELECTED") + countBy("ACCESS_AUTHORIZED"),
        pending: countBy("SUBMITTED") + countBy("MANUAL_REVIEW") + countBy("AI_ANALYSIS"),
        rejected: countBy("REJECTED"),
        selected: countBy("SELECTED") + countBy("ACCESS_AUTHORIZED"),
        waitlisted: countBy("WAITLISTED"),
        deposited: countBy("DEPOSITED") + countBy("FINAL_SECURITY_REVIEW"),
        delivered: countBy("DELIVERED"),
        flagged: deposits.filter((d) => d.verification_status !== "consistent").length,
      },
      compartments: {
        total: compartments.length,
        available: compartmentCount("available"),
        reserved: compartmentCount("reserved"),
        occupied: compartmentCount("occupied"),
        manual_review: compartmentCount("manual_review"),
        out_of_service: compartmentCount("out_of_service"),
        offline: compartmentCount("offline"),
      },
      campaigns: campaigns.map((campaign) => ({
        ...campaign,
        approved: submissions.filter((s) => s.campaign_id === campaign.id && s.status === "APPROVED").length,
        selected: submissions.filter(
          (s) =>
            s.campaign_id === campaign.id &&
            ["SELECTED", "ACCESS_AUTHORIZED", "DEPOSITED", "FINAL_SECURITY_REVIEW", "DELIVERED"].includes(
              s.status,
            ),
        ).length,
      })),
      lockers,
      artists,
      recentAudit: auditPage,
      system: {
        cv_configured: cv.configured || visionLive,
        demo_mode: !(cv.configured || visionLive),
        demo_lockers: lockers.filter((l) => l.mode === "demo").length,
      },
    };
  });

/* ---------------------------------------------------------------- review queue */

export const listReviewQueue = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { db } = await requireStaff(context, ["moderator", "organizer"]);
    const rows = await db.entities.Submission.filter(
      { status: { $in: ["SUBMITTED", "MANUAL_REVIEW", "AI_ANALYSIS"] } },
      "created_date",
      60,
    );
    const items = rows.items ?? rows;
    return Promise.all(items.map((item) => decorate(db, item)));
  });

export const reviewSubmission = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().min(1).max(64),
      action: z.enum(["approve", "reject", "request_photos", "flag"]),
      reason: z.string().max(500).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db, profile } = await requireStaff(context, ["moderator", "organizer"]);
    const submission = await db.entities.Submission.get(data.id).catch(() => null);
    if (!submission) throw fail("Submission not found", 404);

    const campaign = await db.entities.ArtistCampaign.get(submission.campaign_id).catch(() => null);
    if (!["SUBMITTED", "AI_ANALYSIS", "MANUAL_REVIEW"].includes(submission.status))
      throw fail("This review is already complete.", 409);
    if (
      !campaign ||
      campaign.artist_id !== submission.artist_id ||
      campaign.event_id !== submission.event_id ||
      campaign.campaign_status === "raffled"
    )
      throw fail("Campaign unavailable for review.", 409);
    let nextStatus = submission.status;
    let resubmitAllowed = false;
    let notification = null;

    if (data.action === "approve") {
      nextStatus = "APPROVED";
      notification = {
        type: "submission_approved",
        title: "Submission approved",
        message: `“${submission.title}” was approved for ${submission.artist_name}. Selection runs after the deadline.`,
      };
    } else if (data.action === "reject") {
      nextStatus = "REJECTED";
      resubmitAllowed = true;
      notification = {
        type: "submission_rejected",
        title: "Submission rejected",
        message: data.reason || "Your submission did not meet the campaign rules.",
      };
    } else if (data.action === "request_photos") {
      resubmitAllowed = true;
      nextStatus = "MANUAL_REVIEW";
      notification = {
        type: "photos_required",
        title: "Additional photographs required",
        message: data.reason || "Staff need clearer photographs before reviewing your creation.",
      };
    } else {
      nextStatus = "MANUAL_REVIEW";
      notification = null;
    }

    await db.entities.Submission.update(submission.id, {
      status: nextStatus,
      reviewed_by: profile.display_name,
      review_reason: data.reason || (data.action === "flag" ? "Flagged for specialist review" : ""),
      resubmit_allowed: resubmitAllowed,
    });

    if (campaign) {
      const approved = await db.entities.Submission.filter({
        campaign_id: campaign.id,
        status: "APPROVED",
      });
      await db.entities.ArtistCampaign.update(campaign.id, { approved_count: approved.length });
    }

    if (notification) {
      await notify(
        db,
        submission.user_id,
        notification.type,
        notification.title,
        notification.message,
        `/gifts/${submission.id}`,
      );
    }
    await audit(
      db,
      context.user,
      `review_${data.action}`,
      "Submission",
      submission.id,
      {
        reason: data.reason ?? null,
        status: nextStatus,
      },
      data.action === "reject" ? "warning" : "info",
    );

    return { ok: true, status: nextStatus };
  });

/* --------------------------------------------------------------------- artists */

export const saveArtist = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().max(64).optional(),
      name: z.string().min(1).max(80),
      genre: z.string().max(60).optional(),
      description: z.string().max(800).optional(),
      image: z.string().max(600).optional(),
      country: z.enum(["RO", "INTL"]).optional(),
      event_id: z.string().max(64).optional(),
      participation_enabled: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db } = await requireStaff(context, ["organizer"]);
    const payload = { ...data };
    delete payload.id;
    const saved = data.id
      ? await db.entities.Artist.update(data.id, payload)
      : await db.entities.Artist.create(payload);
    await audit(db, context.user, data.id ? "artist_updated" : "artist_created", "Artist", saved.id, {
      name: saved.name,
    });
    return saved;
  });

export const saveCampaign = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().max(64).optional(),
      artist_id: z.string().min(1).max(64),
      event_id: z.string().min(1).max(64),
      capacity: z.number().int().min(0).max(10000),
      allowed_categories: z.array(z.string().max(60)).max(20).optional(),
      submission_deadline: z.string().max(40).optional(),
      deposit_deadline: z.string().max(40).optional(),
      selection_date: z.string().max(40).optional(),
      campaign_status: z.enum(["draft", "open", "closed", "raffled"]).optional(),
      rules: z.string().max(1000).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db } = await requireStaff(context, ["organizer"]);
    const artist = await db.entities.Artist.get(data.artist_id);
    const event = await db.entities.Event.get(data.event_id).catch(() => null);

    const payload = {
      artist_id: data.artist_id,
      artist_name: artist.name,
      event_id: data.event_id,
      event_name: event?.name ?? "",
      capacity: data.capacity,
      allowed_categories: data.allowed_categories ?? [],
      submission_deadline: data.submission_deadline || null,
      deposit_deadline: data.deposit_deadline || null,
      selection_date: data.selection_date || null,
      campaign_status: data.campaign_status ?? "open",
      rules: data.rules ?? "",
    };

    const saved = data.id
      ? await db.entities.ArtistCampaign.update(data.id, payload)
      : await db.entities.ArtistCampaign.create(payload);

    await audit(db, context.user, data.id ? "campaign_updated" : "campaign_created", "ArtistCampaign", saved.id, {
      artist: artist.name,
      capacity: payload.capacity,
    });
    return saved;
  });

export const setArtistParticipation = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ artist_id: z.string().min(1).max(64), enabled: z.boolean() }))
  .handler(async ({ data, context }) => {
    const { db, profile, staffRole } = await requireStaff(context, ["organizer", "artist_manager"]);
    if (staffRole === "artist_manager" && profile.artist_id !== data.artist_id) {
      throw fail("You can only manage your own artist profile.", 403);
    }
    const artist = await db.entities.Artist.update(data.artist_id, { participation_enabled: data.enabled });
    await audit(db, context.user, "artist_participation", "Artist", data.artist_id, {
      enabled: data.enabled,
    });
    return artist;
  });

/* ---------------------------------------------------------------------- raffle */

async function issuePass(db, submission, campaign) {
  const token = randomToken(18);
  const tokenHash = await sha256(token);
  const expiresAt = campaign.deposit_deadline || new Date(Date.now() + 7 * 86_400_000).toISOString();
  return db.entities.AccessPass.create({
    submission_id: submission.id,
    user_id: submission.user_id,
    token,
    token_hash: tokenHash,
    authorized: false,
    revoked: false,
    expires_at: expiresAt,
  });
}

export const closeCampaign = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ campaign_id: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const { db, profile } = await requireStaff(context, ["organizer"]);
    const campaign = await db.entities.ArtistCampaign.get(data.campaign_id).catch(() => null);
    if (!campaign) throw fail("Campaign not found", 404);

    const existing = await db.entities.Raffle.filter({ campaign_id: campaign.id });
    if (existing.length > 0) throw fail("The selection already ran for this campaign.", 409);

    const all = await db.entities.Submission.filter({ campaign_id: campaign.id });
    if (all.some((s) => s.event_id !== campaign.event_id || s.artist_id !== campaign.artist_id))
      throw fail("Campaign references do not match.", 409);
    const approved = all.filter((s) => s.status === "APPROVED");
    if (approved.length === 0) throw fail("There are no approved submissions to select.", 409);

    // Entering the physical selection needs a verified Festival Pass for this campaign's event.
    const { eligibleUserIds } = await import("@/lib/ticket-eligibility.server");
    const allowed = await eligibleUserIds(db, campaign.event_id);
    const eligible = approved.filter((submission) => allowed.has(submission.user_id));
    const blocked = approved.filter((submission) => !allowed.has(submission.user_id));
    if (eligible.length === 0) {
      throw fail(
        "None of the approved entries has a verified festival pass for this event, so the selection cannot run.",
        409,
      );
    }

    const capacity = Number(campaign.capacity) || 0;
    if (!Number.isSafeInteger(capacity) || capacity < 1) throw fail("Invalid campaign capacity", 409);
    const mode = eligible.length <= capacity ? "automatic" : "raffle";
    const ordered =
      mode === "raffle"
        ? secureShuffle(eligible)
        : [...eligible].sort((a, b) => new Date(a.created_date) - new Date(b.created_date));

    const selected = ordered.slice(0, Math.min(capacity, ordered.length));
    const waiting = mode === "raffle" ? ordered.slice(selected.length) : [];
    const seed = randomToken(12);

    const raffle = await db.entities.Raffle.create({
      campaign_id: campaign.id,
      artist_name: campaign.artist_name,
      eligible_count: eligible.length,
      capacity,
      selected_submissions: selected.map((s) => s.id),
      waiting_list: waiting.map((s) => s.id),
      mode,
      executed_at: new Date().toISOString(),
      executed_by: profile.display_name,
      audit_seed: seed,
      note:
        mode === "automatic"
          ? "Approved entries did not exceed capacity — every eligible entry was accepted."
          : `Demand exceeded capacity — ${capacity} entries were drawn with a cryptographic shuffle.`,
    });

    for (const [index, submission] of selected.entries()) {
      await db.entities.Submission.update(submission.id, {
        status: "SELECTED",
        raffle_rank: index + 1,
        deposit_deadline: campaign.deposit_deadline,
      });
      await issuePass(db, submission, campaign);
      await notify(
        db,
        submission.user_id,
        "selected",
        "You made it through",
        `Your creation for ${campaign.artist_name} was selected. Open your access pass.`,
        `/gifts/${submission.id}`,
      );
    }

    for (const [index, submission] of waiting.entries()) {
      await db.entities.Submission.update(submission.id, {
        status: "WAITLISTED",
        raffle_rank: index + 1,
      });
      await notify(
        db,
        submission.user_id,
        "waitlisted",
        "You're on the waiting list",
        `Your creation for ${campaign.artist_name} is on the waiting list. If a selected fan misses the deadline, the next entry moves up.`,
        `/gifts/${submission.id}`,
      );
    }

    for (const submission of blocked) {
      await db.entities.Submission.update(submission.id, {
        status: "NOT_SELECTED",
        review_reason: "Festival ticket not verified at selection.",
      });
      await notify(
        db,
        submission.user_id,
        "pass_required",
        "Festival pass required",
        `Your creation for ${campaign.artist_name} is approved, but entering the physical selection needs a verified festival pass for this event.`,
        "/festival-pass",
      );
    }

    await db.entities.ArtistCampaign.update(campaign.id, {
      campaign_status: "raffled",
      approved_count: eligible.length,
    });
    await audit(
      db,
      context.user,
      "raffle_executed",
      "ArtistCampaign",
      campaign.id,
      {
        mode,
        eligible: eligible.length,
        capacity,
        selected: selected.length,
        waitlisted: waiting.length,
        blocked_no_ticket: blocked.length,
        seed,
      },
      "warning",
    );

    return {
      raffle,
      mode,
      eligible: eligible.length,
      capacity,
      selected: selected.length,
      waitlisted: waiting.length,
      blocked_no_ticket: blocked.length,
    };
  });

export const getRaffle = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ campaign_id: z.string().min(1).max(64) }))
  .handler(async ({ context, data }) => {
    const { db } = await requireStaff(context, ["moderator", "organizer"]);
    const raffles = await db.entities.Raffle.filter({ campaign_id: data.campaign_id });
    const submissions = await db.entities.Submission.filter({ campaign_id: data.campaign_id });
    const byId = new Map(submissions.map((s) => [s.id, s]));
    const raffle = raffles[0] ?? null;
    return {
      raffle,
      selected: raffle ? raffle.selected_submissions.map((id) => byId.get(id)).filter(Boolean) : [],
      waiting: raffle ? raffle.waiting_list.map((id) => byId.get(id)).filter(Boolean) : [],
    };
  });

export const promoteWaitlist = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ campaign_id: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const { db } = await requireStaff(context, ["organizer"]);
    const raffles = await db.entities.Raffle.filter({ campaign_id: data.campaign_id });
    const raffle = raffles[0];
    if (!raffle) throw fail("No selection has run for this campaign yet.", 409);
    const campaign = await db.entities.ArtistCampaign.get(data.campaign_id);

    const waiting = await db.entities.Submission.filter({
      campaign_id: data.campaign_id,
      status: "WAITLISTED",
    });
    if (waiting.length === 0) throw fail("The waiting list is empty.", 409);
    waiting.sort((a, b) => (a.raffle_rank ?? 99) - (b.raffle_rank ?? 99));
    const { eligibleUserIds } = await import("@/lib/ticket-eligibility.server");
    const allowed = await eligibleUserIds(db, campaign.event_id);
    const next = waiting.find((row) => allowed.has(row.user_id));
    if (!next) throw fail("No verified fan is waiting.", 409);
    const current = await db.entities.Submission.filter({ campaign_id: campaign.id });
    if (
      current.filter((r) =>
        ["SELECTED", "ACCESS_AUTHORIZED", "DEPOSITED", "FINAL_SECURITY_REVIEW", "DELIVERED"].includes(r.status),
      ).length >= campaign.capacity
    )
      throw fail("No free artist slot.", 409);

    await db.entities.Submission.update(next.id, { status: "SELECTED" });
    await issuePass(db, next, campaign);
    await notify(
      db,
      next.user_id,
      "selected",
      "You moved up",
      `A slot opened for ${campaign.artist_name}. Your access pass is ready.`,
      `/gifts/${next.id}`,
    );
    await audit(
      db,
      context.user,
      "waitlist_promoted",
      "Submission",
      next.id,
      {
        campaign: campaign.id,
        rank: next.raffle_rank,
      },
      "warning",
    );

    return { promoted: next.id, remaining: waiting.length - 1 };
  });

/* ---------------------------------------------------------------- clearances */

async function applyClearance({
  db,
  actor,
  profile,
  submission_id,
  clearance_type,
  result,
  notes,
  reference_weight,
}) {
  const submission = await db.entities.Submission.get(submission_id).catch(() => null);
  if (!submission) throw fail("Submission not found", 404);
  const passes = await db.entities.AccessPass.filter({ submission_id, user_id: submission.user_id });
  const physical = clearance_type === "physical_inspection";
  if (physical && !["SELECTED", "PHYSICAL_INSPECTION_PENDING"].includes(submission.status))
    throw fail("Selection required before inspection.", 409);
  if (!physical && !["DEPOSITED", "FINAL_SECURITY_REVIEW"].includes(submission.status))
    throw fail("A deposit is required for final clearance.", 409);
  if (!physical && !(await db.entities.Deposit.filter({ submission_id })).length)
    throw fail("Missing deposit.", 409);
  if (physical && result === "approved") {
    const { verifiedPassFor } = await import("@/lib/ticket-eligibility.server");
    if (!(await verifiedPassFor(db, submission.user_id, submission.event_id)))
      throw fail("Verified event ticket required.", 409);
    const pass = passes[0];
    if (!pass || pass.revoked || pass.used_at || !(Date.parse(pass.expires_at) > Date.now()))
      throw fail("An unused, unexpired pass is required.", 409);
    const stations = await db.entities.Locker.filter({ event_id: submission.event_id });
    let cell;
    for (const locker of stations.filter((l) => l.connection_status !== "offline")) {
      cell = (await db.entities.Compartment.filter({ locker_id: locker.id, status: "available" }))[0];
      if (cell) break;
    }
    if (!cell) throw fail("No compartment available for this event.", 409);
    await db.entities.Compartment.update(cell.id, {
      status: "reserved",
      reserved_submission_id: submission.id,
      door_status: "closed",
    });
    await db.entities.AccessPass.update(pass.id, { locker_id: cell.locker_id, compartment_id: cell.id });
  }

  await db.entities.SecurityClearance.create({
    submission_id,
    clearance_type,
    staff_id: actor.id,
    staff_name: profile.display_name,
    result,
    notes: notes ?? "",
    reference_weight: reference_weight ?? null,
    timestamp: new Date().toISOString(),
  });

  if (clearance_type === "physical_inspection") {
    if (result === "approved") {
      if (passes[0]) {
        await db.entities.AccessPass.update(passes[0].id, { authorized: true, revoked: false });
      }
      await db.entities.Submission.update(submission_id, { status: "ACCESS_AUTHORIZED" });
      await db.entities.ArtworkQR.updateMany({submission_id,state:"issued"},{$set:{authorization:"authorized"}});
      await notify(
        db,
        submission.user_id,
        "access_authorized",
        "Physical inspection approved",
        `You can deposit “${submission.title}” at the FANVAULT locker. Your pass is now active.`,
        `/gifts/${submission_id}`,
      );
    } else {
      if (passes[0]) await db.entities.AccessPass.update(passes[0].id, { revoked: true, authorized: false });
      await db.entities.Submission.update(submission_id, {
        status: "REJECTED",
        review_reason: notes || "Rejected during physical inspection.",
      });
      await notify(
        db,
        submission.user_id,
        "submission_rejected",
        "Not accepted at inspection",
        notes || "The object could not be accepted during physical inspection.",
        `/gifts/${submission_id}`,
      );
    }
  } else if (result === "approved") {
    await db.entities.Submission.update(submission_id, { status: "DELIVERED" });
    await notify(
      db,
      submission.user_id,
      "delivered",
      "Delivered to the artist",
      `“${submission.title}” was cleared and handed to ${submission.artist_name}.`,
      `/gifts/${submission_id}`,
    );
  } else {
    await db.entities.Submission.update(submission_id, { status: "FINAL_SECURITY_REVIEW" });
    await notify(
      db,
      submission.user_id,
      "final_review",
      "Additional review needed",
      "Your deposit is held for additional staff review before delivery.",
      `/gifts/${submission_id}`,
    );
  }

  await audit(
    db,
    actor,
    `clearance_${clearance_type}_${result}`,
    "Submission",
    submission_id,
    {
      notes: notes ?? null,
    },
    result === "rejected" ? "critical" : "warning",
  );
  return { ok: true };
}

export const recordClearance = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      submission_id: z.string().min(1).max(64),
      clearance_type: z.enum(["physical_inspection", "final_clearance"]),
      result: z.enum(["approved", "rejected"]),
      notes: z.string().max(600).optional(),
      reference_weight: z.number().min(0).max(5000).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db, profile } = await requireStaff(context, ["moderator", "organizer"]);
    return applyClearance({ db, actor: context.user, profile, ...data });
  });

export const confirmDelivery = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ submission_id: z.string().min(1).max(64), notes: z.string().max(600).optional() }))
  .handler(async ({ data, context }) => {
    const { db, profile } = await requireStaff(context, ["moderator", "organizer"]);
    return applyClearance({
      db,
      actor: context.user,
      profile,
      submission_id: data.submission_id,
      clearance_type: "final_clearance",
      result: "approved",
      notes: data.notes || "Final clearance confirmed by staff.",
    });
  });

/* ------------------------------------------------------------------ deliveries */

export const listDeliveries = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { db } = await requireStaff(context, ["moderator", "organizer"]);
    const [submissions, passes, deposits] = await Promise.all([
      db.entities.Submission.filter({
        status: {
          $in: ["SELECTED", "ACCESS_AUTHORIZED", "DEPOSITED", "FINAL_SECURITY_REVIEW", "DELIVERED"],
        },
      }),
      db.entities.AccessPass.list("-created_date", 300),
      db.entities.Deposit.list("-created_date", 300),
    ]);

    const passBySubmission = new Map(passes.map((p) => [p.submission_id, p]));
    const depositBySubmission = new Map(deposits.map((d) => [d.submission_id, d]));

    const groups = new Map();
    for (const submission of submissions) {
      const key = submission.artist_name || "Unknown artist";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({
        ...submission,
        pass: passBySubmission.get(submission.id) ?? null,
        deposit: depositBySubmission.get(submission.id) ?? null,
      });
    }

    return [...groups.entries()]
      .map(([artist_name, items]) => ({
        artist_name,
        items: items.sort((a, b) => new Date(a.created_date) - new Date(b.created_date)),
        cleared: items.filter((i) => i.status === "DELIVERED").length,
      }))
      .sort((a, b) => a.artist_name.localeCompare(b.artist_name));
  });

/* -------------------------------------------------------------------- security */

export const listSecurity = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { db } = await requireStaff(context, ["moderator", "organizer"]);
    const [submissions, passes, deposits, lockers, auditPage] = await Promise.all([
      db.entities.Submission.list("-created_date", 500),
      db.entities.AccessPass.list("-created_date", 400),
      db.entities.Deposit.list("-created_date", 200),
      db.entities.Locker.list("-created_date", 20),
      db.entities.AuditLog.list("-created_date", 40),
    ]);

    const now = Date.now();
    const byId = new Map(submissions.map((s) => [s.id, s]));

    return {
      pending_inspection: submissions.filter((s) => s.status === "SELECTED"),
      pending_final: submissions.filter((s) => s.status === "DEPOSITED" || s.status === "FINAL_SECURITY_REVIEW"),
      flagged: deposits
        .filter((d) => d.verification_status !== "consistent")
        .map((d) => ({ ...d, submission: byId.get(d.submission_id) ?? null })),
      expired_passes: passes.filter((p) => p.expires_at && new Date(p.expires_at).getTime() < now && !p.used_at),
      active_passes: passes.filter(
        (p) => p.authorized && !p.used_at && !p.revoked && p.expires_at && new Date(p.expires_at).getTime() > now,
      ),
      failed_access: auditPage.filter((entry) => entry.action === "access_denied").slice(0, 12),
      hardware_errors: lockers.filter((l) => l.last_error),
      audit: auditPage,
    };
  });

/* --------------------------------------------------------------------- lockers */

export const listLockersAdmin = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { db } = await requireStaff(context, ["moderator", "organizer"]);
    const [lockers, compartments, passes, deposits, submissions] = await Promise.all([
      db.entities.Locker.list("-created_date", 20),
      db.entities.Compartment.list("compartment_number", 200),
      db.entities.AccessPass.list("-created_date", 400),
      db.entities.Deposit.list("-created_date", 200),
      db.entities.Submission.list("-created_date", 500),
    ]);

    const submissionById = new Map(submissions.map((s) => [s.id, s]));
    const passByCompartment = new Map(passes.filter((p) => p.compartment_id).map((p) => [p.compartment_id, p]));
    const depositByCompartment = new Map(deposits.map((d) => [d.compartment_id, d]));

    return lockers.map((locker) => ({
      ...locker,
      compartments: compartments
        .filter((c) => c.locker_id === locker.id)
        .map((compartment) => {
          const pass = passByCompartment.get(compartment.id) ?? null;
          const submission = pass ? (submissionById.get(pass.submission_id) ?? null) : null;
          return {
            ...compartment,
            pass,
            submission,
            deposit: depositByCompartment.get(compartment.id) ?? null,
          };
        })
        .sort((a, b) => a.compartment_number - b.compartment_number),
    }));
  });

export const getDepositDetail = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ deposit_id: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const { db } = await requireStaff(context, ["moderator", "organizer"]);
    const deposit = await db.entities.Deposit.get(data.deposit_id).catch(() => null);
    if (!deposit) throw fail("Deposit not found", 404);

    const [submission, compartment] = await Promise.all([
      db.entities.Submission.get(deposit.submission_id).catch(() => null),
      db.entities.Compartment.get(deposit.compartment_id).catch(() => null),
    ]);
    const locker = compartment ? await db.entities.Locker.get(compartment.locker_id).catch(() => null) : null;

    const reference = submission ? await signImages(db, [submission.reference_images?.[0]]) : [];
    const deposited = await signImages(db, [deposit.deposited_image]);

    return {
      deposit,
      submission,
      compartment,
      locker,
      reference_image: reference[0] ?? null,
      deposited_image: deposited[0] ?? null,
    };
  });

/* ----------------------------------------------------------------- artist portal */

export const getArtistPortal = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { db, profile, staffRole } = await requireStaff(context, ["organizer", "artist_manager"]);
    const artistId = profile.artist_id;
    if (!artistId) return { artist: null, campaign: null, items: [] };

    const artist = await db.entities.Artist.get(artistId).catch(() => null);
    const campaigns = await db.entities.ArtistCampaign.filter({ artist_id: artistId });
    const campaign = campaigns[0] ?? null;
    const items = campaign
      ? await db.entities.Submission.filter({
          campaign_id: campaign.id,
          status: { $in: ["ACCESS_AUTHORIZED", "DEPOSITED", "FINAL_SECURITY_REVIEW", "DELIVERED"] },
        })
      : [];

    return { artist, campaign, items, staffRole };
  });

export const artistConfirmReceipt = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ submission_id: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const { db, profile } = await requireStaff(context, ["organizer", "artist_manager"]);
    const submission = await db.entities.Submission.get(data.submission_id).catch(() => null);
    if (!submission) throw fail("Submission not found", 404);
    if (profile.staff_role === "artist_manager" && submission.artist_id !== profile.artist_id) {
      throw fail("You can only confirm creations addressed to your artist.", 403);
    }
    if (!["DEPOSITED", "FINAL_SECURITY_REVIEW"].includes(submission.status)) {
      throw fail("This creation has not been deposited yet.", 409);
    }
    const clearances = await db.entities.SecurityClearance.filter({
      submission_id: submission.id,
      clearance_type: "final_clearance",
      result: "approved",
    });
    if (clearances.length === 0) {
      throw fail("Staff final clearance is required before an artist can confirm receipt.", 409);
    }
    await db.entities.Submission.update(submission.id, { status: "DELIVERED" });
    await notify(
      db,
      submission.user_id,
      "delivered",
      "Received by the artist",
      `${submission.artist_name}'s team confirmed receipt of “${submission.title}”.`,
      `/gifts/${submission.id}`,
    );
    await audit(db, context.user, "artist_receipt_confirmed", "Submission", submission.id, {});
    return { ok: true };
  });
