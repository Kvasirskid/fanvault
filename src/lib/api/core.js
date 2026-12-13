import { buildCatalog, isOpen } from "@/lib/catalog";
import { refreshLikes } from "@/lib/reactions.server";
import { issueQR } from "@/lib/hardware.server";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, ensureProfile, fail, notify, screenSubmission, verdictToStatus } from "@/lib/fv.server";

/* ------------------------------------------------------------------ catalog */

export const getCatalog = createServerFn({ method: "GET" }).handler(async ({ context }) => {
  const db = context.getPublicDb();
  try {
    return await loadCatalog(db);
  } catch {
    return { ...buildCatalog(), unavailable: true };
  }
});

async function loadCatalog(db) {
  return buildCatalog(
    ...(await Promise.all([
      db.entities.Event.list("-created_date", 100),
      db.entities.Artist.list("-created_date", 500),
      db.entities.ArtistCampaign.list("-created_date", 500),
      db.entities.Sponsor.filter({ active: true }),
    ])),
  );
}

async function activeCampaign(db, id) {
  const catalog = await loadCatalog(db);
  const c = catalog.campaigns.find((row) => row.id === id);
  const artist = catalog.artists.find((a) => a.id === c?.artist_id);
  if (!artist || !c || artist.participation_enabled === false)
    throw fail("Artist or campaign unavailable. Choose another campaign.", 404);
  if (c.virtual) throw fail("Ask the organizer to complete Festival demo setup before submitting.", 409);
  if (!isOpen(c)) throw fail("This campaign is closed or its deadline has passed.", 409);
  return { ...c, artist_name: artist.name };
}

/* ------------------------------------------------------------------ profile */

export const getMyProfile = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getUserDb();
    const profile = await ensureProfile(db, context.user);
    const staffRoles = ["moderator", "organizer", "artist_manager"];
    return {
      profile,
      user: {
        id: context.user.id,
        email: context.user.email,
        full_name: context.user.full_name,
        role: context.user.role,
      },
      isStaff: context.user.role === "admin" || staffRoles.includes(profile.staff_role),
      isAdmin: context.user.role === "admin" || profile.staff_role === "organizer",
    };
  });

export const saveProfile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      display_name: z.string().min(1).max(60).optional(),
      language: z.enum(["en", "ro"]).optional(),
      avatar: z.string().max(500).nullable().optional(),
      favorite_artist_ids: z.array(z.string().max(64)).max(20).optional(),
      preferred_event_id: z.string().max(64).nullable().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = context.getUserDb();
    const profile = await ensureProfile(db, context.user);
    const patch = {};
    if (data.display_name !== undefined) patch.display_name = data.display_name;
    if (data.language !== undefined) patch.language = data.language;
    if (data.avatar !== undefined) patch.avatar = data.avatar;
    if (data.favorite_artist_ids !== undefined) patch.favorite_artist_ids = data.favorite_artist_ids;
    if (data.preferred_event_id !== undefined) patch.preferred_event_id = data.preferred_event_id || null;
    const updated = await db.entities.UserProfile.update(profile.id, patch);
    return updated;
  });

export const listMyNotifications = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getUserDb();
    const page = await db.entities.Notification.filter({ user_id: context.user.id }, "-created_date", 40);
    return page.items ?? page;
  });

export const markNotificationsRead = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getUserDb();
    await db.entities.Notification.updateMany({ user_id: context.user.id, read: false }, { $set: { read: true } });
    return { ok: true };
  });

/* --------------------------------------------------------------- submissions */

const analysisInput = z.object({
  campaign_id: z.string().min(1).max(64),
  category: z.string().min(1).max(60),
  title: z.string().trim().min(1).max(120),
  exclude_id: z.string().max(64).optional(),
  images: z
    .array(
      z
        .string()
        .min(1)
        .max(600)
        .refine((uri) => !/^https?:/i.test(uri) && !uri.includes(".."), "Upload a private photograph"),
    )
    .min(1)
    .max(4),
  phash: z.string().max(32).optional(),
});

