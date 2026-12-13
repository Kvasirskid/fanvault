import { secrets } from "base44:runtime";
import { z } from "zod";
import { fail, randomToken, sha256 } from "./fv.server";
import { verifiedPassFor } from "./ticket-eligibility.server";

const now = () => new Date().toISOString();
const valid = (t) => Date.parse(t) > Date.now();
export const device = () => secrets.get("HARDWARE_DEVICE") || "studio-01";
export const demoMode = (context) =>
  Boolean(context.localBase44 && secrets.get("HARDWARE_DEMO") === "true");

export async function change(table, query, patch) {
  const ok =
    typeof table.compareAndSet === "function"
      ? await table.compareAndSet(query, patch)
      : (await table.updateMany(query, { $set: patch })).updated === 1;
  if (!ok) throw fail("Session changed. Refresh before continuing.", 409);
}

export async function issueQR(db, s) {
  const token = "FV1-" + randomToken(24);
  return db.entities.ArtworkQR.create({
    submission_id: s.id,
    artist_id: s.artist_id,
    event_id: s.event_id,
    user_id: s.user_id,
    token,
    token_hash: await sha256(token),
    original: s.reference_images[0],
    expires_at: valid(s.deposit_deadline)
      ? s.deposit_deadline
      : new Date(Date.now() + 604800000).toISOString(),
    authorization: "pending",
    state: "issued",
    session: "",
    demo: false,
  });
}

export async function ownerQR(context, id, authorize) {
  const db = context.getUserDb();
  const s = await db.entities.Submission.get(id);
  if (!s || s.user_id !== context.user.id || s.status === "DRAFT")
    throw fail("Submission unavailable", 404);
  const table = db.entities.ArtworkQR;
  const [q] = await table.filter(
    { submission_id: id, user_id: s.user_id },
    "-created_date",
    1,
  );
  if (!q) return null;
  const demo = demoMode(context);
  if (authorize) {
    if (
      !demo ||
      !valid(q.expires_at) ||
      !["MANUAL_REVIEW", "PENDING_REVIEW", "APPROVED", "SUBMITTED"].includes(
        s.status,
      )
    )
      throw fail("Demo unavailable", 403);
    await change(
      table,
      { id: q.id, state: "issued" },
      { demo: true, authorization: "demo" },
    );
    q.demo = true;
    q.authorization = "demo";
  }
  return {
    token: q.state === "issued" && valid(q.expires_at) ? q.token : null,
    state: q.state,
    authorization: q.authorization,
    expires: q.expires_at,
    result: q.result,
    demo: q.demo,
    allowDemo:
      demo &&
      !q.demo &&
      q.state === "issued" &&
      valid(q.expires_at) &&
      ["MANUAL_REVIEW", "PENDING_REVIEW", "APPROVED", "SUBMITTED"].includes(
        s.status,
      ),
    scanned: q.scanned_at,
    captured: q.captured_at,
    compared: q.compared_at,
    status: s.status,
  };
}

async function eligible(db, q, demo) {
  if (!q || !valid(q.expires_at)) throw fail("Invalid or expired QR");
  const s = await db.entities.Submission.get(q.submission_id);
  if (
    !s ||
    s.user_id !== q.user_id ||
    s.event_id !== q.event_id ||
    s.artist_id !== q.artist_id ||
    s.reference_images?.[0] !== q.original ||
    (await db.entities.Deposit.filter({ submission_id: s.id })).length
  )
    throw fail("Submission unavailable or already deposited");
  if (
    demo &&
    q.demo &&
    q.authorization === "demo" &&
    ["MANUAL_REVIEW", "PENDING_REVIEW", "APPROVED", "SUBMITTED"].includes(
      s.status,
    )
  )
    return { s };
  if (
    q.demo ||
    s.status !== "ACCESS_AUTHORIZED" ||
    !s.reviewed_by ||
    !s.raffle_rank ||
    !(await verifiedPassFor(db, s.user_id, s.event_id))
  )
    throw fail("Review, selection and verified ticket required");
  const [inspection] = await db.entities.SecurityClearance.filter(
    { submission_id: s.id, clearance_type: "physical_inspection" },
    "-created_date",
    1,
  );
  const pass = (
    await db.entities.AccessPass.filter({
      submission_id: s.id,
      user_id: s.user_id,
    })
  ).find(
    (p) =>
      p.authorized &&
      !p.revoked &&
      !p.used_at &&
      p.compartment_id &&
      valid(p.expires_at),
  );
  if (!pass || inspection?.result !== "approved")
    throw fail("Physical clearance and active pass required");
  return { s, pass };
}

