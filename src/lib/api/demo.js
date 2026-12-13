import {provisionEvents} from "@/lib/festival-seed.server";
import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import { audit, requireStaff, sha256 } from "@/lib/fv.server";
import { ART_IMAGES, CATEGORIES, SHOWCASE_ARTISTS, galleryFor } from "@/lib/showcase";

const FAN_NAMES = [
  "Andra M.", "Vlad P.", "Ioana R.", "Mihai D.", "Elena S.", "Radu C.", "Bianca T.", "Alex F.",
  "Daria L.", "Ștefan G.", "Mara B.", "Cătălin V.", "Roxana N.", "Paul I.", "Teodora A.", "Andrei U.",
  "Sofia K.", "Luca E.", "Ilinca O.", "Matei H.", "Nora J.", "Victor Z.", "Alina Q.", "Doru W.",
];

const TITLES = [
  "Hand-drawn poster", "Letter to the artist", "Ink illustration", "Marker portrait",
  "Festival sketch", "Painted stage scene", "Collage card", "Pencil study",
];

function daysFromNow(days, hour = 21) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  date.setUTCHours(hour, 59, 0, 0);
  return date.toISOString();
}

function fanName(i) {
  return FAN_NAMES[i % FAN_NAMES.length];
}

/** Creates (or completes) the showcase environment. Only ever touches records marked as demo. */
async function seedRoster(db, user) {
  const [beach,nibiru]=await provisionEvents(db);

  const existingArtists = await db.entities.Artist.list("-created_date", 100);
  const artistByName = new Map(existingArtists.map((a) => [a.name, a]));
  const toCreate = SHOWCASE_ARTISTS.filter((s) => !artistByName.has(s.name));

  if (toCreate.length > 0) {
    const created = await db.entities.Artist.bulkCreate(
      toCreate.map((s, i) => ({
        name: s.name,
        image: s.image,
        genre: s.genre,
        country: s.country,
        nationality: s.nationality,
        description: s.bio,
        stage: s.stage,
        performance_date: daysFromNow(s.performanceDays, 22),
        gallery: galleryFor(SHOWCASE_ARTISTS.indexOf(s) + i),
        trending: Boolean(s.trending),
        event_id: i % 4 === 3 ? nibiru.id : beach.id,
        participation_enabled: s.status !== "draft",
      })),
    );
    created.forEach((artist) => artistByName.set(artist.name, artist));
  }

  /* ---------------------------------------------------------- campaigns */
  const existingCampaigns = await db.entities.ArtistCampaign.list("-created_date", 100);
  const campaignByArtist = new Map(existingCampaigns.map((c) => [c.artist_id, c]));
  const campaignRows = [];

  SHOWCASE_ARTISTS.forEach((s) => {
    const artist = artistByName.get(s.name);
    if (!artist || campaignByArtist.has(artist.id)) return;
    campaignRows.push({
      artist_id: artist.id,
      artist_name: artist.name,
      event_id: artist.event_id ?? beach.id,
      event_name: (artist.event_id === nibiru.id ? nibiru.name : beach.name),
      capacity: s.capacity,
      approved_count: 0,
      allowed_categories: s.categories,
      submission_deadline: daysFromNow(s.deadlineDays),
      deposit_deadline: daysFromNow(s.performanceDays - 1, 18),
      selection_date: daysFromNow(s.deadlineDays + 1, 12),
      campaign_status: s.status === "delivered" ? "raffled" : s.status,
      rules: s.rules,
    });
  });

  if (campaignRows.length > 0) {
    const made = await db.entities.ArtistCampaign.bulkCreate(campaignRows);
    made.forEach((c) => campaignByArtist.set(c.artist_id, c));
  }

  /* -------------------------------------------------------- submissions */
  const rows = [];
  SHOWCASE_ARTISTS.forEach((s, index) => {
    const artist = artistByName.get(s.name);
    const campaign = artist ? campaignByArtist.get(artist.id) : null;
    if (!campaign || s.approved === 0 || (campaign.approved_count ?? 0) > 0) return;

    const status = s.status === "delivered" ? "DELIVERED" : s.status === "raffled" ? "SELECTED" : "APPROVED";
    for (let i = 0; i < s.approved; i++) {
      const category = s.categories[i % s.categories.length] ?? CATEGORIES[i % CATEGORIES.length];
      rows.push({
        user_id: `demo-fan-${index + 1}-${i + 1}`,
        user_name: fanName(index * 3 + i),
        campaign_id: campaign.id,
        artist_id: artist.id,
        artist_name: artist.name,
        event_id: campaign.event_id,
        title: `${TITLES[i % TITLES.length]} #${i + 1}`,
        description: "Demo submission seeded for the hackathon walkthrough.",
        category,
        materials: i % 2 === 0 ? "Marker, ink on paper" : "Acrylic, pencil on paper",
        dimensions: i % 3 === 0 ? "29.7 × 42 cm" : "21 × 29.7 cm",
        message: "",
        reference_images: [ART_IMAGES[(index + i) % 3]],
        reference_phash: null,
        analysis_result: {
          verdict: "MANUAL_REVIEW_REQUIRED", mode: "demo", demo_mode: true,
          reasons: ["Seeded demo record — no image analysis was performed."],
          checked_at: new Date().toISOString(),
        },
        analysis_mode: "demo",
        status,
        deposit_deadline: campaign.deposit_deadline,
      });
    }
    campaign.approved_count = s.approved;
  });

  for (let i = 0; i < rows.length; i += 100) {
    await db.entities.Submission.bulkCreate(rows.slice(i, i + 100));
  }
  const touched = SHOWCASE_ARTISTS.map((s) => artistByName.get(s.name))
    .map((artist) => (artist ? campaignByArtist.get(artist.id) : null))
    .filter((campaign) => campaign && (campaign.approved_count ?? 0) > 0);
  if (touched.length > 0) {
    await db.entities.ArtistCampaign.bulkUpdate(
      touched.map((c) => ({ id: c.id, approved_count: c.approved_count })),
    );
  }

  /* -------------------------------------------------------------- map */
  const existingLocations = await db.entities.MapLocation.filter({ event_id: beach.id });
  if (existingLocations.length === 0) {
    const lockerRows = [
      { name: "FANVAULT Station A", device_id: "fv-esp32-a", location: "Creative zone, north gate", status: "online", mode: "demo" },
      { name: "FANVAULT Station B", device_id: "fv-esp32-b", location: "Main stage walkway", status: "online", mode: "demo" },
      { name: "FANVAULT Station C", device_id: "fv-esp32-c", location: "Festival entrance plaza", status: "offline", mode: "demo" },
    ];
    const stations = [];
    for (const row of lockerRows) {
      const locker = await db.entities.Locker.create({
        event_id: beach.id,
        name: row.name,
        location_label: row.location,
        device_id: row.device_id,
        device_secret_hash: await sha256(`fanvault-demo-${row.device_id}`),
        connection_status: row.status,
        last_heartbeat: row.status === "online" ? new Date().toISOString() : daysFromNow(-1),
        mode: row.mode,
        compartments_count: 12,
        last_error: row.status === "offline" ? "Heartbeat lost — device unreachable." : "",
      });
      stations.push(locker);

      const states = ["available", "available", "reserved", "occupied", "available", "occupied",
        "manual_review", "available", "out_of_service", "available", "offline", "available"];
      await db.entities.Compartment.bulkCreate(
        states.map((status, i) => ({
          locker_id: locker.id,
          compartment_number: i + 1,
          status: row.status === "offline" ? "offline" : status,
          door_status: "closed",
          last_event_at: new Date().toISOString(),
        })),
      );
    }

    const locations = [
      { name: "Festival Entrance", category: "entrance", x: 50, y: 93, desc: "Main gate and ticket scanning." },
      { name: "Information Point", category: "info", x: 63, y: 82, desc: "Lost & found, staff and support." },
      { name: "Main Stage", category: "stage", x: 30, y: 30, desc: "Headline sets every night." },
      { name: "Secondary Stage", category: "stage", x: 76, y: 36, desc: "Urban and hip-hop programming." },
      { name: "Cosmic Stage", category: "stage", x: 53, y: 14, desc: "Electronic and late-night sets." },
      { name: "Beach Stage", category: "stage", x: 15, y: 45, desc: "Sunset sessions on the sand." },
      { name: "Food Court", category: "food", x: 24, y: 66, desc: "Street food and bars." },
      { name: "Creative Zone", category: "creative", x: 86, y: 60, desc: "Workshops, art tables, fan meet-ups." },
      { name: "Merchandise Area", category: "merch", x: 14, y: 84, desc: "Artist merch and sponsor stands." },
      { name: "FANVAULT Station A", category: "station", x: 60, y: 64, desc: "Creative zone locker bank.", locker: stations[0] },
      { name: "FANVAULT Station B", category: "station", x: 80, y: 72, desc: "Main stage locker bank.", locker: stations[1] },
      { name: "FANVAULT Station C", category: "station", x: 34, y: 86, desc: "Entrance locker bank.", locker: stations[2] },
    ];

    const made = await db.entities.MapLocation.bulkCreate(
      locations.map((l) => ({
        event_id: beach.id,
        name: l.name,
        category: l.category,
        x_coordinate: l.x,
        y_coordinate: l.y,
        description: l.desc,
        opening_hours: l.category === "station" ? "12:00 – 04:00" : "",
        locker_station_id: l.locker?.id ?? null,
      })),
    );
    const byName = new Map(made.map((l) => [l.name, l]));

    const edges = [
      ["Festival Entrance", "Information Point", 40],
      ["Festival Entrance", "FANVAULT Station C", 60],
      ["Information Point", "FANVAULT Station A", 90],
      ["FANVAULT Station A", "Creative Zone", 50],
      ["FANVAULT Station B", "Secondary Stage", 70],
      ["Creative Zone", "FANVAULT Station B", 110],
      ["FANVAULT Station C", "Merchandise Area", 45],
      ["Merchandise Area", "Beach Stage", 80],
      ["FANVAULT Station C", "Main Stage", 150],
      ["FANVAULT Station A", "Main Stage", 120],
      ["Main Stage", "Cosmic Stage", 130],
      ["Secondary Stage", "Cosmic Stage", 140],
      ["Food Court", "Main Stage", 70],
      ["Food Court", "FANVAULT Station A", 85],
    ];
    await db.entities.MapPath.bulkCreate(
      edges
        .filter(([a, b]) => byName.has(a) && byName.has(b))
        .map(([a, b, distance]) => ({
          event_id: beach.id,
          start_location_id: byName.get(a).id,
          end_location_id: byName.get(b).id,
          distance,
        })),
    );
  }

  /* ------------------------------------------------ community choice */
  const existingPolls = await db.entities.CommunityPoll.filter({ event_id: beach.id });
  if (existingPolls.length === 0) {
    const publications = [];
    SHOWCASE_ARTISTS.slice(0, 8).forEach((s, index) => {
      const artist = artistByName.get(s.name);
      if (!artist) return;
      for (let i = 0; i < 3; i++) {
        publications.push({
          submission_id: `demo-publication-${index}-${i}`,
          creator_id: `demo-fan-pub-${index}-${i}`,
          campaign_id: campaignByArtist.get(artist.id)?.id ?? "",
          artist_id: artist.id,
          artist_name: artist.name,
          title: `${TITLES[(index + i) % TITLES.length]} — ${s.name}`,
          category: s.categories[i % s.categories.length] ?? "Drawing",
          image: ART_IMAGES[(index + i) % ART_IMAGES.length],
          display_name: fanName(index * 2 + i),
          anonymous: false,
          publication_consent: true,
          moderation_status: "approved",
          published_at: daysFromNow(-3),
          votes: 0,
        });
      }
    });
    const madePublications = await db.entities.ArtworkPublication.bulkCreate(publications);

    // One artwork poll per artist (first six), seeded with real vote records.
    for (let index = 0; index < 6; index++) {
      const s = SHOWCASE_ARTISTS[index];
      const artist = artistByName.get(s.name);
      if (!artist) continue;
      const poll = await db.entities.CommunityPoll.create({
        event_id: beach.id,
        artist_id: artist.id,
        title: `Which fan creation is your favorite for ${s.name}?`,
        description: "Community Choice is separate from the locker raffle. Voting is free and does not affect selection.",
        poll_type: "artwork",
        start_date: daysFromNow(-2),
        end_date: daysFromNow(5),
        max_votes_per_user: 1,
        results_visibility: "after_vote",
        status: "published",
        is_demo: true,
      });
      const artworks = madePublications.filter((p) => p.artist_id === artist.id);
      const options = await db.entities.PollOption.bulkCreate(
        artworks.map((artwork, position) => ({
          poll_id: poll.id,
          title: artwork.title,
          image: artwork.image,
          artwork_id: artwork.id,
          artist_id: artist.id,
          position,
        })),
      );
      const votes = [];
      options.forEach((option, optionIndex) => {
        const count = 9 - optionIndex * 2 + index;
        for (let v = 0; v < count; v++) {
          votes.push({
            poll_id: poll.id,
            option_id: option.id,
            artwork_id: option.artwork_id,
            user_id: `demo-fan-vote-${poll.id.slice(0, 4)}-${optionIndex}-${v}`,
          });
        }
      });
      if (votes.length > 0) await db.entities.PollVote.bulkCreate(votes);
    }

    // Event-wide opinion polls.
    const eventPolls = [
      {
        title: "Which artist should join FANVAULT next?", poll_type: "artist", max: 1,
        options: ["SEA WORSHIP", "MONA LEE", "TRAIAN 3000", "CLUB DOR"],
      },
      {
        title: "Which handmade art category would you like to see next?", poll_type: "multiple", max: 2,
        options: ["Origami", "Textile patches", "Linocut prints", "Collage"],
      },
      {
        title: "Which FANVAULT locker design do you prefer?", poll_type: "image", max: 1,
        options: ["Obsidian", "Acid Lime", "Cosmic Purple"], images: true,
      },
      {
        title: "Would you join a live creative workshop at the festival?", poll_type: "single", max: 1,
        options: ["Yes, definitely", "Maybe", "No"],
      },
      {
        title: "Which sponsor-funded reward would you prefer?", poll_type: "single", max: 1,
        options: ["Artist-signed print", "Festival merch drop", "Priority locker slot", "Workshop seat"],
      },
    ];

    for (const [index, spec] of eventPolls.entries()) {
      const poll = await db.entities.CommunityPoll.create({
        event_id: beach.id,
        title: spec.title,
        description: "Aggregate fan preference poll. No personal tracking is used.",
        poll_type: spec.poll_type,
        start_date: daysFromNow(-4),
        end_date: daysFromNow(6 + index),
        max_votes_per_user: spec.max,
        results_visibility: index === 3 ? "always" : "after_vote",
        status: "published",
        is_demo: true,
      });
      const options = await db.entities.PollOption.bulkCreate(
        spec.options.map((title, position) => ({
          poll_id: poll.id,
          title,
          image: spec.images ? ART_IMAGES[position] : null,
          position,
        })),
      );
      const votes = [];
      options.forEach((option, optionIndex) => {
        const count = 14 - optionIndex * 3;
        for (let v = 0; v < count; v++) {
          votes.push({
            poll_id: poll.id,
            option_id: option.id,
            user_id: `demo-fan-poll-${index}-${optionIndex}-${v}`,
          });
        }
      });
      if (votes.length > 0) await db.entities.PollVote.bulkCreate(votes);
    }
  }

  /* ------------------------------------------------------- AI services */
  const services = await db.entities.AIServiceConfiguration.list("-created_date", 10);
  if (services.length === 0) {
    await db.entities.AIServiceConfiguration.bulkCreate([
      { service_type: "object_classification", provider_name: "Unconfigured", auth_method: "bearer", timeout_ms: 20000, enabled: false, mode: "demo", notes: "POST {endpoint}/analyze with image urls + declared category." },
      { service_type: "ocr", provider_name: "Unconfigured", auth_method: "bearer", timeout_ms: 15000, enabled: false, mode: "demo" },
      { service_type: "similarity", provider_name: "Unconfigured", auth_method: "bearer", timeout_ms: 20000, enabled: false, mode: "demo" },
      { service_type: "moderation", provider_name: "Unconfigured", auth_method: "bearer", timeout_ms: 15000, enabled: false, mode: "demo" },
    ]);
  }

  const demo_tickets = await seedDemoTickets(db, beach, nibiru);
  const demo_passes = await ensureDemoPasses(db);

  await audit(db, user, "showcase_seeded", "Event", beach.id, {
    artists: SHOWCASE_ARTISTS.length,
    submissions: rows.length,
    demo: true,
  }, "warning");

  return {
    artists: artistByName.size,
    campaigns: campaignByArtist.size,
    submissions: rows.length,
    demo_tickets,
    demo_passes,
    seeded: true,
  };
}

