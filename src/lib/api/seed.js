import { provisionDemo } from "@/lib/festival-seed.server";
import { CATEGORIES } from "@/lib/sample";
import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import { audit, requireStaff } from "@/lib/fv.server";

const IMAGES = {
  poster:
    "https://media.base44.com/images/public/6b1d349933d1def5cc61ef23/4a269fe9af74e9ad4cbafa23d9a6df91_generated_image.png",
  letter:
    "https://media.base44.com/images/public/6b1d349933d1def5cc61ef23/6e91f363462c4f3ade2a26afdf8dc077_generated_image.png",
  artwork:
    "https://media.base44.com/images/public/6b1d349933d1def5cc61ef23/5661d08f33093f8bc49e924c4752b8e8_generated_image.png",
};

const FAN_NAMES = [
  "Andra M.",
  "Vlad P.",
  "Ioana R.",
  "Mihai D.",
  "Elena S.",
  "Radu C.",
  "Bianca T.",
  "Alex F.",
  "Daria L.",
  "Ștefan G.",
  "Mara B.",
  "Cătălin V.",
  "Roxana N.",
  "Paul I.",
  "Teodora A.",
  "Andrei U.",
  "Sofia K.",
  "Luca E.",
  "Ilinca O.",
  "Matei H.",
  "Nora J.",
  "Victor Z.",
  "Alina Q.",
  "Doru W.",
];

const TITLES = [
  "Hand-drawn poster",
  "Letter to the artist",
  "Ink illustration",
  "Marker portrait",
  "Festival sketch",
  "Painted stage scene",
  "Collage card",
  "Pencil study",
];

export const seedDemoData = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { db } = await requireStaff(context, ["organizer"]);
    const { events, artists, created } = await provisionDemo(db);
    const imageKeys = [IMAGES.poster, IMAGES.letter, IMAGES.artwork];
    const now = new Date().toISOString();

    const buildRows = (campaign, count, offset) =>
      Array.from({ length: count }, (_, index) => {
        const name = FAN_NAMES[(index + offset) % FAN_NAMES.length];
        const category = CATEGORIES[(index + offset) % CATEGORIES.length];
        return {
          user_id: `demo-fan-${offset + index + 1}`,
          user_name: name,
          campaign_id: campaign.id,
          artist_id: campaign.artist_id,
          artist_name: campaign.artist_name,
          event_id: campaign.event_id,
          title: `${TITLES[(index + offset) % TITLES.length]} #${index + 1}`,
          description: "Demo submission seeded for the hackathon walkthrough.",
          category,
          materials: index % 2 === 0 ? "Marker, ink on paper" : "Acrylic, pencil on paper",
          dimensions: index % 3 === 0 ? "29.7 × 42 cm" : "21 × 29.7 cm",
          message: "",
          reference_images: [imageKeys[(index + offset) % imageKeys.length]],
          reference_phash: null,
          analysis_result: {
            verdict: "MANUAL_REVIEW_REQUIRED",
            mode: "demo",
            demo_mode: true,
            reasons: ["Seeded demo record — no image analysis was performed."],
            checked_at: now,
          },
          analysis_mode: "demo",
          status: "APPROVED",
          deposit_deadline: campaign.deposit_deadline,
        };
      });

    const rows = created
      .filter((c) => c.campaign_status === "open")
      .flatMap((campaign, index) => buildRows(campaign, campaign.approved_count, index * 100));
    if (rows.length) await db.entities.Submission.bulkCreate(rows);
    await audit(db, context.user, "demo_seeded", "Event", events[0].id, {
      campaigns: created.length,
      submissions: rows.length,
    });
    return { events: events.length, artists: artists.length, campaigns: created.length, submissions: rows.length };
  });
