import { eventRows } from "@/lib/events.ts";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, ensureProfile, fail } from "@/lib/fv.server";
import { refreshLikes } from "@/lib/reactions.server";

const VOTABLE_STATUS = [
  "APPROVED",
  "SELECTED",
  "WAITLISTED",
  "ACCESS_AUTHORIZED",
  "DEPOSITED",
  "FINAL_SECURITY_REVIEW",
  "DELIVERED",
];

function voteCounts(votes) {
  const counts = {};
  for (const vote of votes) counts[vote.option_id] = (counts[vote.option_id] ?? 0) + 1;
  return counts;
}

export const getCommunity = createServerFn({ method: "GET" }).handler(async ({ context }) => {
  const db = context.getPublicDb();
  const [publications, polls, options, votes, artists, events, campaigns] = await Promise.all([
    db.entities.ArtworkPublication.filter({ moderation_status: "approved" }, "-published_at", 200),
    db.entities.CommunityPoll.list("-created_date", 50),
    db.entities.PollOption.list("-created_date", 400),
    db.entities.PollVote.list("-created_date", 2000),
    db.entities.Artist.list("-created_date", 500),
    db.entities.Event.list(),
    db.entities.ArtistCampaign.list("-created_date", 500),
  ]);

  const artworkVotes = {};
  for (const vote of votes) {
    if (vote.artwork_id) artworkVotes[vote.artwork_id] = (artworkVotes[vote.artwork_id] ?? 0) + 1;
  }

  const artworks = (publications.items ?? publications)
    .filter((a) => a.publication_consent)
    .map((artwork) => ({
      id: artwork.id,
      event_id: artwork.event_id ?? campaigns.find((c) => c.id === artwork.campaign_id)?.event_id,
      submission_id: artwork.submission_id,
      title: artwork.title,
      image: artwork.image,
      category: artwork.category,
      artist_id: artwork.artist_id,
      artist_name: artwork.artist_name,
      display_name: artwork.anonymous ? "Anonymous fan" : artwork.display_name,
      votes: artworkVotes[artwork.id] ?? 0,
      likes: artwork.like_count ?? 0,
      published_at: artwork.published_at,
    }));

  const byOption = voteCounts(votes);
  const visible = new Set(artworks.map((a) => a.id));
  const pollRows = (polls.items ?? polls)
    .filter((poll) => poll.status !== "draft")
    .map((poll) => {
      const pollOptions = (options.items ?? options)
        .filter(
          (option) => option.poll_id === poll.id && (!option.artwork_id || visible.has(option.artwork_id)),
        )
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
        .map((option) => ({ ...option, votes: byOption[option.id] ?? 0 }));
      const participants = new Set(
        votes.filter((vote) => vote.poll_id === poll.id).map((vote) => vote.user_id),
      ).size;
      return {
        ...poll,
        options: pollOptions,
        total_votes: pollOptions.reduce((sum, option) => sum + option.votes, 0),
        participants,
      };
    });

  return {
    events: eventRows(events),
    artworks,
    polls: pollRows,
    artists: (artists.items ?? artists).map((a) => ({ id: a.id, name: a.name, event_id: a.event_id })),
  };
});

export const getMyVotes = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getUserDb();
    const votes = await db.entities.PollVote.filter({ user_id: context.user.id });
    const map = {};
    for (const vote of votes) {
      map[vote.poll_id] = [...(map[vote.poll_id] ?? []), vote.option_id];
    }
    const reactions = await db.entities.ArtworkReaction.filter(
      { user_id: context.user.id },
      "-created_date",
      5000,
    );
    const ids = (kind) => [...new Set(reactions.filter((r) => r.kind === kind).map((r) => r.artwork_id))];
    return { votes: map, userId: context.user.id, liked: ids("like"), saved: ids("save") };
  });