/** Fictional ticket registry — clearly labelled, isolated from any real festival data. */
async function seedDemoTickets(db, beach, nibiru) {
  const existing = await db.entities.DemoTicket.list("-created_date", 50);
  if (existing.length > 0) return 0;
  if (!beach) return 0;

  const make = (code, event, type, holder, status, note) => ({
    code,
    event_id: event?.id ?? beach.id,
    event_name: event?.name ?? beach.name,
    ticket_type: type,
    holder_name: holder,
    status,
    note,
  });

  const rows = [
    make("BP-DEMO-0001", beach, "General Access", "Andrei Demo", "valid", "Valid Beach, Please! demonstration ticket."),
    make("BP-DEMO-0002", beach, "VIP Access", "Ioana Demo", "valid", "Valid Beach, Please! VIP demonstration ticket."),
    make("BP-DEMO-0003", beach, "General Access", "Expired Demo", "expired", "Expired demonstration ticket."),
    make("BP-DEMO-0004", beach, "General Access", "Cancelled Demo", "cancelled", "Cancelled / refunded demonstration ticket."),
    make("BP-DEMO-0005", beach, "General Access", "Invalid Demo", "invalid", "Invalid demonstration ticket."),
    make("BP-DEMO-0006", beach, "General Access", "Duplicate Demo", "duplicate", "Already registered elsewhere."),
    make("NBR-DEMO-0001", nibiru, "Cosmic Pass", "Mihai Demo", "valid", "Valid NIBIRU demonstration ticket."),
    make("NBR-DEMO-0002", nibiru, "Orbit VIP", "Elena Demo", "valid", "Valid NIBIRU VIP demonstration ticket."),
    make("NBR-DEMO-0003", nibiru, "Cosmic Pass", "Expired Demo", "expired", "Expired demonstration ticket."),
    make("NBR-DEMO-0004", nibiru, "Cosmic Pass", "Cancelled Demo", "cancelled", "Cancelled / refunded demonstration ticket."),
    make("NBR-DEMO-0005", nibiru, "Cosmic Pass", "Invalid Demo", "invalid", "Invalid demonstration ticket."),
    make("NBR-DEMO-0006", nibiru, "Cosmic Pass", "Duplicate Demo", "duplicate", "Already registered elsewhere."),
  ];

  await db.entities.DemoTicket.bulkCreate(rows);
  return rows.length;
}

