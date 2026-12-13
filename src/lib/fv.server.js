import { inspectImages } from "./imagga.server.js";
import { secrets } from "base44:runtime";
import { annotateImage, fetchImageBase64, gcvConfigured, isGoogleVision } from "@/lib/gcv.server";

/** Server-only helpers for FANVAULT. Never imported by browser code. */

export const STAFF_ROLES = ["moderator", "organizer", "artist_manager"];

export function fail(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

export async function ensureProfile(db, user) {
  const existing = await db.entities.UserProfile.filter({ user_id: user.id });
  if (existing.length > 0) return existing[0];

  return db.entities.UserProfile.create({
    user_id: user.id,
    display_name: user.full_name || (user.email ? user.email.split("@")[0] : "Fan"),
    email: user.email,
    language: "en",
    staff_role: user.role === "admin" ? "organizer" : "fan",
    favorite_artist_ids: [],
  });
}

/** Returns { db, profile, staffRole } or throws 403. App admins always count as organizers. */
export async function requireStaff(context, allowed = ["moderator", "organizer"]) {
  const db = context.getUserDb();
  const profile = await ensureProfile(db, context.user);
  if (context.user.role === "admin") return { db, profile, staffRole: "organizer" };
  if (!allowed.includes(profile.staff_role)) throw fail("Staff access required", 403);
  return { db, profile, staffRole: profile.staff_role };
}

export async function notify(db, userId, type, title, message, link) {
  if (!userId) return null;
  return db.entities.Notification.create({ user_id: userId, type, title, message, link, read: false });
}

export async function audit(db, actor, action, entityType, entityId, details, severity = "info") {
  return db.entities.AuditLog.create({
    actor_id: actor?.id ?? null,
    actor_name: actor?.full_name || actor?.email || "system",
    action,
    entity_type: entityType,
    entity_id: entityId ?? null,
    details: typeof details === "string" ? details : JSON.stringify(details ?? {}),
    severity,
  });
}

export function randomToken(bytes = 18) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Unbiased Fisher–Yates using the platform CSPRNG. */
export function secureShuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const [value] = crypto.getRandomValues(new Uint32Array(1));
    const j = Math.floor((value / 4294967296) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Hamming similarity between two 64-bit average hashes (hex). Returns 0–100 or null. */
export function phashSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) return null;
  let distance = 0;
  for (let i = 0; i < a.length; i++) {
    const xor = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    distance += ((xor >> 3) & 1) + ((xor >> 2) & 1) + ((xor >> 1) & 1) + (xor & 1);
  }
  return Math.round((1 - distance / (a.length * 4)) * 100);
}

export function cvConfig() {
  const url = secrets.get("CV_SERVICE_URL");
  const key = secrets.get("CV_CUSTOM_KEY");
  return {
    url: url || null,
    configured: Boolean(url || (secrets.get("CV_SERVICE_KEY") && secrets.get("CV_SERVICE_SECRET"))),
    key: key || null,
  };
}

// Reuse a completed preview on confirmation. No photos or credentials are cached.
const imageResults = new Map();
async function checkedTags(db, userId, images, key, secret) {
  const digest = await sha256(JSON.stringify([userId, images]));
  const now = Date.now();
  for (const [id, entry] of imageResults) if (entry.expires <= now) imageResults.delete(id);
  const existing = imageResults.get(digest);
  if (existing) return existing.result;
  const result = await inspectImages(db, images, key, secret);
  if (imageResults.size >= 256) imageResults.delete(imageResults.keys().next().value);
  imageResults.set(digest, { result, expires: now + 120000 });
  return result;
}

const PROHIBITED_HINTS = ["electronic", "battery", "food", "liquid", "powder", "sharp", "sealed", "package"];

/**
 * Preliminary image screening.
 *
 * Real checks always run: accepted-category validation and aHash duplicate detection.
 * An object/text/artist prediction is only ever produced by the configured external
 * computer-vision service. With no service configured the verdict is MANUAL_REVIEW_REQUIRED
 * and the result is flagged demo_mode — nothing is ever presented as a real AI check.
 */