const giftFields = analysisInput.extend({
  description: z.string().max(1200).optional(),
  materials: z.string().max(200).optional(),
  dimensions: z.string().max(80).optional(),
  message: z.string().max(1500).optional(),
});
export const saveDraft = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(giftFields.extend({ id: z.string().max(64).optional() }))
  .handler(async ({ context, data }) => {
    const db = context.getUserDb();
    const c = await activeCampaign(db, data.campaign_id);
    const user_id = context.user.id;
    const records = await db.entities.Submission.filter({ user_id, campaign_id: c.id });
    const draft = records.find((r) => r.id === data.id && r.status === "DRAFT");
    if ((data.id && !draft) || (!draft && records.length)) throw fail("Open your existing gift in My Gifts.", 409);
    const record = {
      user_id,
      user_name: (await ensureProfile(db, context.user)).display_name,
      artist_id: c.artist_id,
      artist_name: c.artist_name,
      event_id: c.event_id,
      campaign_id: c.id,
      status: "DRAFT",
      title: data.title,
      description: data.description,
      category: data.category,
      materials: data.materials,
      dimensions: data.dimensions,
      message: data.message,
      reference_images: data.images,
      reference_phash: data.phash,
    };
    const saved = draft
      ? await db.entities.Submission.update(draft.id, record)
      : await db.entities.Submission.create(record);
    return { id: saved.id };
  });

export const analyzeCreation = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(analysisInput)
  .handler(async ({ data, context }) => {
    const db = context.getUserDb();
    const campaign = await activeCampaign(db, data.campaign_id);

    const analysis = await screenSubmission({
      db,
      campaign,
      excludeId: data.exclude_id,
      category: data.category,
      title: data.title,
      images: data.images,
      phash: data.phash,
      userId: context.user.id,
    });

    return {
      analysis,
      campaign: {
        id: campaign.id,
        artist_name: campaign.artist_name,
        allowed_categories: campaign.allowed_categories,
      },
    };
  });

export const createSubmission = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    giftFields.extend({
      confirmed: z.literal(true),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = context.getUserDb();
    const campaign = await activeCampaign(db, data.campaign_id);
    if (campaign.campaign_status !== "open") throw fail("This campaign is closed.", 409);
    if (campaign.submission_deadline && new Date(campaign.submission_deadline) < new Date()) {
      throw fail("The submission deadline has passed.", 409);
    }

    const existing = await db.entities.Submission.filter({
      user_id: context.user.id,
      campaign_id: campaign.id,
    });
    if (existing.length) {
      throw fail("You already have an entry for this artist campaign.", 409);
    }

    const analysis = await screenSubmission({
      db,
      campaign,
      category: data.category,
      title: data.title,
      images: data.images,
      phash: data.phash,
      userId: context.user.id,
    });

    if (analysis.verdict === "DOES_NOT_MEET_SUBMISSION_RULES") {
      throw fail(analysis.reasons[0] || "This submission does not meet the submission rules.", 422);
    }

    const profile = await ensureProfile(db, context.user);

    const submission = await db.entities.Submission.create({
      user_id: context.user.id,
      user_name: profile.display_name,
      campaign_id: campaign.id,
      artist_id: campaign.artist_id,
      artist_name: campaign.artist_name,
      event_id: campaign.event_id,
      title: data.title || "Untitled creation",
      description: data.description || "",
      category: data.category,
      materials: data.materials || "",
      dimensions: data.dimensions || "",
      message: data.message || "",
      reference_images: data.images,
      reference_phash: data.phash || null,
      analysis_result: analysis,
      analysis_mode: analysis.mode,
      status: verdictToStatus(analysis.verdict),
      deposit_deadline: campaign.deposit_deadline,
      review_reason: analysis.verdict === "MANUAL_REVIEW_REQUIRED" ? analysis.reasons.join(" ") : "",
    });

    await issueQR(db, submission);
    await Promise.allSettled([
      notify(
        db,
        context.user.id,
        "submission_received",
        "Submission received",
        `Your creation for ${campaign.artist_name} is in the review queue.`,
        `/gifts/${submission.id}`,
      ),
      audit(db, context.user, "submission_created", "Submission", submission.id, {
        campaign: campaign.id,
        verdict: analysis.verdict,
        mode: analysis.mode,
      }),
    ]);

    return { id: submission.id, status: submission.status, analysis };
  });

