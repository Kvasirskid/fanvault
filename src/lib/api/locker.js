import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, fail, requireStaff } from "@/lib/fv.server";
import { heartbeat, recordDeposit, reportError, validatePass } from "@/lib/api/locker-core.server";

export const getLockerBoard = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { db } = await requireStaff(context, ["moderator", "organizer"]);
    const [lockers, compartments, passes, submissions] = await Promise.all([
      db.entities.Locker.list("-created_date", 10),
      db.entities.Compartment.list("compartment_number", 100),
      db.entities.AccessPass.list("-created_date", 300),
      db.entities.Submission.filter({
        status: { $in: ["SELECTED", "ACCESS_AUTHORIZED", "DEPOSITED", "FINAL_SECURITY_REVIEW"] },
      }),
    ]);

    const submissionById = new Map(submissions.map((s) => [s.id, s]));
    const readyPasses = passes
      .filter((p) => {
        const submission = submissionById.get(p.submission_id);
        return (
          p.authorized &&
          !p.used_at &&
          !p.revoked &&
          Date.parse(p.expires_at) > Date.now() &&
          submission?.status === "ACCESS_AUTHORIZED"
        );
      })
      .map((p) => ({ pass: p, submission: submissionById.get(p.submission_id) }));

    return {
      lockers: lockers.map((locker) => ({
        ...locker,
        compartments: compartments
          .filter((c) => c.locker_id === locker.id)
          .sort((a, b) => a.compartment_number - b.compartment_number),
      })),
      ready: readyPasses,
    };
  });

export const scanPass = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ token: z.string().min(4).max(120), locker_id: z.string().max(64).optional() }))
  .handler(async ({ data, context }) => {
    const { db } = await requireStaff(context, ["moderator", "organizer"]);
    return validatePass({ db, token: data.token, lockerId: data.locker_id, actor: context.user });
  });

export const submitDeposit = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      token: z.string().min(4).max(120),
      deposited_image: z.string().max(1200).optional(),
      phash: z.string().max(32).optional(),
      weight: z.number().min(0).max(5000).optional(),
      door_closed: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db } = await requireStaff(context, ["moderator", "organizer"]);
    return recordDeposit({
      db,
      token: data.token,
      depositedImage: data.deposited_image,
      phash: data.phash,
      weight: data.weight,
      doorClosed: data.door_closed,
      actor: context.user,
    });
  });

export const sendHeartbeat = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ locker_id: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const { db } = await requireStaff(context, ["moderator", "organizer"]);
    return heartbeat({ db, lockerId: data.locker_id, actor: context.user });
  });

export const reportLockerError = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      locker_id: z.string().min(1).max(64),
      compartment_id: z.string().max(64).optional(),
      message: z.string().max(400).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db } = await requireStaff(context, ["moderator", "organizer"]);
    return reportError({
      db,
      lockerId: data.locker_id,
      compartmentId: data.compartment_id,
      message: data.message,
      actor: context.user,
    });
  });

export const releaseCompartment = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ compartment_id: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const { db } = await requireStaff(context, ["organizer"]);
    const compartment = await db.entities.Compartment.get(data.compartment_id).catch(() => null);
    if (!compartment) throw fail("Compartment not found", 404);
    if (compartment.status === "manual_review") {
      throw fail("A flagged compartment cannot be released. Escalate to the security lead.", 409);
    }
    const updated = await db.entities.Compartment.update(compartment.id, {
      status: "available",
      reserved_submission_id: null,
      door_status: "closed",
      last_event_at: new Date().toISOString(),
    });
    await audit(
      db,
      context.user,
      "compartment_released",
      "Compartment",
      compartment.id,
      {
        number: compartment.compartment_number,
      },
      "warning",
    );
    return updated;
  });
