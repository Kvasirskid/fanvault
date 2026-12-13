import { createFileRoute } from "@tanstack/react-router";
import { verifyCaller } from "@/lib/auth-middleware";

async function verify({ request }) {
  const { secrets } = await import("base44:runtime");
  const { device } = await import("@/lib/hardware.server");
  const key = secrets.get("HARDWARE_BRIDGE_TOKEN");
  const stamp = request.headers.get("x-time");
  if (
    !key ||
    key.length < 32 ||
    !stamp ||
    !Number.isFinite(+stamp) ||
    Math.abs(Date.now() - Number(stamp)) > 30000 ||
    request.headers.get("x-device") !== device() ||
    !(Number(request.headers.get("content-length") || Infinity) <= 750000)
  )
    return null;
  const signature = request.headers.get("x-signature") || "";
  if (!/^[a-f0-9]{64}$/.test(signature)) return null;
  const enc = new TextEncoder();
  const hmac = await crypto.subtle.importKey(
    "raw",
    enc.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const bytes = Uint8Array.from(signature.match(/../g), (s) => parseInt(s, 16));
  return (await crypto.subtle.verify(
    "HMAC",
    hmac,
    bytes,
    enc.encode(device() + "." + stamp + "." + (await request.text())),
  ))
    ? { device: device() }
    : null;
}

export const Route = createFileRoute("/api/public-routes/camera")({
  server: {
    middleware: [verifyCaller(verify)],
    handlers: {
      POST: async ({ request, context }) => {
        const { exchange } = await import("@/lib/hardware.server");
        const db = context.localBase44
          ? context.getPublicDb()
          : context.getBase44().asServiceRole;
        try {
          return Response.json(
            await exchange(db, context, await request.json()),
            { headers: { "Cache-Control": "no-store" } },
          );
        } catch {
          return Response.json(
            { error: "Report rejected. Check session and eligibility." },
            { status: 409 },
          );
        }
      },
    },
  },
});
