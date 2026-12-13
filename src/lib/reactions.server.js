// Only this aggregate is copied onto the publicly visible publication.
export async function refreshLikes(db, artwork_id) {
  const users = new Set();
  for (let offset = 0; ; offset += 500) {
    const rows = await db.entities.ArtworkReaction.filter(
      { artwork_id, kind: "like" },
      "-created_date",
      500,
      offset,
    );
    for (const row of rows) users.add(row.user_id);
    if (rows.length < 500) break;
  }
  await db.entities.ArtworkPublication.update(artwork_id, { like_count: users.size });
}
