import { eventRows } from "@/lib/events.ts";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, ensureProfile, fail, notify, requireStaff, sha256 } from "@/lib/fv.server";
import { annotateImage, extractCodes, fetchImageBase64, gcvConfigured } from "@/lib/gcv.server";
import { providerStatus, verifyWithProvider } from "@/lib/ticket-provider.server";
import { verifiedPassFor } from "@/lib/ticket-eligibility.server";

const normalize = (code) => (code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

const maskCode = (code) => {
  const clean = normalize(code);
  if (clean.length < 8) return "••••••";
  return `${clean.slice(0, 2)}••••${clean.slice(-4)}`;
};

/** Only these fields ever leave the server. Hashes and evidence never do. */
const publicPass = (row) => ({
  id: row.id,
  event_id: row.event_id,
  event_name: row.event_name,
  ticket_type: row.ticket_type ?? "",
  holder_name: row.holder_name ?? "",
  code_masked: row.code_masked,
  status: row.status,
  method: row.method,
  provider_name: row.provider_name ?? "",
  source: row.source ?? "manual",
  event_date: row.event_date ?? null,
  verified_at: row.verified_at ?? null,
  requested_at: row.requested_at ?? null,
  created_date: row.created_date,
  rejection_reason: row.rejection_reason ?? "",
  staff_note: row.staff_note ?? "",
  duplicate_of: row.duplicate_of ?? null,
});

export const getMyPasses = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getUserDb();
    const [rows, events, profile] = await Promise.all([
      db.entities.FestivalPass.filter({ user_id: context.user.id }),
      db.entities.Event.list("-created_date", 20),
      ensureProfile(db, context.user),
    ]);

    const passes = rows
      .filter((row) => row.status !== "duplicate")
      .map(publicPass)
      .sort((a, b) => new Date(b.created_date) - new Date(a.created_date));

    const eligibility = {};
    for (const pass of passes) {
      if (pass.status === "verified") eligibility[pass.event_id] = true;
    }

    return {
      passes,
      events: eventRows(events).map((event) => ({
        stable_id: event.stable_id,
        id: event.id,
        name: event.name,
        short_name: event.short_name,
        tag: event.tag,
        start_date: event.start_date,
        end_date: event.end_date,
        location_label: event.location_label,
        logo: event.logo,
        brand_accent: event.brand_accent,
      })),
      eligibility,
      preferred_event_id: profile.preferred_event_id ?? null,
      provider: providerStatus(),
    };
  });

export const getEventEligibility = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ event_id: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const db = context.getUserDb();
    const pass = await verifiedPassFor(db, context.user.id, data.event_id);
    return {
      eligible: Boolean(pass),
      pass: pass ? { id: pass.id, status: pass.status, code_masked: pass.code_masked } : null,
    };
  });

export const extractTicketCode = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ file_uri: z.string().min(1).max(600) }))
  .handler(async ({ data, context }) => {
    if (!gcvConfigured()) {
      return { available: false, text: "", codes: [] };
    }
    const db = context.getUserDb();
    const started = Date.now();
    try {
      const imageBase64 = await fetchImageBase64(db, data.file_uri);
      const { analysis, response_time } = await annotateImage({
        imageBase64,
        features: ["TEXT_DETECTION"],
      });
      await db.entities.AIRequestLog.create({
        service_type: "ocr",
        status: "success",
        response_time,
        detail: `Ticket OCR — ${analysis.text.word_count} words`,
      });
      return {
        available: true,
        text: analysis.text.full.slice(0, 600),
        codes: extractCodes(analysis.text.full),
        safety_note: analysis.safety_note,
      };
    } catch (error) {
      await db.entities.AIRequestLog.create({
        service_type: "ocr",
        status: "error",
        response_time: Date.now() - started,
        detail: error.message.slice(0, 300),
      });
      return { available: true, text: "", codes: [], error: error.message };
    }
  });

