import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { reply } from "@/lib/vaultbot.server";

export const askVaultbot = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      question: z.string().trim().min(1).max(600),
      lang: z.enum(["ro", "en"]),
      event: z.string().min(1).max(64),
      history: z.array(z.string().max(600)).max(4).default([]),
    }),
  )
  .handler(({ context, data }) => reply(context, data));

export const createSupportRequest = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      message: z.string().min(3).max(600),
      submission_id: z.string().max(64).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const me = context.user;
    const db = context.getUserDb();
    if (data.submission_id && (await db.entities.Submission.get(data.submission_id))?.user_id !== me.id)
      throw new Error("Submission not found");
    const created = await db.entities.SupportRequest.create({
      user_id: me.id,
      user_name: me.full_name || me.email,
      submission_id: data.submission_id ?? null,
      message: data.message,
      source: "vaultbot",
      status: "open",
    });
    return { id: created.id };
  });