const jpeg = z
  .string()
  .max(350000)
  .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/);
const count = z.number().int().min(0).max(5000);
export const report = z.object({
  challenge: z.string().length(32).optional(),
  id: z.string().max(64),
  phase: z.enum(["test", "photo", "scan", "object", "capture"]),
  address: z.string().regex(/^[0-9.]{7,15}$/),
  error: z
    .enum([
      "Camera unavailable",
      "Comparison unavailable",
      "Original unavailable",
    ])
    .optional(),
  preview: jpeg.optional(),
  token: z.string().max(100).optional(),
  comparison: z
    .object({
      result: z.enum([
        "VISUALLY CONSISTENT",
        "OBJECT MISMATCH",
        "MANUAL REVIEW REQUIRED",
      ]),
      features_a: count,
      features_b: count,
      matches: count,
      inliers: count,
      hash_distance: count.max(64),
      method: z.string().max(120),
      manual_review: z.boolean(),
      visualization: jpeg.optional(),
    })
    .optional(),
});
export async function latest(db) {
  return (
    (
      await db.entities.CameraSession.filter(
        { device: device() },
        "-created_date",
        1,
      )
    )[0] || null
  );
}
const active = ["test", "photo", "scan", "object", "capture"];
export async function control(db, context, { action, id }) {
  const table = db.entities.CameraSession;
  let c = await latest(db);
  if (action === "read") {
    const q = c?.qr ? await db.entities.ArtworkQR.get(c.qr) : null;
    if (c) delete c.source;
    return {
      station: c,
      demo: demoMode(context),
      result:
        q?.state === "used"
          ? {
              id: q.submission_id,
              capture: q.capture,
              visualization: q.visualization,
              result: q.result,
              metrics: q.metrics,
              time: q.compared_at,
            }
          : null,
    };
  }
  if (id !== (c?.id || "")) throw fail("Refresh the station", 409);
  if (action === "stop" || action === "capture") {
    if (
      !c ||
      (action === "capture" && (c.phase !== "object" || !valid(c.expires_at)))
    )
      throw fail("Scan a valid QR first");
    if (["saving", "validating"].includes(c.phase))
      throw fail("Processing camera response");
    const patch =
      action === "stop"
        ? { phase: "stopped", preview: "", source: "" }
        : { phase: "capture" };
    if (action === "capture") {
      const signed = await db.integrations.Core.CreateFileSignedUrl({
        file_uri: c.original,
        expires_in: 90,
      });
      patch.source = signed.signed_url;
      patch.challenge = randomToken(16);
    }
    await change(table, { id, phase: c.phase }, patch);
    if (action === "stop" && c.qr && ["object", "capture"].includes(c.phase))
      await change(
        db.entities.ArtworkQR,
        { id: c.qr, state: "scanned", session: id },
        { state: "issued", session: "", scanned_at: "" },
      );
    return true;
  }
  if (
    c &&
    (["saving", "validating"].includes(c.phase) ||
      (active.includes(c.phase) && valid(c.expires_at)))
  )
    throw fail("Stop current session first");
  if (c && ["object", "capture"].includes(c.phase))
    throw fail("Stop expired session first");
  if (c)
    await change(
      table,
      { id: c.id, phase: c.phase },
      { phase: "archived", preview: "", source: "" },
    );
  await table.create({
    device: device(),
    staff: context.user.id,
    phase: action,
    demo: demoMode(context),
    expires_at: new Date(Date.now() + 300000).toISOString(),
    address: c?.address || "",
    last_capture: c?.last_capture || "",
  });
  return true;
}