export const submitTicket = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      event_id: z.string().min(1).max(64),
      code: z.string().min(4).max(120),
      source: z.enum(["qr", "screenshot", "pdf", "manual"]).default("manual"),
      file_uri: z.string().max(600).optional(),
      holder_name: z.string().max(120).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = context.getUserDb();
    const clean = normalize(data.code);
    if (clean.length < 6) throw fail("That ticket identifier is too short.", 422);

    const event = eventRows(await db.entities.Event.list()).find((e) => e.id === data.event_id);
    if (!event) throw fail("Festival not found.", 404);

    const profile = await ensureProfile(db, context.user);
    const hash = await sha256(`fanvault:${clean}`);

    const mine = await db.entities.FestivalPass.filter({ user_id: context.user.id });
    if (mine.some((row) => row.code_hash === hash && row.status === "verified")) {
      throw fail("This ticket is already connected to your account.", 409);
    }
    if (mine.some((row) => row.event_id === event.id && row.status === "verified")) {
      throw fail("You already have a verified pass for this festival.", 409);
    }

    const byHash = await db.entities.FestivalPass.filter({ code_hash: hash });
    const taken = byHash.find(
      (row) => row.user_id !== context.user.id && ["verified", "pending_manual"].includes(row.status),
    );
    if (taken) {
      const existingDuplicate = mine.find((row) => row.code_hash === hash && row.status === "duplicate");
      const row =
        existingDuplicate ??
        (await db.entities.FestivalPass.create({
          user_id: context.user.id,
          user_name: profile.display_name,
          event_id: event.id,
          event_name: event.name,
          ticket_type: "",
          holder_name: data.holder_name ?? "",
          code_masked: maskCode(clean),
          code_hash: hash,
          status: "duplicate",
          method: "manual",
          provider_name: "manual_staff",
          source: data.source,
          duplicate_of: taken.id,
          rejection_reason: "This ticket is already connected to another FANVAULT account.",
          staff_note: "Duplicate registration attempt — staff can reassign if it is legitimate.",
        }));
      await audit(
        db,
        context.user,
        "ticket_duplicate_attempt",
        "FestivalPass",
        row.id,
        {
          event: event.name,
          held_by: taken.user_id,
        },
        "warning",
      );
      return {
        status: "duplicate",
        pass: publicPass(row),
        message:
          "This ticket is already connected to another account. Staff must resolve it before it can move to you.",
      };
    }

    const demoRows = await db.entities.DemoTicket.list("-created_date", 100);
    const demo = demoRows.find((row) => normalize(row.code) === clean);
    const provider = await verifyWithProvider();

    const base = {
      user_id: context.user.id,
      user_name: profile.display_name,
      event_id: event.id,
      event_name: event.name,
      holder_name: data.holder_name || profile.display_name,
      code_masked: maskCode(clean),
      code_hash: hash,
      source: data.source,
      event_date: event.start_date ?? null,
    };

    if (demo) {
      if (demo.event_id && demo.event_id !== event.id) {
        const row = await db.entities.FestivalPass.create({
          ...base,
          ticket_type: demo.ticket_type ?? "",
          status: "rejected",
          method: "demo",
          provider_name: "demo_registry",
          rejection_reason: `This ticket belongs to ${demo.event_name}, not ${event.name}.`,
        });
        return { status: "rejected", pass: publicPass(row), message: row.rejection_reason };
      }

      if (demo.status === "valid") {
        const row = await db.entities.FestivalPass.create({
          ...base,
          ticket_type: demo.ticket_type ?? "",
          holder_name: data.holder_name || demo.holder_name || profile.display_name,
          status: "verified",
          method: "demo",
          provider_name: "demo_registry",
          verified_at: new Date().toISOString(),
          verified_by: "demo_registry",
        });
        await notify(
          db,
          context.user.id,
          "pass_verified",
          "Festival Pass connected",
          `Your ${event.name} pass is connected. You can now enter the physical gift selection for this festival.`,
          "/festival-pass",
        );
        await audit(db, context.user, "ticket_verified", "FestivalPass", row.id, {
          event: event.name,
          method: "demo",
        });
        return {
          status: "verified",
          pass: publicPass(row),
          message: "Verified against the demonstration registry.",
        };
      }

      const reason =
        demo.status === "expired"
          ? "This ticket has expired."
          : demo.status === "cancelled"
            ? "This ticket was cancelled or refunded."
            : demo.status === "duplicate"
              ? "This ticket has already been registered."
              : "This ticket is not valid.";
      const row = await db.entities.FestivalPass.create({
        ...base,
        ticket_type: demo.ticket_type ?? "",
        status: demo.status === "duplicate" ? "duplicate" : "rejected",
        method: "demo",
        provider_name: "demo_registry",
        rejection_reason: reason,
      });
      await audit(
        db,
        context.user,
        "ticket_rejected",
        "FestivalPass",
        row.id,
        {
          event: event.name,
          reason,
        },
        "warning",
      );
      return { status: row.status, pass: publicPass(row), message: reason };
    }

    const row = await db.entities.FestivalPass.create({
      ...base,
      ticket_type: "",
      status: "pending_manual",
      method: "manual",
      provider_name: "manual_staff",
      requested_at: new Date().toISOString(),
      evidence_uri: data.file_uri ?? null,
      staff_note: provider.available
        ? "Provider integration reported no result — queued for staff review."
        : "Not found in the demonstration registry — queued for staff review.",
    });
    await audit(db, context.user, "ticket_pending", "FestivalPass", row.id, {
      event: event.name,
      source: data.source,
    });
    return {
      status: "pending_manual",
      pass: publicPass(row),
      message:
        "We could not confirm this ticket automatically. Authorised staff will review it — this is not a festival admission check.",
    };
  });

