import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { requireStaff } from "@/lib/fv.server";
import { control, ownerQR } from "@/lib/hardware.server";

export const verificationResult = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(64) }))
  .handler(async ({ context, data }) => {
    const db = context.getUserDb();
    const [q] = await db.entities.ArtworkQR.filter(
      { submission_id: data.id, state: "used" },
      "-created_date",
      1,
    );
    if (!q) throw new Error("Comparison unavailable");
    if (q.user_id !== context.user.id) await requireStaff(context);
    return {
      id: q.submission_id,
      session: q.session,
      device: q.device,
      original: q.original,
      capture: q.capture,
      result: q.result,
      metrics: q.metrics,
      time: q.compared_at,
      visualization: q.visualization,
      demo: q.demo,
    };
  });

export const giftCode = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().min(1).max(64),
      authorize: z.boolean().optional(),
    }),
  )
  .handler(({ context, data }) => ownerQR(context, data.id, data.authorize));

export const hardware = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      action: z.enum(["read", "test", "photo", "scan", "capture", "stop"]),
      id: z.string().max(64).default(""),
    }),
  )
  .handler(async ({ context, data }) => {
    const { db } = await requireStaff(context);
    return control(db, context, data);
  });
