import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, cvConfig, fail } from "@/lib/fv.server";
import {
  GCV_FEATURES,
  GCV_PROVIDER,
  annotateImage,
  fetchImageBase64,
  gcvConfigured,
  isGoogleVision,
} from "@/lib/gcv.server";

/** 1×1 PNG used only to prove the stored key is accepted by Google. */
const PING_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const SERVICE_TYPES = ["object_classification", "ocr", "similarity", "moderation"];

function requireAdmin(context) {
  if (context.user.role !== "admin") throw fail("Organiser access required", 403);
}

async function signedImage(db, ref) {
  if (!ref) return null;
  if (ref.startsWith("http")) return ref;
  const signed = await db.integrations.Core.CreateFileSignedUrl({ file_uri: ref, expires_in: 900 });
  return signed.signed_url;
}

function normalizeAnalysis(raw, submissionId) {
  const missing = [];
  if (!raw || typeof raw !== "object") missing.push("response body");
  else {
    if (!raw.object_category) missing.push("object_category");
    if (typeof raw.category_confidence !== "number") missing.push("category_confidence");
    if (!raw.visible_rules_result) missing.push("visible_rules_result");
  }
  if (missing.length > 0) {
    return { ok: false, error: `Missing mandatory field(s): ${missing.join(", ")}`, normalized: null };
  }
  return {
    ok: true,
    normalized: {
      submission_id: raw.submission_id ?? submissionId ?? null,
      object_category: raw.object_category,
      category_confidence: raw.category_confidence,
      detected_text: raw.detected_text ?? null,
      suggested_artist_id: raw.suggested_artist_id ?? null,
      visible_rules_result: raw.visible_rules_result,
      manual_review_required:
        typeof raw.manual_review_required === "boolean"
          ? raw.manual_review_required
          : raw.category_confidence < 0.55,
      analysis_mode: "live",
    },
  };
}

function normalizeSimilarity(raw, submissionId) {
  const missing = [];
  if (!raw || typeof raw !== "object") missing.push("response body");
  else {
    if (typeof raw.visual_similarity_score !== "number") missing.push("visual_similarity_score");
    if (!raw.verification_result) missing.push("verification_result");
  }
  if (missing.length > 0) {
    return { ok: false, error: `Missing mandatory field(s): ${missing.join(", ")}`, normalized: null };
  }
  return {
    ok: true,
    normalized: {
      submission_id: raw.submission_id ?? submissionId ?? null,
      visual_similarity_score: raw.visual_similarity_score,
      category_consistent: Boolean(raw.category_consistent),
      weight_consistent: raw.weight_consistent ?? null,
      verification_result: raw.verification_result,
      final_staff_clearance_required: true,
    },
  };
}

function simulatedAnalysis(submissionId) {
  return {
    submission_id: submissionId ?? "SUB-DEMO-0042",
    object_category: "paper_artwork",
    category_confidence: 0.96,
    detected_text: "DEMO — simulated response",
    suggested_artist_id: null,
    visible_rules_result: "eligible_for_review",
    manual_review_required: true,
    analysis_mode: "demo",
  };
}

async function logCall(db, service, status, ms, detail) {
  await db.entities.AIRequestLog.create({
    service_id: service?.id ?? null,
    service_type: service?.service_type ?? "object_classification",
    status,
    response_time: ms,
    detail: typeof detail === "string" ? detail.slice(0, 400) : JSON.stringify(detail ?? {}).slice(0, 400),
  });
}