export const requestVerification = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ pass_id: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const db = context.getUserDb();
    const pass = await db.entities.FestivalPass.get(data.pass_id).catch(() => null);
    if (!pass || pass.user_id !== context.user.id) throw fail("Pass not found.", 404);
    if (pass.status === "verified") throw fail("This pass is already verified.", 409);
    if (pass.status === "revoked")
      throw fail("This pass was removed. Add the ticket again to request verification.", 409);

    const updated = await db.entities.FestivalPass.update(pass.id, {
      status: "pending_manual",
      method: "manual",
      provider_name: "manual_staff",
      requested_at: new Date().toISOString(),
      rejection_reason: "",
    });
    await audit(db, context.user, "ticket_review_requested", "FestivalPass", pass.id, {
      event: pass.event_name,
    });
    return publicPass(updated);
  });

export const removePass = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ pass_id: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const db = context.getUserDb();
    const pass = await db.entities.FestivalPass.get(data.pass_id).catch(() => null);
    if (!pass || pass.user_id !== context.user.id) throw fail("Pass not found.", 404);

    const updated = await db.entities.FestivalPass.update(pass.id, {
      status: "revoked",
      revoked_at: new Date().toISOString(),
      evidence_uri: null,
      staff_note: "Removed by the account holder.",
    });
    await audit(
      db,
      context.user,
      "ticket_removed",
      "FestivalPass",
      pass.id,
      {
        event: pass.event_name,
      },
      "warning",
    );
    return publicPass(updated);
  });

/* ------------------------------- staff side ------------------------------- */

export const getTicketAdmin = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { db } = await requireStaff(context, ["moderator", "organizer"]);
    const rows = await db.entities.FestivalPass.list("-created_date", 300);
    const count = (status) => rows.filter((row) => row.status === status).length;

    return {
      counts: {
        total: rows.filter((row) => row.status !== "duplicate").length,
        verified: count("verified"),
        pending: count("pending_manual"),
        rejected: count("rejected"),
        duplicates: count("duplicate"),
        revoked: count("revoked"),
      },
      pending: rows.filter((row) => row.status === "pending_manual").map(publicPass),
      duplicates: rows.filter((row) => row.status === "duplicate").map(publicPass),
      recent: rows.slice(0, 40).map(publicPass),
      provider: providerStatus(),
      gcv: { configured: gcvConfigured() },
    };
  });