export const setArtworkReaction = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      artwork_id: z.string().min(1).max(64),
      kind: z.enum(["like", "save"]),
      active: z.boolean(),
    }),
  )
  .handler(async ({ context, data }) => {
    const db = context.getUserDb();
    const { artwork_id, kind, active } = data;
    const art = await db.entities.ArtworkPublication.get(artwork_id).catch(() => null);
    if (!art?.publication_consent || art.moderation_status !== "approved")
      throw fail("Artwork unavailable", 404);
    const table = db.entities.ArtworkReaction;
    const match = { artwork_id, kind, user_id: context.user.id };
    if (!active) await table.deleteMany(match);
    else if (!(await table.filter(match)).length) await table.create(match);
    if (kind === "like") await refreshLikes(db, artwork_id);
    return data;
  });

export const votePoll = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      poll_id: z.string().min(1).max(64),
      option_ids: z.array(z.string().min(1).max(64)).min(1).max(5),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = context.getUserDb();
    const poll = await db.entities.CommunityPoll.get(data.poll_id).catch(() => null);
    if (!poll) throw fail("Poll not found", 404);
    if (poll.status !== "published") throw fail("This poll is closed.", 409);

    const now = Date.now();
    if (poll.start_date && now < new Date(poll.start_date).getTime())
      throw fail("This poll has not started yet.", 409);
    if (poll.end_date && now > new Date(poll.end_date).getTime()) throw fail("This poll has closed.", 409);

    const options = await db.entities.PollOption.filter({ poll_id: poll.id });
    const chosen = options.filter((option) => data.option_ids.includes(option.id));
    if (chosen.length !== data.option_ids.length) throw fail("Invalid poll option.", 400);
    if (chosen.length > (poll.max_votes_per_user ?? 1)) {
      throw fail(`You can pick at most ${poll.max_votes_per_user ?? 1} option(s).`, 400);
    }

    if (poll.poll_type === "artwork") {
      const artworkIds = chosen.map((option) => option.artwork_id).filter(Boolean);
      const artworks = await Promise.all(
        artworkIds.map((id) => db.entities.ArtworkPublication.get(id).catch(() => null)),
      );
      if (
        chosen.length !== artworks.length ||
        artworks.some((a) => !a?.publication_consent || a.moderation_status !== "approved")
      )
        throw fail("Artwork unavailable", 409);
      if (artworks.some((artwork) => artwork?.creator_id === context.user.id)) {
        throw fail("You cannot vote for your own artwork.", 403);
      }
    }

    const previous = await db.entities.PollVote.filter({ poll_id: poll.id, user_id: context.user.id });
    await db.entities.PollVote.deleteMany({ poll_id: poll.id, user_id: context.user.id });
    await db.entities.PollVote.bulkCreate(
      chosen.map((option) => ({
        poll_id: poll.id,
        option_id: option.id,
        artwork_id: option.artwork_id ?? null,
        user_id: context.user.id,
      })),
    );

    const changes = await db.entities.AuditLog.filter({ actor_id: context.user.id, action: "poll_vote" });
    await audit(
      db,
      context.user,
      "poll_vote",
      "CommunityPoll",
      poll.id,
      { options: chosen.map((option) => option.title), previous: previous.length },
      changes.length >= 12 ? "warning" : "info",
    );

    return { ok: true, poll_id: poll.id, option_ids: chosen.map((option) => option.id) };
  });

export const getPublicationStatus = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ submission_id: z.string().min(1).max(64) }))
  .handler(async ({ context, data }) => {
    const mine = await context.getUserDb().entities.ArtworkPublication.filter({
      submission_id: data.submission_id,
      creator_id: context.user.id,
    });
    return mine.length > 0;
  });