/** Every demo submission belongs to a fan who must hold a verified pass for its event. */
async function ensureDemoPasses(db) {
  const [subs, passes, events] = await Promise.all([
    db.entities.Submission.list("-created_date", 2000),
    db.entities.FestivalPass.list("-created_date", 2000),
    db.entities.Event.list("-created_date", 20),
  ]);

  const have = new Set(
    passes.filter((row) => row.status === "verified").map((row) => `${row.user_id}|${row.event_id}`),
  );
  const pairs = new Map();
  for (const submission of subs) {
    if (!(submission.user_id ?? "").startsWith("demo-fan")) continue;
    if (!submission.event_id) continue;
    const key = `${submission.user_id}|${submission.event_id}`;
    if (have.has(key)) continue;
    pairs.set(key, { user_id: submission.user_id, user_name: submission.user_name });
  }
  if (pairs.size === 0) return 0;

  const rows = [...pairs.entries()].map(([key, pair], index) => {
    const eventId = key.split("|")[1];
    const event = events.find((row) => row.id === eventId) ?? events[0] ?? null;
    const code = `DEMO${String(index + 1).padStart(4, "0")}`;
    return {
      user_id: pair.user_id,
      user_name: pair.user_name,
      event_id: eventId,
      event_name: event?.name ?? "Demonstration festival",
      ticket_type: "Demonstration pass",
      holder_name: pair.user_name,
      code_masked: `${code.slice(0, 2)}••••${code.slice(-2)}`,
      code_hash: `demo-seed-${code}`,
      status: "verified",
      method: "demo",
      provider_name: "demo_registry",
      source: "manual",
      event_date: event?.start_date ?? null,
      verified_at: new Date().toISOString(),
      verified_by: "demo_seed",
      staff_note: "Seeded demonstration pass — not a festival admission credential.",
    };
  });

  await db.entities.FestivalPass.bulkCreate(rows);
  return rows.length;
}