export const getVisionEngine = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    const db = context.getUserDb();
    const [services, logs] = await Promise.all([
      db.entities.AIServiceConfiguration.list("-created_date", 20),
      db.entities.AIRequestLog.list("-created_date", 200),
    ]);
    const rows = services.items ?? services;
    const allLogs = logs.items ?? logs;
    const cv = cvConfig();

    const byType = {};
    for (const type of SERVICE_TYPES) {
      const service = rows.find((row) => row.service_type === type) ?? null;
      const mine = allLogs.filter((log) => log.service_type === type);
      const successes = mine.filter((log) => log.status === "success");
      const avg = mine.length
        ? Math.round(mine.reduce((sum, log) => sum + (log.response_time ?? 0), 0) / mine.length)
        : 0;
      byType[type] = {
        service,
        total: mine.length,
        success: successes.length,
        last_success_at: service?.last_success_at ?? null,
        last_error: service?.last_error ?? null,
        avg_response: avg,
        estimated_cost: Number(((mine.length * (service?.cost_per_call ?? 0)) || 0).toFixed(2)),
        effective_endpoint: service?.endpoint || cv.url || "",
      };
    }

    return {
      services: byType,
      logs: allLogs.slice(0, 40),
      keyConfigured: Boolean(cv.key) || gcvConfigured(),
      endpointConfigured: Boolean(cv.url),
      gcv: { configured: gcvConfigured(), provider: GCV_PROVIDER, features: GCV_FEATURES },
      recent: allLogs.slice(0, 10),
    };
  });

export const saveService = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().max(64).optional(),
      service_type: z.enum(SERVICE_TYPES),
      provider_name: z.string().max(80).optional(),
      endpoint: z.string().max(300).optional(),
      model_identifier: z.string().max(120).optional(),
      auth_method: z.enum(["bearer", "api_key_header", "none"]).optional(),
      timeout_ms: z.number().min(1000).max(60000).optional(),
      enabled: z.boolean().optional(),
      mode: z.enum(["live", "demo", "manual"]).optional(),
      cost_per_call: z.number().min(0).max(100).optional(),
      notes: z.string().max(400).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    const db = context.getUserDb();
    const { id, ...patch } = data;
    const existing = id
      ? await db.entities.AIServiceConfiguration.get(id).catch(() => null)
      : (await db.entities.AIServiceConfiguration.filter({ service_type: data.service_type }))[0];

    const saved = existing
      ? await db.entities.AIServiceConfiguration.update(existing.id, patch)
      : await db.entities.AIServiceConfiguration.create(patch);

    await audit(db, context.user, "vision_service_saved", "AIServiceConfiguration", saved.id, {
      type: saved.service_type,
      mode: saved.mode,
      enabled: saved.enabled,
    });
    return saved;
  });

export const testVisionConnection = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ service_type: z.enum(SERVICE_TYPES) }))
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    const db = context.getUserDb();
    const cv = cvConfig();
    const service = (await db.entities.AIServiceConfiguration.filter({ service_type: data.service_type }))[0] ?? null;
    const endpoint = (service?.endpoint || cv.url || "").replace(/\/$/, "");

    if (gcvConfigured() && (isGoogleVision(service) || !endpoint)) {
      const started = Date.now();
      try {
        const { response_time } = await annotateImage({
          imageBase64: PING_PNG,
          features: GCV_FEATURES,
          timeoutMs: service?.timeout_ms ?? 15000,
        });
        await logCall(db, service, "success", response_time, "Google Cloud Vision credential check");
        if (service) {
          await db.entities.AIServiceConfiguration.update(service.id, {
            last_success_at: new Date().toISOString(),
            last_error: "",
          });
        }
        return {
          ok: true,
          provider: GCV_PROVIDER,
          status: 200,
          response_time,
          features: GCV_FEATURES,
        };
      } catch (error) {
        const ms = Date.now() - started;
        await logCall(db, service, "error", ms, error.message);
        if (service) await db.entities.AIServiceConfiguration.update(service.id, { last_error: error.message });
        return { ok: false, provider: GCV_PROVIDER, error: error.message, response_time: ms };
      }
    }

    if (!endpoint) {
      await logCall(db, service, "error", 0, "No endpoint configured");
      if (service) await db.entities.AIServiceConfiguration.update(service.id, { last_error: "No endpoint configured" });
      return { ok: false, error: "No endpoint configured. Add the service URL first." };
    }

    const started = Date.now();
    try {
      const response = await fetch(`${endpoint}/health`, {
        method: "GET",
        headers: {
          ...(cv.key ? { authorization: `Bearer ${cv.key}` } : {}),
        },
        signal: AbortSignal.timeout(service?.timeout_ms ?? 15000),
      });
      const ms = Date.now() - started;
      const reachable = response.status < 500;
      await logCall(db, service, response.ok ? "success" : "error", ms, `HTTP ${response.status}`);
      if (service) {
        await db.entities.AIServiceConfiguration.update(service.id, {
          last_success_at: response.ok ? new Date().toISOString() : service.last_success_at,
          last_error: response.ok ? "" : `HTTP ${response.status} from ${endpoint}/health`,
        });
      }
      return {
        ok: response.ok,
        reachable,
        status: response.status,
        response_time: ms,
        error: response.ok ? null : `Endpoint answered HTTP ${response.status}`,
      };
    } catch (error) {
      const ms = Date.now() - started;
      await logCall(db, service, "error", ms, error.message);
      if (service) await db.entities.AIServiceConfiguration.update(service.id, { last_error: error.message });
      return { ok: false, reachable: false, error: error.message, response_time: ms };
    }
  });

