import { EVENTS, eventRows, demoMap } from "@/lib/events.ts";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";

function availabilityOf(locker, compartments) {
  if (!locker || locker.connection_status === "offline") return "offline";
  const available = compartments.filter((c) => c.status === "available").length;
  if (available === 0) return "unavailable";
  if (available <= 3) return "limited";
  return "available";
}

export const getVaultMap = createServerFn({ method: "GET" }).handler(async ({ context }) => {
  const db = context.getPublicDb();
  const events = await db.entities.Event.list("-created_date", 10);
  const choices = eventRows(events);

  const [locations, paths, lockers, compartments] = await Promise.all([
    db.entities.MapLocation.list("-created_date", 100),
    db.entities.MapPath.list("-created_date", 200),
    db.entities.Locker.list("-created_date", 20),
    db.entities.Compartment.list("-created_date", 200),
  ]);

  for (const e of EVENTS) {
    const id = choices.find((row) => row.stable_id === e.id).id;
    const map = demoMap(e);
    for (const [rows, seed] of [
      [locations, map.locations],
      [paths, map.paths],
      [lockers, map.lockers],
      [compartments, map.cells],
    ]) {
      for (const row of seed) if (!rows.some((item) => item.id === row.id)) rows.push({ ...row, event_id: id });
    }
  }
  const lockerById = new Map((lockers.items ?? lockers).map((l) => [l.id, l]));
  const stationRows = (locations.items ?? locations)
    .filter((l) => l.category === "station")
    .map((location) => {
      const locker = location.locker_station_id ? (lockerById.get(location.locker_station_id) ?? null) : null;
      const cells = (compartments.items ?? compartments).filter((c) => c.locker_id === locker?.id);
      return {
        location,
        locker: publicLocker(locker),
        availability: availabilityOf(locker, cells),
        available: cells.filter((c) => c.status === "available").length,
        occupied: cells.filter((c) => ["occupied", "reserved", "manual_review"].includes(c.status)).length,
        total: cells.length,
        hardware: locker?.connection_status ?? "offline",
      };
    });

  return {
    events: choices,
    locations: locations.items ?? locations,
    paths: paths.items ?? paths,
    stations: stationRows,
  };
});

function publicLocker(row) {
  if (!row) return null;
  const { id, name, location_label, mode, connection_status, compartments_count } = row;
  return { id, name, location_label, mode, connection_status, compartments_count };
}

export const getStationCompartments = createServerFn({ method: "GET" })
  .validator(z.object({ locker_id: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const db = context.getPublicDb();
    const locker = await db.entities.Locker.get(data.locker_id).catch(() => null);
    const demo = EVENTS.map(demoMap).find((m) => m.lockers.some((l) => l.id === data.locker_id));
    if (!locker && !demo) return { locker: null, compartments: [] };
    const cells = locker
      ? await db.entities.Compartment.filter({ locker_id: locker.id })
      : demo.cells.filter((c) => c.locker_id === data.locker_id);
    return {
      locker: publicLocker(locker),
      compartments: cells
        .map((cell) => ({
          id: cell.id,
          number: cell.compartment_number,
          status: cell.status,
          door_status: cell.door_status,
        }))
        .sort((a, b) => a.number - b.number),
    };
  });

export const getMyStation = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ event_id: z.string().min(1).max(64) }))
  .handler(async ({ context, data }) => {
    const db = context.getUserDb();
    const submissions = await db.entities.Submission.filter(
      { user_id: context.user.id, event_id: data.event_id },
      "-created_date",
      500,
    );
    const rows = submissions.items ?? submissions;
    const passes = await db.entities.AccessPass.filter({ user_id: context.user.id });
    const active = passes.filter((pass) => !pass.revoked && pass.authorized);

    for (const pass of active) {
      if (
        !pass.compartment_id ||
        !rows.some(
          (s) =>
            s.id === pass.submission_id &&
            ["ACCESS_AUTHORIZED", "DEPOSITED", "FINAL_SECURITY_REVIEW"].includes(s.status),
        )
      )
        continue;
      const compartment = await db.entities.Compartment.get(pass.compartment_id).catch(() => null);
      if (!compartment) continue;
      const locker = await db.entities.Locker.get(compartment.locker_id).catch(() => null);
      if (!locker) continue;
      const locations = await db.entities.MapLocation.filter({ locker_station_id: locker.id });
      const pin = EVENTS.flatMap((e) => demoMap(e).locations).find(
        (l) => l.locker_station_id === locker.device_id,
      );
      const submission = rows.find((row) => row.id === pass.submission_id) ?? null;
      return {
        pass_id: pass.id,
        compartment: { id: compartment.id, number: compartment.compartment_number, status: compartment.status },
        locker: { id: locker.id, name: locker.name, location_label: locker.location_label },
        location: locations[0] ?? pin ?? null,
        submission: submission
          ? { id: submission.id, title: submission.title, artist_name: submission.artist_name }
          : null,
      };
    }
    return null;
  });

export const getMyCompartment = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getUserDb();
    const passes = await db.entities.AccessPass.filter({ user_id: context.user.id });
    const pass = passes.filter((p) => !p.revoked)[0];
    if (!pass?.compartment_id) return null;
    const compartment = await db.entities.Compartment.get(pass.compartment_id).catch(() => null);
    if (!compartment) return null;
    return {
      compartment_id: compartment.id,
      locker_id: compartment.locker_id,
      number: compartment.compartment_number,
    };
  });