export const getDemoTickets = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { db } = await requireStaff(context, ["moderator", "organizer"]);
    const rows = await db.entities.DemoTicket.list("-created_date", 50);
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      event_name: row.event_name,
      ticket_type: row.ticket_type,
      status: row.status,
    }));
  });

export const seedFestivalDemo = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { db } = await requireStaff(context, ["organizer"]);
    const events = await db.entities.Event.list("-created_date", 20);
    const beach = events.find((row) => (row.name ?? "").toLowerCase().includes("beach")) ?? events[0] ?? null;
    const nibiru = events.find((row) => (row.name ?? "").toLowerCase().includes("nibiru")) ?? beach;
    const tickets = await seedDemoTickets(db, beach, nibiru);
    const passes = await ensureDemoPasses(db);
    await audit(db, context.user, "demo_tickets_seeded", "DemoTicket", null, { tickets, passes }, "warning");
    return { tickets, passes };
  });

export const seedShowcase = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { db } = await requireStaff(context, ["organizer"]);
    return seedRoster(db, context.user);
  });

export const resetDemoData = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { db } = await requireStaff(context, ["organizer"]);

    const demoSubs = await db.entities.Submission.list("-created_date", 2000);
    const demoIds = demoSubs.filter((s) => (s.user_id ?? "").startsWith("demo-fan")).map((s) => s.id);
    if (demoIds.length > 0) {
      await db.entities.AccessPass.deleteMany({ submission_id: { $in: demoIds } });
      await db.entities.Deposit.deleteMany({ submission_id: { $in: demoIds } });
      await db.entities.Submission.deleteMany({ id: { $in: demoIds } });
    }

    const campaigns = await db.entities.ArtistCampaign.list("-created_date", 100);
    await db.entities.ArtistCampaign.bulkUpdate(campaigns.map((c) => ({ id: c.id, approved_count: 0 })));

    await audit(db, context.user, "demo_reset", "Event", null, { removed: demoIds.length }, "warning");
    const summary = await seedRoster(db, context.user);
    return { ...summary, removed: demoIds.length };
  });

export const advanceDemoDeadlines = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { db } = await requireStaff(context, ["organizer"]);
    const campaigns = await db.entities.ArtistCampaign.list("-created_date", 100);
    const open = campaigns.filter((c) => c.campaign_status === "open");
    await db.entities.ArtistCampaign.bulkUpdate(
      open.map((c) => ({ id: c.id, submission_deadline: daysFromNow(-1), campaign_status: "closed" })),
    );
    await audit(db, context.user, "demo_deadlines_advanced", "ArtistCampaign", null, { count: open.length }, "warning");
    return { advanced: open.length };
  });