// Development only. Entity data stays in the local Worker, never exposed as a raw HTTP API.
// Authentication, uploads and signed image URLs still use the local Base44 CLI.
import { env } from "cloudflare:workers";
import { EVENTS, demoCampaigns, demoMap } from "./events.ts";
import { SAMPLE_ARTISTS } from "./sample.js";

const maps = EVENTS.map(demoMap);
// A single open sketchbook poll shared by both local festival views.
const drawings = [
  { id: "pearl-noir", title: "Pearl Noir", category: "Drawing" },
  { id: "blue-ink", title: "Blue Ink", category: "Illustration" },
].map((art) => ({
  ...art, image: "/fan-art/" + art.id + ".jpg",
  moderation_status: "approved", publication_consent: true,
  display_name: "FanVault Sketchbook", demo: true,
}));
const initial = {
  Event: EVENTS.map((e) => ({ ...e, active: true, tag: "DEMO" })),
  Artist: SAMPLE_ARTISTS.map((a) => ({ ...a, demo: true })),
  ArtistCampaign: EVENTS.flatMap((e) => demoCampaigns(e)),
  Locker: maps.flatMap((m) => m.lockers),
  MapLocation: maps.flatMap((m) => m.locations),
  MapPath: maps.flatMap((m) => m.paths),
  Compartment: maps.flatMap((m) => m.cells),
  CommunityPoll: EVENTS.map((e) => ({
    id: e.id + "-choice",
    event_id: e.id,
    title: e.name + " · Demo fan favourite",
    poll_type: "artist",
    status: "published",
    max_votes_per_user: 1,
  })),
  PollOption: EVENTS.flatMap((e) =>
    SAMPLE_ARTISTS.slice(0, 3).map((a, i) => ({
      id: e.id + a.id,
      poll_id: e.id + "-choice",
      title: a.name,
      label: a.name,
      artist_id: a.id,
      image: a.image,
      position: i,
    })),
  ),
};

initial.ArtworkPublication = drawings;
initial.CommunityPoll.unshift({
  id: "sketchbook-choice", title: "Which portrait gets your vote?",
  poll_type: "artwork", status: "published", max_votes_per_user: 1,
  results_visibility: "after_vote", is_demo: true,
});
initial.PollOption.push(...drawings.map(({id,title,image}, position) => ({
  id: "pick-" + id, artwork_id: id, title, image, position, poll_id: "sketchbook-choice",
})));

// Stable fictional examples participate only in the local demonstration raffle.
initial.Submission = initial.ArtistCampaign.filter(
  (c) => c.campaign_status === "open" && c.approved_count > 0,
).flatMap((c) =>
  Array.from({ length: c.approved_count }, (_, i) => ({
    id: c.id + "-gift-" + i,
    user_id: c.id + "-fan-" + i,
    user_name: "Demo fan " + (i + 1),
    demo: true,
    title: "Demo illustration " + (i + 1),
    campaign_id: c.id,
    artist_id: c.artist_id,
    artist_name: c.artist_name,
    event_id: c.event_id,
    category: "Illustration",
    reference_images: [SAMPLE_ARTISTS.find((a) => a.id === c.artist_id).image],
    status: "APPROVED",
    created_date: "2026-01-01T00:00:00Z",
  })),
);
initial.FestivalPass = initial.Submission.map((s) => ({
  id: s.id + "-ticket",
  user_id: s.user_id,
  event_id: s.event_id,
  method: "demo",
  status: "verified",
  event_name: EVENTS.find((e) => e.id === s.event_id).name,
}));
function matches(row, query) {
  return Object.entries(query).every(([key, v]) =>
    v && typeof v === "object" ? Array.isArray(v.$in) && v.$in.includes(row[key]) : row[key] === v,
  );
}

export function localStore(client) {
  const sql = env.FANVAULT_LOCAL;
  let init;
  // Import existing public CLI rows as a read-through base. Changes stay in this local Worker.
  const cliRows = new Map();
  const publicKinds = new Set([
    "Event",
    "Artist",
    "ArtistCampaign",
    "Sponsor",
    "CommunityPoll",
    "PollOption",
    "MapLocation",
    "MapPath",
    "ArtworkPublication",
  ]);
  async function originals(kind) {
    if (!client.entities || !publicKinds.has(kind)) return [];
    if (!cliRows.has(kind)) cliRows.set(kind, client.entities[kind].list("-created_date", 500));
    return cliRows.get(kind);
  }
  function collection(kind) {
    async function ready() {
      init ??= sql
        .prepare("CREATE TABLE IF NOT EXISTS fv (kind TEXT,id TEXT,doc TEXT,PRIMARY KEY(kind,id))")
        .run();
      await init;
    }
    async function rows() {
      await ready();
      const records = new Map((initial[kind] ?? []).map((r) => [r.id, r]));
      for (const row of await originals(kind)) records.set(row.id, row);
      const { results } = await sql.prepare("SELECT id,doc FROM fv WHERE kind=?").bind(kind).all();
      for (const { id, doc } of results) {
        if (doc) records.set(id, JSON.parse(doc));
        else records.delete(id);
      }
      return [...records.values()];
    }
    const filter = async (q = {}, sort = "-created_date", limit = 10000, skip = 0) => {
      const field = sort.replace(/^-/, "");
      const direction = sort.startsWith("-") ? -1 : 1;
      return (await rows())
        .filter((r) => matches(r, q))
        .sort(
          (a, b) =>
            direction * String(a[field] ?? "").localeCompare(String(b[field] ?? ""), "en", { numeric: true }),
        )
        .slice(skip, skip + limit);
    };
    const get = async (id) => (await rows()).find((r) => r.id === id) ?? null;
    async function put(id, record) {
      await ready();
      await sql
        .prepare("INSERT OR REPLACE INTO fv(kind,id,doc) VALUES(?,?,?)")
        .bind(kind, id, record ? JSON.stringify(record) : null)
        .run();
      return record;
    }
    const create = async (fields) => {
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      return put(id, { ...fields, id, created_date: now, updated_date: now });
    };
    const update = async (id, fields) => {
      const row = await get(id);
      if (!row) throw new Error("Record not found");
      return put(id, { ...row, ...fields, id, updated_date: new Date().toISOString() });
    };
    return {
      async compareAndSet(query, patch) {
        await ready();
        const conditions = Object.keys(query).map(() => "json_extract(doc, ?) IS ?");
        const args = Object.entries(query).flatMap(([key,value]) => ["$." + key, typeof value==="boolean" ? Number(value) : value]);
        const result = await sql.prepare(
          "UPDATE fv SET doc=json_patch(doc,?) WHERE kind=? AND " + conditions.join(" AND ")
        ).bind(JSON.stringify(patch), kind, ...args).run();
        return result.meta.changes === 1;
      },
      get,
      filter,
      list: (...args) => filter({}, ...args),
      create,
      update,
      delete: (id) => put(id, null),
      bulkCreate: (items) => Promise.all(items.map(create)),
      bulkUpdate: (items) => Promise.all(items.map(({ id, ...patch }) => update(id, patch))),
      updateMany: async (q, patch) => Promise.all((await filter(q)).map((r) => update(r.id, patch.$set ?? patch))),
      deleteMany: async (q) => Promise.all((await filter(q)).map((r) => put(r.id, null))),
    };
  }
  return { integrations: client.integrations, entities: new Proxy({}, { get: (_, kind) => collection(kind) }) };
}