export const publishArtwork = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      submission_id: z.string().min(1).max(64),
      display_name: z.string().max(40).optional(),
      anonymous: z.boolean().optional(),
      consent: z.literal(true),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = context.getUserDb();
    const submission = await db.entities.Submission.get(data.submission_id).catch(() => null);
    if (!submission || submission.user_id !== context.user.id) throw fail("Submission not found", 404);
    if (!VOTABLE_STATUS.includes(submission.status)) {
      throw fail("Only approved creations can be published to Community Choice.", 409);
    }

    const profile = await ensureProfile(db, context.user);
    const existing = await db.entities.ArtworkPublication.filter({ submission_id: submission.id });
    const payload = {
      submission_id: submission.id,
      creator_id: context.user.id,
      event_id: submission.event_id,
      campaign_id: submission.campaign_id,
      artist_id: submission.artist_id,
      artist_name: submission.artist_name,
      title: submission.title,
      category: submission.category,
      image: (submission.reference_images ?? [])[0] ?? null,
      display_name: data.display_name || profile.display_name,
      anonymous: Boolean(data.anonymous),
      publication_consent: true,
      moderation_status: "approved",
      published_at: new Date().toISOString(),
    };

    const publication = existing[0]
      ? await db.entities.ArtworkPublication.update(existing[0].id, payload)
      : await db.entities.ArtworkPublication.create(payload);

    await audit(db, context.user, "artwork_published", "ArtworkPublication", publication.id, {
      submission: submission.id,
    });
    return { id: publication.id };
  });

export const unpublishArtwork = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ submission_id: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const db = context.getUserDb();
    const existing = await db.entities.ArtworkPublication.filter({ submission_id: data.submission_id });
    const mine = existing.filter((row) => row.creator_id === context.user.id);
    for (const row of mine) {
      await db.entities.ArtworkPublication.delete(row.id);
      await db.entities.ArtworkReaction.deleteMany({ artwork_id: row.id });
    }
    await audit(db, context.user, "artwork_unpublished", "Submission", data.submission_id, {
      removed: mine.length,
    });
    return { ok: true };
  });

export const createPoll = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      title: z.string().min(3).max(140),
      description: z.string().max(400).optional(),
      poll_type: z.enum(["artwork", "single", "multiple", "image", "artist", "rating"]),
      event_id: z.string().max(64).optional(),
      artist_id: z.string().max(64).optional(),
      max_votes_per_user: z.number().min(1).max(5).default(1),
      results_visibility: z.enum(["always", "after_vote", "after_close"]).default("after_vote"),
      end_in_days: z.number().min(1).max(60).default(7),
      options: z.array(z.string().min(1).max(80)).min(2).max(10),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = context.getUserDb();
    if (context.user.role !== "admin") throw fail("Organiser access required", 403);

    let options = data.options.map((title) => ({ title }));
    let eventId = data.event_id;
    if (data.poll_type === "artwork") {
      if (new Set(data.options).size !== data.options.length) throw fail("Choose distinct artworks.");
      const entries = await Promise.all(
        data.options.map((id) => db.entities.ArtworkPublication.get(id).catch(() => null)),
      );
      if (entries.some((a) => !a?.publication_consent || a.moderation_status !== "approved"))
        throw fail("Only published artwork is available.");
      const events = new Set([eventId, ...entries.map((a) => a.event_id)].filter(Boolean));
      if (events.size > 1) throw fail("Choose artworks from the same festival.");
      eventId = [...events][0];
      options = entries.map((a) => ({ artwork_id: a.id, title: a.title, image: a.image }));
    }
    const end = new Date();
    end.setUTCDate(end.getUTCDate() + data.end_in_days);
    const poll = await db.entities.CommunityPoll.create({
      title: data.title,
      description: data.description ?? "",
      poll_type: data.poll_type,
      event_id: eventId ?? null,
      artist_id: data.artist_id ?? null,
      start_date: new Date().toISOString(),
      end_date: end.toISOString(),
      max_votes_per_user: data.max_votes_per_user,
      results_visibility: data.results_visibility,
      status: "published",
      is_demo: false,
    });
    await db.entities.PollOption.bulkCreate(
      options.map((option, position) => ({ poll_id: poll.id, ...option, position })),
    );
    await audit(db, context.user, "poll_created", "CommunityPoll", poll.id, { title: poll.title });
    return { id: poll.id };
  });

export const closePoll = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ poll_id: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    const db = context.getUserDb();
    if (context.user.role !== "admin") throw fail("Organiser access required", 403);
    await db.entities.CommunityPoll.update(data.poll_id, {
      status: "closed",
      end_date: new Date().toISOString(),
    });
    await audit(db, context.user, "poll_closed", "CommunityPoll", data.poll_id, {});
    return { ok: true };
  });