export async function exchange(db, context, input) {
  const c = await latest(db);
  if (
    !c ||
    !active.includes(c.phase) ||
    !valid(c.expires_at) ||
    c.demo !== demoMode(context)
  )
    return {};
  const sessions = db.entities.CameraSession,
    codes = db.entities.ArtworkQR;
  const current = { id: c.id, phase: c.phase };
  if (c.phase === "capture") current.challenge = c.challenge;
  if (!input) {
    return {
      ...current,
      original: c.phase === "capture" ? c.source : undefined,
    };
  }
  const r = report.parse(input);
  if (r.id !== c.id || r.phase !== c.phase) throw fail("Stale response");
  if (c.phase === "capture" && (!r.challenge || r.challenge !== c.challenge))
    throw fail("Stale capture");
  const update = { address: r.address, seen: now(), error: r.error || "" };
  if (r.preview)
    Object.assign(update, { preview: r.preview, last_capture: now() });
  if (r.error) {
    if (c.phase === "capture")
      Object.assign(update, { phase: "object", source: "" });
    else if (c.phase !== "object") update.phase = "error";
  } else if (c.phase === "test" || c.phase === "photo") {
    if (c.phase === "photo" && !r.preview) throw fail("Missing photo");
    update.phase = "ready";
  } else if (c.phase === "scan" && r.token) {
    await change(sessions, current, { phase: "validating" });
    current.phase = "validating";
    update.preview = "";
    try {
      const [q] = await codes.filter({ token_hash: await sha256(r.token) });
      if (!q || q.state !== "issued") throw fail("Invalid, used or busy QR");
      const { s } = await eligible(db, q, c.demo);
      await change(
        codes,
        { id: q.id, state: "issued" },
        {
          session: c.id,
          state: "scanned",
          device: c.device,
          scanned_at: now(),
        },
      );
      Object.assign(update, {
        phase: "object",
        qr: q.id,
        title: s.title,
        artist: s.artist_name,
        original: q.original,
      });
      try {
        await change(sessions, current, update);
      } catch (err) {
        await change(
          codes,
          { id: q.id, state: "scanned", session: c.id },
          { state: "issued", session: "", scanned_at: "" },
        );
        throw err;
      }
      return {};
    } catch (e) {
      update.phase = "error";
      update.error = e.status ? e.message : "Unable to validate QR";
    }
  } else if (c.phase === "capture") {
    if (!r.preview || r.preview === c.preview || !r.comparison) {
      await change(sessions, current, {
        phase: "object",
        source: "",
        error: "Fresh photo required",
      });
      return {};
    }
    const q = await codes.get(c.qr);
    let eligibility;
    try {
      eligibility = await eligible(db, q, c.demo);
    } catch {
      await change(sessions, current, {
        phase: "object",
        source: "",
        error: "Eligibility changed. Stop this session.",
      });
      return {};
    }
    const { s, pass } = eligibility;
    const { visualization, result, ...metrics } = r.comparison;
    const time = now();
    await change(sessions, current, { phase: "saving", source: "" });
    try {
      if (pass)
        await change(
          db.entities.AccessPass,
          { id: pass.id, authorized: true, revoked: false, used_at: null },
          { used_at: time, revoked: true },
        );
      await change(
        codes,
        { id: q.id, state: "scanned", session: c.id },
        {
          state: "used",
          capture: r.preview,
          captured_at: time,
          compared_at: time,
          result,
          metrics,
          visualization: visualization || "",
        },
      );
      if (pass) {
        await db.entities.Deposit.create({
          submission_id: s.id,
          compartment_id: pass.compartment_id,
          locker_id: pass.locker_id,
          reference_image: q.original,
          deposited_image: r.preview,
          deposited_at: time,
          mode: "live",
          similarity_method: metrics.method,
          verification_status:
            result === "VISUALLY CONSISTENT"
              ? "consistent"
              : result === "OBJECT MISMATCH"
                ? "failed"
                : "manual_review",
          verification_notes:
            "Camera observation only. Staff clearance required. Session " +
            c.id,
        });
        await db.entities.Submission.update(s.id, {
          status: "FINAL_SECURITY_REVIEW",
        });
      }
      await change(
        sessions,
        { id: c.id, phase: "saving" },
        { ...update, phase: "result", preview: "" },
      );
    } catch {
      await change(
        sessions,
        { id: c.id, phase: "saving" },
        {
          phase: "error",
          error:
            "Record conflict. Staff must reconcile this session before retrying.",
        },
      );
    }
    return {};
  }
  await change(sessions, current, update);
  return {};
}
