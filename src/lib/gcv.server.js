import { secrets } from "base44:runtime";

/**
 * Google Cloud Vision adapter — server only.
 *
 * The API key is read from the GCV_SERVICE_KEY app secret at request time and is only ever
 * used inside this worker. It is never returned to the browser, logged, or embedded in
 * client code. Images are sent inline as base64 because private FANVAULT uploads are not
 * publicly reachable by Google.
 *
 * Vision output is a recognition result, never proof that an object is physically safe.
 */

export const GCV_PROVIDER = "google_cloud_vision";
export const GCV_ENDPOINT = "https://vision.googleapis.com/v1/images:annotate";
export const GCV_FEATURES = [
  "LABEL_DETECTION",
  "OBJECT_LOCALIZATION",
  "TEXT_DETECTION",
  "SAFE_SEARCH_DETECTION",
];

const MAX_BYTES = 8 * 1024 * 1024;
const SAFETY_NOTE =
  "Automated recognition only. It cannot prove an object is physically safe — mandatory staff clearance stays in force.";

export function gcvKey() {
  return secrets.get("GCV_SERVICE_KEY") || null;
}

export function gcvConfigured() {
  return Boolean(gcvKey());
}

export function isGoogleVision(service) {
  return service?.provider_name === GCV_PROVIDER;
}

function fail(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

const round = (value) => Math.round((Number(value) || 0) * 1000) / 1000;

function toBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** Reads a private upload (or public URL) into base64 for inline annotation. */
export async function fetchImageBase64(db, uri) {
  if (!uri) throw fail("No image provided.", 400);
  let url = uri;
  if (!uri.startsWith("http")) {
    const signed = await db.integrations.Core.CreateFileSignedUrl({ file_uri: uri, expires_in: 600 });
    url = signed.signed_url;
  }
  const response = await fetch(url);
  if (!response.ok) throw fail(`Could not read the uploaded file (${response.status}).`, 502);
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength > MAX_BYTES) throw fail("File is too large for recognition (max 8 MB).", 413);
  return toBase64(new Uint8Array(buffer));
}

function boxOf(poly) {
  const points = poly?.normalizedVertices ?? [];
  if (points.length === 0) return null;
  const xs = points.map((p) => p.x ?? 0);
  const ys = points.map((p) => p.y ?? 0);
  return {
    x: round(Math.min(...xs)),
    y: round(Math.min(...ys)),
    w: round(Math.max(...xs) - Math.min(...xs)),
    h: round(Math.max(...ys) - Math.min(...ys)),
  };
}

/** Flattens one Google Cloud Vision response into the shape FANVAULT stores. */
export function normalizeGcv(result) {
  const labels = (result.labelAnnotations ?? [])
    .map((item) => ({ name: item.description, score: round(item.score) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);

  const objects = (result.localizedObjectAnnotations ?? [])
    .map((item) => ({ name: item.name, score: round(item.score), box: boxOf(item.boundingPoly) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);

  const fullText = result.fullTextAnnotation?.text ?? result.textAnnotations?.[0]?.description ?? "";
  const safe = result.safeSearchAnnotation ?? {};
  const levels = ["adult", "spoof", "medical", "violence", "racy"];
  const safe_search = {};
  for (const key of levels) safe_search[key] = safe[key] ?? "UNKNOWN";
  const flags = levels.filter((key) => ["LIKELY", "VERY_LIKELY"].includes(safe_search[key]));

  return {
    labels,
    objects,
    text: {
      full: (fullText || "").slice(0, 2000),
      word_count: (fullText || "").trim() ? fullText.trim().split(/\s+/).length : 0,
    },
    safe_search,
    flags,
    safety_note: SAFETY_NOTE,
  };
}

/** Calls images:annotate with the four required feature types. */
export async function annotateImage({ imageBase64, imageUri, features = GCV_FEATURES, timeoutMs = 20000 }) {
  const key = gcvKey();
  if (!key) throw fail("Google Cloud Vision is not configured — add the GCV_SERVICE_KEY secret.", 400);
  if (!imageBase64 && !imageUri) throw fail("No image provided.", 400);

  const body = {
    requests: [
      {
        image: imageBase64 ? { content: imageBase64 } : { source: { imageUri } },
        features: features.map((type) => ({ type, maxResults: 20 })),
      },
    ],
  };

  const started = Date.now();
  let response;
  try {
    response = await fetch(`${GCV_ENDPOINT}?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw fail(`Google Cloud Vision request failed: ${error.message}`, 502);
  }
  const ms = Date.now() - started;

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message = payload?.error?.message || `Google Cloud Vision responded ${response.status}`;
    throw fail(message, response.status === 403 || response.status === 400 ? 401 : 502);
  }

  const first = payload?.responses?.[0] ?? {};
  if (first.error) throw fail(first.error.message || "Vision request failed.", 502);

  return { analysis: normalizeGcv(first), raw: first, response_time: ms };
}

/** Ticket identifiers look like BP-DEMO-0001 — pull candidates out of recognised text. */
export function extractCodes(text) {
  const matches = (text || "").toUpperCase().match(/\b[A-Z0-9]{2,8}(?:[-/][A-Z0-9]{2,10}){1,4}\b/g) ?? [];
  const unique = [...new Set(matches.map((value) => value.replace(/[/]/g, "-")))];
  return unique.filter((value) => value.replace(/[^A-Z0-9]/g, "").length >= 6).slice(0, 8);
}