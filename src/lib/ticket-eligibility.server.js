/** Server-only festival pass eligibility helpers. */

export async function verifiedPassFor(db, userId, eventId) {
  if (!userId || !eventId) return null;
  const rows = await db.entities.FestivalPass.filter({ user_id: userId, event_id: eventId });
  return rows.find((row) => row.status === "verified") ?? null;
}

export async function eligibleUserIds(db, eventId) {
  const rows = await db.entities.FestivalPass.filter({ event_id: eventId });
  return new Set(rows.filter((row) => row.status === "verified").map((row) => row.user_id));
}