export async function screenSubmission({ db, campaign, category, images, phash, userId, title, excludeId }) {
  const reasons = [];
  const allowed = campaign.allowed_categories ?? [];
  const categoryAllowed = allowed.length === 0 || allowed.includes(category);

  let duplicate = false;
  let duplicateOf = null;
  if (phash) {
    const mine = await db.entities.Submission.filter({ user_id: userId });
    for (const existing of mine) {
      if (existing.id === excludeId || !existing.reference_phash) continue;
      const score = phashSimilarity(existing.reference_phash, phash);
      if (score !== null && score >= 94) {
        duplicate = true;
        duplicateOf = existing.title;
        break;
      }
    }
  }

  const prohibited = PROHIBITED_HINTS.find((word) =>
    `${title ?? ""} ${category}`
      .toLowerCase()
      .split(/[^a-z]+/)
      .includes(word),
  );

  const base = {
    checked_at: new Date().toISOString(),
    duplicate,
    duplicate_of: duplicateOf,
    category_allowed: categoryAllowed,
    detected_text: null,
    predicted_category: null,
    confidence: null,
    suggested_artist: null,
    suggested_artist_id: null,
    reasons,
  };

  if (!categoryAllowed) {
    reasons.push(`“${category}” is not an accepted category for this campaign.`);
    return { ...base, verdict: "DOES_NOT_MEET_SUBMISSION_RULES", mode: "manual", demo_mode: false };
  }
  if (prohibited) {
    reasons.push(`Objects described as “${prohibited}” are not accepted in this MVP.`);
    return { ...base, verdict: "DOES_NOT_MEET_SUBMISSION_RULES", mode: "manual", demo_mode: false };
  }
  if (!images || images.length === 0) {
    reasons.push("At least one clear front photograph is required.");
    return { ...base, verdict: "DOES_NOT_MEET_SUBMISSION_RULES", mode: "manual", demo_mode: false };
  }
  if (duplicate) {
    reasons.push("This photograph is a near-duplicate of a creation you already submitted.");
    return { ...base, verdict: "DOES_NOT_MEET_SUBMISSION_RULES", mode: "manual", demo_mode: false };
  }

  const key = secrets.get("CV_SERVICE_KEY");
  const secret = secrets.get("CV_SERVICE_SECRET");
  if (key || secret) {
    try {
      if (!key || !secret) throw Error("Incomplete configuration");
      const { labels, flag } = await checkedTags(db, userId, images, key, secret);
      if (flag) reasons.push("Prohibited object indicator: " + flag + ". Check the campaign rules.");
      return {
        ...base,
        provider: "Imagga",
        labels,
        predicted_category: labels[0].name,
        confidence: labels[0].score,
        mode: "external",
        demo_mode: false,
        human_clearance_required: true,
        verdict: flag ? "DOES_NOT_MEET_SUBMISSION_RULES" : "ELIGIBLE_FOR_REVIEW",
      };
    } catch {
      reasons.push("Imagga did not return usable tags. Staff review is required.");
      return { ...base, mode: "manual", demo_mode: false, verdict: "MANUAL_REVIEW_REQUIRED" };
    }
  }
  const cv = cvConfig();
  const liveService =
    (await db.entities.AIServiceConfiguration.filter({ service_type: "object_classification" }))[0] ?? null;
  const endpoint = ((liveService?.mode === "live" ? liveService.endpoint : "") || cv.url || "").replace(/\/$/, "");
  const useGoogle = gcvConfigured() && (isGoogleVision(liveService) || !endpoint);

  if (useGoogle) {
    try {
      const analyses = [];
      for (const uri of images.slice(0, 3)) {
        const imageBase64 = await fetchImageBase64(db, uri);
        const { analysis } = await annotateImage({
          imageBase64,
          timeoutMs: liveService?.timeout_ms ?? 20000,
        });
        analyses.push(analysis);
      }
      const merged = mergeGcv(analyses);
      const flagged = merged.flags.filter((flag) => ["adult", "violence", "racy"].includes(flag));
      if (flagged.length > 0) {
        reasons.push(`SafeSearch flagged this content (${flagged.join(", ")}).`);
      }
      return {
        ...base,
        provider: "google_cloud_vision",
        labels: merged.labels,
        objects: merged.objects,
        detected_text: merged.text.full.slice(0, 500),
        text_word_count: merged.text.word_count,
        safe_search: merged.safe_search,
        safe_search_flags: merged.flags,
        predicted_category: merged.labels[0]?.name ?? null,
        confidence: merged.labels[0]?.score ?? null,
        safety_note: merged.safety_note,
        human_clearance_required: true,
        mode: "external",
        demo_mode: false,
        reasons,
        verdict: flagged.length > 0 ? "DOES_NOT_MEET_SUBMISSION_RULES" : "ELIGIBLE_FOR_REVIEW",
      };
    } catch (error) {
      reasons.push(`Google Cloud Vision unavailable (${error.message}). Sent to manual review.`);
      return { ...base, verdict: "MANUAL_REVIEW_REQUIRED", mode: "manual", demo_mode: false };
    }
  }

  if (!endpoint) {
    reasons.push(
      "No computer-vision service is configured, so automatic object, text and artist detection could not run.",
    );
    return { ...base, verdict: "MANUAL_REVIEW_REQUIRED", mode: "demo", demo_mode: true };
  }

  try {
    const signedImages = await Promise.all(
      images.slice(0, 4).map(async (uri) => {
        if (uri.startsWith("http")) return uri;
        const signed = await db.integrations.Core.CreateFileSignedUrl({ file_uri: uri, expires_in: 900 });
        return signed.signed_url;
      }),
    );

    const response = await fetch(`${endpoint}/analyze`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(cv.key ? { authorization: `Bearer ${cv.key}` } : {}),
      },
      body: JSON.stringify({
        images: signedImages,
        declared_category: category,
        allowed_categories: allowed,
        campaign_id: campaign.id,
      }),
      signal: AbortSignal.timeout(liveService?.timeout_ms ?? 20000),
    });

    if (!response.ok) throw fail(`Vision service responded ${response.status}`, 502);
    const data = await response.json();

    const merged = {
      ...base,
      predicted_category: data.predicted_category ?? null,
      confidence: typeof data.confidence === "number" ? data.confidence : null,
      detected_text: data.detected_text ?? null,
      suggested_artist: data.suggested_artist ?? null,
      suggested_artist_id: data.suggested_artist_id ?? null,
      duplicate: Boolean(data.duplicate) || duplicate,
      mode: "external",
      demo_mode: false,
    };

    if (data.duplicate) {
      reasons.push("The vision service reports a duplicate of an existing submission.");
      return { ...merged, verdict: "DOES_NOT_MEET_SUBMISSION_RULES" };
    }
    if (data.compliant === false) {
      reasons.push(data.reason || "The visible content does not meet the submission rules.");
      return { ...merged, verdict: "DOES_NOT_MEET_SUBMISSION_RULES" };
    }
    if (data.manual_review_required || (merged.confidence ?? 0) < 0.55) {
      reasons.push("Model confidence is too low for an automatic result — staff review required.");
      return { ...merged, verdict: "MANUAL_REVIEW_REQUIRED" };
    }
    return { ...merged, verdict: "ELIGIBLE_FOR_REVIEW" };
  } catch (error) {
    reasons.push(`Vision service unavailable (${error.message}). Sent to manual review.`);
    return { ...base, verdict: "MANUAL_REVIEW_REQUIRED", mode: "manual", demo_mode: false };
  }
}