export const runVisionPlayground = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      service_type: z.enum(SERVICE_TYPES).default("object_classification"),
      image: z.string().min(1).max(600),
      declared_category: z.string().max(60).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    const db = context.getUserDb();
    const cv = cvConfig();
    const service = (await db.entities.AIServiceConfiguration.filter({ service_type: data.service_type }))[0] ?? null;
    const mode = service?.mode ?? (gcvConfigured() ? "live" : "demo");
    const endpoint = (service?.endpoint || cv.url || "").replace(/\/$/, "");

    if (mode === "manual") {
      return { ok: false, manual: true, mode, error: "Manual mode — submissions go straight to staff review. No API call was made." };
    }
    if (mode === "demo" && !(gcvConfigured() && (isGoogleVision(service) || !service?.endpoint))) {
      await logCall(db, service, "simulated", 0, "Demo mode simulated response");
      return {
        ok: true,
        mode: "demo",
        simulated: true,
        normalized: simulatedAnalysis(null),
        raw: { simulated: true, note: "Clearly labelled simulated response — no external service was called." },
        response_time: 0,
      };
    }
    if (gcvConfigured() && (isGoogleVision(service) || !endpoint)) {
      const started = Date.now();
      try {
        const imageBase64 = await fetchImageBase64(db, data.image);
        const { analysis, response_time } = await annotateImage({
          imageBase64,
          features: GCV_FEATURES,
          timeoutMs: service?.timeout_ms ?? 20000,
        });
        await logCall(
          db,
          service,
          "success",
          response_time,
          `GCV — ${analysis.labels.length} labels, ${analysis.objects.length} objects`,
        );
        if (service) {
          await db.entities.AIServiceConfiguration.update(service.id, {
            last_success_at: new Date().toISOString(),
            last_error: "",
          });
        }
        return {
          ok: true,
          mode: "live",
          provider: GCV_PROVIDER,
          analysis,
          raw: analysis,
          response_time,
        };
      } catch (error) {
        const ms = Date.now() - started;
        await logCall(db, service, "error", ms, error.message);
        if (service) await db.entities.AIServiceConfiguration.update(service.id, { last_error: error.message });
        return { ok: false, mode: "live", provider: GCV_PROVIDER, error: error.message, response_time: ms };
      }
    }
    if (!endpoint) {
      return { ok: false, mode, error: "Live mode is selected but no endpoint is configured. No simulated fallback was used." };
    }

    const started = Date.now();
    try {
      const imageUrl = await signedImage(db, data.image);
      const response = await fetch(`${endpoint}/analyze`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(cv.key ? { authorization: `Bearer ${cv.key}` } : {}),
        },
        body: JSON.stringify({
          images: [imageUrl],
          declared_category: data.declared_category ?? null,
          model: service?.model_identifier ?? null,
        }),
        signal: AbortSignal.timeout(service?.timeout_ms ?? 20000),
      });
      const ms = Date.now() - started;
      const text = await response.text();
      let raw = null;
      try {
        raw = JSON.parse(text);
      } catch {
        raw = { raw_text: text.slice(0, 500) };
      }
      if (!response.ok) {
        await logCall(db, service, "error", ms, `HTTP ${response.status}`);
        return { ok: false, mode: "live", error: `Service responded HTTP ${response.status}`, raw, response_time: ms };
      }
      const normalized = normalizeAnalysis(raw, null);
      await logCall(db, service, normalized.ok ? "success" : "error", ms, normalized.ok ? "normalized" : normalized.error);
      if (service) {
        await db.entities.AIServiceConfiguration.update(service.id, {
          last_success_at: normalized.ok ? new Date().toISOString() : service.last_success_at,
          last_error: normalized.ok ? "" : normalized.error,
        });
      }
      return { ok: normalized.ok, mode: "live", normalized: normalized.normalized, raw, error: normalized.error ?? null, response_time: ms };
    } catch (error) {
      const ms = Date.now() - started;
      await logCall(db, service, "error", ms, error.message);
      if (service) await db.entities.AIServiceConfiguration.update(service.id, { last_error: error.message });
      return { ok: false, mode: "live", error: error.message, response_time: ms };
    }
  });

