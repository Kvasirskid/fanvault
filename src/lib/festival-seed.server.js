import { EVENTS, eventKey, demoCampaigns, demoMap } from "./events.ts";
import { SAMPLE_ARTISTS } from "./sample.js";

// Only called from the organizer's explicit demo setup. Never update a live row.
export async function provisionEvents(db) {
  const events = await db.entities.Event.list("-created_date", 500);
  const results = [];
  for (const e of EVENTS) {
    const row = events.find((r) => eventKey(r) === e.id);
    results.push(
      row ??
        (await db.entities.Event.create({
          name: e.name,
          short_name: e.short_name,
          start_date: e.start_date,
          end_date: e.end_date,
          location_label: e.location_label,
          brand_accent: e.primary,
          tag: "CONCEPT EVENT",
          active: true,
        })),
    );
  }
  return results;
}

export async function provisionDemo(db) {
  const events = await provisionEvents(db);
  const [roster, campaigns, lockers] = await Promise.all([
    db.entities.Artist.list("-created_date", 500),
    db.entities.ArtistCampaign.list("-created_date", 500),
    db.entities.Locker.list("-created_date", 500),
  ]);
  const artists = [];
  for (const artist of SAMPLE_ARTISTS) {
    const { id, ...fields } = artist;
    artists.push(
      roster.find((a) => a.id === id || a.name === artist.name) ?? (await db.entities.Artist.create(fields)),
    );
  }
  const created = [];
  for (const [index, e] of EVENTS.entries()) {
    const event = events[index];
    if (event.active === false) continue;
    for (const campaign of demoCampaigns(e, artists, event.id)) {
      if (campaigns.some((c) => c.artist_id === campaign.artist_id && c.event_id === event.id)) continue;
      const { id, demo, ...fields } = campaign;
      created.push(
        await db.entities.ArtistCampaign.create({
          ...fields,
          campaign_status: fields.campaign_status === "upcoming" ? "draft" : fields.campaign_status,
          rules: "Demo campaign · " + id + " · Fictional lineup. Staff inspection required.",
        }),
      );
    }
    const map = demoMap(e);
    for (const { id, ...fields } of map.lockers) {
      const match = lockers.find((l) => l.device_id === id);
      if (match && (match.mode !== "demo" || match.event_id !== event.id)) continue;
      const locker = match ?? (await db.entities.Locker.create({ ...fields, event_id: event.id }));
      const cells = await db.entities.Compartment.filter({ locker_id: locker.id });
      const missing = map.cells.filter(
        (c) => c.locker_id === id && !cells.some((r) => r.compartment_number === c.compartment_number),
      );
      if (missing.length)
        await db.entities.Compartment.bulkCreate(missing.map(({ id, ...c }) => ({ ...c, locker_id: locker.id })));
    }
  }
  return { events, artists, created };
}