const SAFE_RANK = ["UNKNOWN", "VERY_UNLIKELY", "UNLIKELY", "POSSIBLE", "LIKELY", "VERY_LIKELY"];

/** Combines several Google Cloud Vision responses (front, back, detail) into one result. */
export function mergeGcv(list) {
  const labels = [];
  const objects = [];
  const texts = [];
  const safe_search = {};
  const flags = new Set();

  for (const item of list) {
    for (const label of item.labels ?? []) {
      const found = labels.find((row) => row.name === label.name);
      if (found) found.score = Math.max(found.score, label.score);
      else labels.push({ ...label });
    }
    for (const object of item.objects ?? []) {
      if (!objects.some((row) => row.name === object.name)) objects.push({ ...object });
    }
    if (item.text?.full) texts.push(item.text.full);
    for (const [key, value] of Object.entries(item.safe_search ?? {})) {
      if (SAFE_RANK.indexOf(value) > SAFE_RANK.indexOf(safe_search[key] ?? "UNKNOWN")) {
        safe_search[key] = value;
      }
    }
    for (const flag of item.flags ?? []) flags.add(flag);
  }

  labels.sort((a, b) => b.score - a.score);
  objects.sort((a, b) => b.score - a.score);
  const joined = texts.join("\n");

  return {
    labels: labels.slice(0, 20),
    objects: objects.slice(0, 20),
    text: {
      full: joined.slice(0, 2000),
      word_count: joined.trim() ? joined.trim().split(/\s+/).length : 0,
    },
    safe_search,
    flags: [...flags],
    safety_note:
      list[0]?.safety_note ??
      "Automated recognition only. It cannot prove an object is physically safe — mandatory staff clearance stays in force.",
  };
}

export function verdictToStatus(verdict) {
  if (verdict === "DOES_NOT_MEET_SUBMISSION_RULES") return "REJECTED";
  if (verdict === "MANUAL_REVIEW_REQUIRED") return "MANUAL_REVIEW";
  return "SUBMITTED";
}

export function statusForStaffQueue() {
  return ["SUBMITTED", "MANUAL_REVIEW", "AI_ANALYSIS"];
}