export const runSimilarityTest = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ image_a: z.string().min(1).max(600), image_b: z.string().min(1).max(600) }))
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    const db = context.getUserDb();
    const cv = cvConfig();
    const service = (await db.entities.AIServiceConfiguration.filter({ service_type: "similarity" }))[0] ?? null;
    const mode = service?.mode ?? "demo";
    const endpoint = (service?.endpoint || cv.url || "").replace(/\/$/, "");

    if (isGoogleVision(service)) {
      return {
        ok: false,
        mode,
        provider: GCV_PROVIDER,
        error:
          "Google Cloud Vision cannot compare two images. Configure a dedicated comparison service — the internal perceptual-hash check in the deposit flow stays active.",
      };
    }
    if (mode === "manual") {
      return { ok: false, manual: true, mode, error: "Manual mode — no similarity call was made." };
    }
    if (mode === "demo") {
      await logCall(db, service, "simulated", 0, "Demo similarity response");
      return {
        ok: true,
        mode: "demo",
        simulated: true,
        normalized: {
          submission_id: null,
          visual_similarity_score: 0.94,
          category_consistent: true,
          weight_consistent: true,
          verification_result: "consistent_with_reference",
          final_staff_clearance_required: true,
        },
        raw: { simulated: true, note: "Clearly labelled simulated response." },
      };
    }
    if (!endpoint) {
      return { ok: false, mode, error: "Live mode is selected but no endpoint is configured. No simulated fallback was used." };
    }

    const started = Date.now();
    try {
      const [a, b] = await Promise.all([signedImage(db, data.image_a), signedImage(db, data.image_b)]);
      const response = await fetch(`${endpoint}/compare`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(cv.key ? { authorization: `Bearer ${cv.key}` } : {}),
        },
        body: JSON.stringify({ reference_image: a, deposit_image: b }),
        signal: AbortSignal.timeout(service?.timeout_ms ?? 20000),
      });
      const ms = Date.now() - started;
      const raw = await response.json().catch(() => ({}));
      if (!response.ok) {
        await logCall(db, service, "error", ms, `HTTP ${response.status}`);
        return { ok: false, mode: "live", error: `Service responded HTTP ${response.status}`, raw, response_time: ms };
      }
      const normalized = normalizeSimilarity(raw, null);
      await logCall(db, service, normalized.ok ? "success" : "error", ms, normalized.ok ? "normalized" : normalized.error);
      return { ok: normalized.ok, mode: "live", normalized: normalized.normalized, raw, error: normalized.error ?? null, response_time: ms };
    } catch (error) {
      const ms = Date.now() - started;
      await logCall(db, service, "error", ms, error.message);
      return { ok: false, mode: "live", error: error.message, response_time: ms };
    }
  });