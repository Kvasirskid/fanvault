import { createFileRoute } from "@tanstack/react-router";
import { verifyCaller } from "@/lib/auth-middleware";

/**
 * ESP32 / ESP32-CAM hardware endpoint.
 * POST /api/public-routes/locker/:action
 * Headers: x-device-id, x-device-secret
 *
 * Actions: validate-access | heartbeat | confirm-deposit | report-error
 * Every call is authenticated against the locker's hashed device secret.
 * These endpoints can never mark an object as delivered.
 */
async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function verifyDevice({ request, context }) {
  const deviceId = request.headers.get("x-device-id");
  const secret = request.headers.get("x-device-secret");
  if (context.localBase44 || !deviceId || !secret) return null;

  const db = context.getBase44().asServiceRole;
  const lockers = await db.entities.Locker.filter({ device_id: deviceId });
  const locker = lockers[0];
  if (!locker?.device_secret_hash) return null;

  const hash = await sha256Hex(secret);
  if (hash !== locker.device_secret_hash) return null;
  return { locker };
}

export const Route = createFileRoute("/api/public-routes/locker/$action")({
  server: {
    middleware: [verifyCaller(verifyDevice)],
    handlers: {
      POST: async ({ request, params, context }) => {
        const { heartbeat, recordDeposit, reportError, validatePass } =
          await import("@/lib/api/locker-core.server");

        let body = {};
        try {
          body = await request.json();
        } catch {
          body = {};
        }

        const db = context.getBase44().asServiceRole;
        const locker = context.caller.locker;
        const actor = { id: `device:${locker.device_id}`, full_name: locker.name };

        try {
          let result;
          if (params.action === "validate-access") {
            result = await validatePass({ db, token: body.token, lockerId: locker.id, actor });
          } else if (params.action === "heartbeat") {
            result = await heartbeat({ db, lockerId: locker.id, actor });
          } else if (params.action === "confirm-deposit") {
            result = await recordDeposit({
              lockerId: locker.id,
              db,
              token: body.token,
              depositedImage: body.image_url,
              phash: body.phash,
              weight: body.weight,
              doorClosed: body.door_closed,
              actor,
            });
          } else if (params.action === "report-error") {
            result = await reportError({
              db,
              lockerId: locker.id,
              compartmentId: body.compartment_id,
              message: body.message,
              actor,
            });
          } else {
            return Response.json({ error: "Unknown action" }, { status: 404 });
          }

          return Response.json({
            ok: true,
            mode: locker.mode,
            result: {
              compartment: result.compartment
                ? {
                    id: result.compartment.id,
                    number: result.compartment.compartment_number,
                    door_status: result.compartment.door_status,
                  }
                : undefined,
              door_seconds: result.door_seconds,
              verdict: result.verdict,
              similarity: result.similarity,
              reasons: result.reasons,
              last_heartbeat: result.last_heartbeat,
            },
          });
        } catch (error) {
          return Response.json(
            { ok: false, error: error.message ?? "Locker request failed" },
            { status: error.status ?? 500 },
          );
        }
      },
    },
  },
});