export const reviewTicket = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      pass_id: z.string().min(1).max(64),
      decision: z.enum(["verify", "reject"]),
      reason: z.string().max(300).optional(),
      ticket_type: z.string().max(60).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db } = await requireStaff(context, ["moderator", "organizer"]);
    const pass = await db.entities.FestivalPass.get(data.pass_id).catch(() => null);
    if (!pass) throw fail("Pass not found.", 404);
    if (data.decision === "reject" && !data.reason) throw fail("A rejection reason is required.", 422);

    const updated = await db.entities.FestivalPass.update(pass.id, {
      status: data.decision === "verify" ? "verified" : "rejected",
      method: "manual",
      provider_name: "manual_staff",
      ticket_type: data.ticket_type || pass.ticket_type || "",
      verified_at: data.decision === "verify" ? new Date().toISOString() : null,
      verified_by: data.decision === "verify" ? context.user.full_name || context.user.email : "",
      rejection_reason: data.decision === "verify" ? "" : data.reason,
      evidence_uri: null,
    });

    await notify(
      db,
      pass.user_id,
      data.decision === "verify" ? "pass_verified" : "pass_rejected",
      data.decision === "verify" ? "Festival Pass verified" : "Festival Pass not accepted",
      data.decision === "verify"
        ? `Staff confirmed your ${pass.event_name} pass.`
        : `Staff could not confirm your ${pass.event_name} pass: ${data.reason}`,
      "/festival-pass",
    );
    await audit(
      db,
      context.user,
      `ticket_${data.decision}`,
      "FestivalPass",
      pass.id,
      {
        event: pass.event_name,
        reason: data.reason ?? null,
      },
      data.decision === "reject" ? "warning" : "info",
    );

    return publicPass(updated);
  });

export const revokeTicket = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ pass_id: z.string().min(1).max(64), reason: z.string().max(300).optional() }))
  .handler(async ({ data, context }) => {
    const { db } = await requireStaff(context, ["organizer"]);
    const pass = await db.entities.FestivalPass.get(data.pass_id).catch(() => null);
    if (!pass) throw fail("Pass not found.", 404);

    const updated = await db.entities.FestivalPass.update(pass.id, {
      status: "revoked",
      revoked_at: new Date().toISOString(),
      evidence_uri: null,
      staff_note: data.reason || "Revoked by staff.",
    });
    await notify(
      db,
      pass.user_id,
      "pass_revoked",
      "Festival Pass removed",
      `Your ${pass.event_name} pass association was removed by staff.`,
      "/festival-pass",
    );
    await audit(
      db,
      context.user,
      "ticket_revoked",
      "FestivalPass",
      pass.id,
      {
        event: pass.event_name,
        reason: data.reason ?? null,
      },
      "critical",
    );
    return publicPass(updated);
  });

export const resolveDuplicate = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      pass_id: z.string().min(1).max(64),
      decision: z.enum(["approve", "reject"]),
      reason: z.string().max(300).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db } = await requireStaff(context, ["organizer"]);
    const pass = await db.entities.FestivalPass.get(data.pass_id).catch(() => null);
    if (!pass) throw fail("Pass not found.", 404);
    if (pass.status !== "duplicate") throw fail("This record is not a duplicate case.", 409);

    if (data.decision === "reject") {
      const updated = await db.entities.FestivalPass.update(pass.id, {
        status: "rejected",
        rejection_reason: data.reason || "Duplicate registration not authorised.",
      });
      await audit(
        db,
        context.user,
        "ticket_duplicate_rejected",
        "FestivalPass",
        pass.id,
        {
          event: pass.event_name,
        },
        "warning",
      );
      return publicPass(updated);
    }

    const original = pass.duplicate_of
      ? await db.entities.FestivalPass.get(pass.duplicate_of).catch(() => null)
      : null;
    if (original) {
      await db.entities.FestivalPass.update(original.id, {
        status: "revoked",
        revoked_at: new Date().toISOString(),
        evidence_uri: null,
        staff_note: "Reassigned to the rightful holder by staff.",
      });
      await notify(
        db,
        original.user_id,
        "pass_revoked",
        "Festival Pass reassigned",
        `Your ${original.event_name} pass association was reassigned after a staff review.`,
        "/festival-pass",
      );
    }

    const updated = await db.entities.FestivalPass.update(pass.id, {
      status: "verified",
      duplicate_of: null,
      method: "manual",
      provider_name: "manual_staff",
      verified_at: new Date().toISOString(),
      verified_by: context.user.full_name || context.user.email,
      rejection_reason: "",
      staff_note: data.reason || "Duplicate resolved by staff reassignment.",
    });
    await notify(
      db,
      pass.user_id,
      "pass_verified",
      "Festival Pass connected",
      `Staff resolved the duplicate and connected your ${pass.event_name} pass.`,
      "/festival-pass",
    );
    await audit(
      db,
      context.user,
      "ticket_duplicate_resolved",
      "FestivalPass",
      pass.id,
      {
        event: pass.event_name,
        reassigned_from: original?.id ?? null,
      },
      "warning",
    );
    return publicPass(updated);
  });