export const listMySubmissions = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getUserDb();
    const page = await db.entities.Submission.filter({ user_id: context.user.id }, "-created_date", 60);
    const rows = page.items ?? page;
    const [catalog, passes] = await Promise.all([
      loadCatalog(db).catch(() => buildCatalog()),
      db.entities.AccessPass.filter({ user_id: context.user.id }),
    ]);
    return Promise.all(
      rows.map(async (row) => {
        const campaign = catalog.campaigns.find((c) => c.id === row.campaign_id);
        const pass = passes.find((p) => p.submission_id === row.id && !p.revoked);
        const cell =
          pass?.compartment_id && (await db.entities.Compartment.get(pass.compartment_id).catch(() => null));
        const station = cell && (await db.entities.Locker.get(cell.locker_id).catch(() => null));
        return {
          ...row,
          event_name: catalog.events.find((e) => e.id === row.event_id)?.name ?? campaign?.event_name,
          submission_deadline: campaign?.submission_deadline,
          station: station?.name,
          cell: cell?.compartment_number,
        };
      }),
    );
  });

export const getMySubmission = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const db = context.getUserDb();
    const submission = await db.entities.Submission.get(data.id).catch(() => null);
    if (!submission || submission.user_id !== context.user.id) throw fail("Submission not found", 404);

    const [passes, deposits, clearances, campaign] = await Promise.all([
      db.entities.AccessPass.filter({ submission_id: submission.id }),
      db.entities.Deposit.filter({ submission_id: submission.id }),
      db.entities.SecurityClearance.filter({ submission_id: submission.id }),
      db.entities.ArtistCampaign.get(submission.campaign_id).catch(() => null),
    ]);

    const active = passes.find((p) => p.user_id === context.user.id && !p.revoked);
    const eligible =
      active?.authorized &&
      !active.used_at &&
      submission.status === "ACCESS_AUTHORIZED" &&
      Date.parse(active.expires_at) > Date.now() &&
      clearances.some((c) => c.clearance_type === "physical_inspection" && c.result === "approved") &&
      (
        await db.entities.FestivalPass.filter({
          user_id: context.user.id,
          event_id: submission.event_id,
          status: "verified",
        })
      ).length > 0;
    const pass = active
      ? {
          id: active.id,
          authorized: !!eligible,
          token: eligible ? active.token : null,
          used_at: active.used_at,
          expires_at: active.expires_at,
          compartment_id: active.compartment_id,
        }
      : null;
    let compartment = null;
    let locker = null;
    if (pass?.compartment_id) {
      compartment = await db.entities.Compartment.get(pass.compartment_id).catch(() => null);
      if (compartment) locker = await db.entities.Locker.get(compartment.locker_id).catch(() => null);
    }

    return {
      submission,
      pass,
      deposit: deposits[0] ?? null,
      clearances: clearances.map(({ clearance_type, timestamp, result }) => ({
        clearance_type,
        timestamp,
        result,
      })),
      campaign,
      compartment,
      locker: locker ? { id: locker.id, name: locker.name, location_label: locker.location_label } : null,
    };
  });

export const resubmitSubmission = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    giftFields.extend({
      id: z.string().min(1).max(64),
      confirmed: z.literal(true),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = context.getUserDb();
    const submission = await db.entities.Submission.get(data.id).catch(() => null);
    if (!submission || submission.user_id !== context.user.id) throw fail("Submission not found", 404);
    if (
      submission.status !== "DRAFT" &&
      (!["REJECTED", "MANUAL_REVIEW"].includes(submission.status) || !submission.resubmit_allowed)
    ) {
      throw fail("This submission cannot be resubmitted.", 409);
    }

    if (data.campaign_id !== submission.campaign_id) throw fail("Campaign mismatch", 409);
    const campaign = await activeCampaign(db, submission.campaign_id);
    if (campaign.event_id !== submission.event_id || campaign.artist_id !== submission.artist_id)
      throw fail("Campaign changed", 409);
    if (campaign.campaign_status !== "open") throw fail("This campaign is closed.", 409);

    const analysis = await screenSubmission({
      excludeId: submission.id,
      db,
      campaign,
      category: data.category,
      title: data.title,
      images: data.images,
      phash: data.phash,
      userId: context.user.id,
    });
    if (analysis.verdict === "DOES_NOT_MEET_SUBMISSION_RULES") {
      throw fail(analysis.reasons[0] || "This submission still does not meet the rules.", 422);
    }

    const updated = await db.entities.Submission.update(submission.id, {
      deposit_deadline: campaign.deposit_deadline,
      title: data.title || submission.title,
      description: data.description ?? submission.description,
      category: data.category,
      materials: data.materials ?? submission.materials,
      dimensions: data.dimensions ?? submission.dimensions,
      message: data.message ?? submission.message,
      reference_images: data.images,
      reference_phash: data.phash || null,
      analysis_result: analysis,
      analysis_mode: analysis.mode,
      status: verdictToStatus(analysis.verdict),
      review_reason: "",
      reviewed_by: null,
      resubmit_allowed: false,
    });

    await db.entities.ArtworkQR.updateMany({submission_id:submission.id,state:"issued"},{$set:{state:"superseded"}});
    await issueQR(db, updated);
    await notify(
      db,
      context.user.id,
      "submission_received",
      "Submission received",
      campaign.artist_name + " · In review",
      "/gifts/" + submission.id,
    );
    await audit(db, context.user, "submission_resubmitted", "Submission", submission.id, {
      verdict: analysis.verdict,
    });
    return { id: updated.id, status: updated.status };
  });

/* ------------------------------------------------------------ account data */

export const deleteMyData = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getUserDb();
    const userId = context.user.id;
    const submissions = await db.entities.Submission.filter({ user_id: userId });

    // Operational records stay for security and accountability, but lose personal detail.
    for (const submission of submissions) {
      const keep =
        submission.status === "DELIVERED" ||
        submission.status === "DEPOSITED" ||
        submission.status === "FINAL_SECURITY_REVIEW";
      if (keep) {
        await db.entities.Submission.update(submission.id, {
          user_name: "Deleted fan",
          message: "",
          description: "",
        });
      } else {
        await db.entities.Submission.delete(submission.id);
      }
    }

    await db.entities.Notification.deleteMany({ user_id: userId });
    await db.entities.ArtworkQR.deleteMany({ user_id: userId });
    const liked = await db.entities.ArtworkReaction.filter({ user_id: userId, kind: "like" });
    await db.entities.ArtworkReaction.deleteMany({ user_id: userId });
    for (const id of new Set(liked.map((row) => row.artwork_id))) {
      if (await db.entities.ArtworkPublication.get(id).catch(() => null)) await refreshLikes(db, id);
    }
    const profiles = await db.entities.UserProfile.filter({ user_id: userId });
    for (const profile of profiles) {
      await db.entities.UserProfile.update(profile.id, {
        display_name: "Deleted fan",
        email: "",
        avatar: null,
        favorite_artist_ids: [],
      });
    }

    await audit(db, context.user, "account_data_deleted", "UserProfile", userId, {
      kept: submissions.filter((s) => s.status === "DELIVERED").length,
    });
    return { ok: true };
  });
