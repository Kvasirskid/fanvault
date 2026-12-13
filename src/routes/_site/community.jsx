import { useEvent, eventCommunity } from "@/lib/EventContext";
import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import confetti from "canvas-confetti";
import { motion } from "framer-motion";
import { Bookmark, Crown, Images, SlidersHorizontal, Trophy, Vote } from "lucide-react";
import TopBar from "@/components/app/TopBar";
import ArtworkCard from "@/components/community/ArtworkCard";
import PollCard from "@/components/community/PollCard";
import MediaImage from "@/components/app/MediaImage";
import { toast } from "sonner";
import { getCommunity, getMyVotes, votePoll, setArtworkReaction } from "@/lib/api/community";
import { useAuth } from "@/lib/AuthContext";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_site/community")({
  ssr: false,
  loader: () => getCommunity(),
  validateSearch: ({ art }) => ({ art: typeof art === "string" && art.length <= 64 ? art : undefined }),
  head: () => ({
    meta: [
      { title: "Community Choice — FANVAULT" },
      {
        name: "description",
        content: "Vote for fan-made artworks. Free, one vote per poll, separate from the locker raffle.",
      },
    ],
  }),
  component: CommunityPage,
});

const CATEGORIES = [
  "All",
  "Drawing",
  "Illustration",
  "Poster",
  "Letter",
  "Photograph",
  "Handmade card",
  "Paper artwork",
];

function CommunityPage() {
  const all = Route.useLoaderData();
  const { activeEventId, selectEvent } = useEvent(all.events);
  const { art } = Route.useSearch();
  const data = useMemo(() => eventCommunity(all, activeEventId), [all, activeEventId]);
  const shared = all.artworks.find((a) => a.id === art);
  useEffect(() => {
    if (shared?.event_id && shared.event_id !== activeEventId) selectEvent(shared.event_id);
  }, [art, shared?.event_id]);
  const router = useRouter();
  const { user, isAuthenticated, navigateToLogin } = useAuth();
  const { lang } = useLang();

  const [artistFilter, setArtistFilter] = useState(null);
  const [category, setCategory] = useState("All");
  const [sort, setSort] = useState("recent");
  const [tab, setTab] = useState("feed");
  const [filters, setFilters] = useState(false);
  const ro = lang === "ro";

  const fetchVotes = useServerFn(getMyVotes);
  const {
    data: myVoteData,
    refetch,
    isError,
  } = useQuery({
    queryKey: ["my-votes", user?.id, activeEventId],
    queryFn: () => fetchVotes(),
    enabled: isAuthenticated,
  });
  const myVotes = myVoteData?.votes ?? {};

  const react = useServerFn(setArtworkReaction);
  const reload = () => Promise.all([refetch(), router.invalidate()]);
  const reportError = (error) => toast.error(error.message || (ro ? "Încearcă din nou" : "Please try again"));
  const reaction = useMutation({
    mutationFn: (data) => react({ data }),
    onSuccess: reload,
    onError: reportError,
  });
  function respond(artwork_id, kind, active) {
    if (!isAuthenticated) return navigateToLogin();
    if (!reaction.isPending) reaction.mutate({ artwork_id, kind, active });
  }
  const vote = useServerFn(votePoll);
  const mutation = useMutation({
    mutationFn: (payload) => vote({ data: payload }),
    onSuccess: reload,
    onError: reportError,
  });

  const castVote = (pollId, optionIds) => {
    if (!isAuthenticated) {
      navigateToLogin();
      return;
    }
    mutation.mutate({ poll_id: pollId, option_ids: optionIds });
  };

  const artworkPolls = data.polls.filter((poll) => poll.poll_type === "artwork");
  const eventPolls = data.polls.filter((poll) => poll.poll_type !== "artwork");
  const optionByArtwork = new Map();
  for (const poll of artworkPolls) {
    for (const option of poll.options) {
      if (!option.artwork_id) continue;
      const previous = optionByArtwork.get(option.artwork_id);
      if (!previous || previous.poll.status !== "published")
        optionByArtwork.set(option.artwork_id, { poll, option });
    }
  }

  const closedWinner = useMemo(() => {
    const closed = data.polls.filter(
      (poll) => poll.status === "closed" && poll.total_votes > 0 && poll.options.length > 0,
    );
    if (closed.length === 0) return null;
    const poll = closed[0];
    const winner = [...poll.options].sort((a, b) => b.votes - a.votes)[0];
    return { poll, winner, top: [...poll.options].sort((a, b) => b.votes - a.votes).slice(0, 3) };
  }, [data.polls]);

  useEffect(() => {
    if (!closedWinner || tab !== "polls") return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduce) return;
    confetti({
      particleCount: 70,
      spread: 60,
      origin: { y: 0.35 },
      colors: ["#C4FF00", "#713CFF", "#F7F7F7"],
    });
  }, [closedWinner?.poll.id, tab]);

  const artworks = data.artworks
    .filter((a) => tab !== "saved" || myVoteData?.saved.includes(a.id))
    .filter((artwork) => (artistFilter ? artwork.artist_id === artistFilter : true))
    .filter((artwork) => (category === "All" ? true : artwork.category === category))
    .sort((a, b) => {
      if (a.id === art || b.id === art) return a.id === art ? -1 : 1;
      if (sort === "most") return b.likes - a.likes;
      if (sort === "recent") return new Date(b.published_at ?? 0) - new Date(a.published_at ?? 0);
      return b.votes * 2 + b.likes - (a.votes * 2 + a.likes);
    });

  return (
    <div>
      <TopBar
        events={data.events}
        eventId={activeEventId}
        onEventChange={(id) => {
          selectEvent(id);
          setTab("feed");
          setArtistFilter(null);
          setCategory("All");
        }}
      />

      <header className="px-5 pb-5 pt-6">
        <p className="fv-kicker text-lime">Community Choice</p>
        <div className="mt-2 flex items-end justify-between">
          <h1 className="fv-display text-[46px] leading-[.9] text-chalk">
            FAN <span className="text-lime">ART</span>
          </h1>
          {tab !== "polls" && (
            <button
              aria-expanded={filters}
              aria-label={ro ? "Filtre" : "Filters"}
              onClick={() => setFilters(!filters)}
              className={cn(
                "grid size-10 place-items-center rounded-full border",
                filters || artistFilter || category !== "All"
                  ? "border-lime text-lime"
                  : "border-line text-white/80",
              )}
            >
              <SlidersHorizontal size={17} />
            </button>
          )}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-white/60">
          {ro
            ? "Atinge de două ori ca să apreciezi. Votează pentru desenul preferat."
            : "Double-tap to like. Vote for your favorite drawing."}
        </p>
      </header>
      <div className="sticky top-[57px] z-30 grid grid-cols-3 border-y border-line bg-ink/95 px-3 backdrop-blur-xl">
        {[
          ["feed", Images, ro ? "Galerie" : "Feed"],
          ["polls", Vote, ro ? "Sondaje" : "Polls"],
          ["saved", Bookmark, ro ? "Salvate" : "Saved"],
        ].map(([key, Icon, label]) => (
          <button
            key={key}
            aria-pressed={tab === key}
            onClick={() => {
              if (key === "saved" && !isAuthenticated) return navigateToLogin();
              setTab(key);
              setArtistFilter(null);
              setCategory("All");
              setFilters(false);
            }}
            className={cn(
              "flex h-12 items-center justify-center gap-2 border-b-2 text-[12px] font-semibold",
              tab === key ? "border-lime text-lime" : "border-transparent text-white/55",
            )}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>
      {isError && isAuthenticated && (
        <button className="px-5 py-3 text-xs text-orange-300" onClick={() => refetch()}>
          {ro ? "Reîncarcă aprecierile și voturile" : "Retry loading your likes and votes"}
        </button>
      )}
      {tab === "polls" ? (
        <section className="space-y-4 px-5 py-5">
          {closedWinner && (
            <section className="px-5 pb-4">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="overflow-hidden rounded-3xl border border-lime/40 bg-[linear-gradient(140deg,rgba(196,255,0,0.12),rgba(113,60,255,0.12))]"
              >
                <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2.5">
                  <Trophy className="h-3.5 w-3.5 text-lime" />
                  <p className="fv-kicker text-lime">Community Choice winner</p>
                  <span className="ml-auto text-[9px] uppercase tracking-[0.12em] text-white/40">
                    {closedWinner.poll.participants} fans · {closedWinner.poll.total_votes} votes
                  </span>
                </div>
                <div className="flex gap-3 p-3">
                  <div className="relative h-24 w-20 shrink-0 overflow-hidden rounded-xl">
                    <MediaImage
                      src={closedWinner.winner.image}
                      alt={closedWinner.winner.title}
                      className="h-full w-full object-cover"
                      fittingType="fill"
                    />
                    <span className="absolute left-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-lime text-ink">
                      <Crown className="h-3 w-3" />
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-chalk">
                      {closedWinner.winner.title}
                    </p>
                    <p className="text-[10px] uppercase tracking-[0.12em] text-white/45">
                      {closedWinner.winner.votes} votes · {closedWinner.poll.title}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {closedWinner.top.slice(1).map((option) => (
                        <span
                          key={option.id}
                          className="rounded-full border border-white/15 px-2 py-0.5 text-[9px] text-white/50"
                        >
                          #{option.votes} {option.title.slice(0, 18)}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            </section>
          )}

          {[...artworkPolls, ...eventPolls].map((poll) => (
            <PollCard
              key={poll.id}
              poll={poll}
              myVotes={myVotes[poll.id] ?? []}
              onVote={castVote}
              pending={mutation.isPending}
              lang={lang}
            />
          ))}
          {!data.polls.length && (
            <p className="text-sm text-white/60">{ro ? "Nu exist? sondaje." : "No polls yet."}</p>
          )}
          <p className="text-xs text-white/50">
            {ro
              ? "Voturile nu influențează tragerea la sorți."
              : "Poll votes never affect the locker raffle."}
          </p>
        </section>
      ) : (
        <>
          {filters && (
            <div className="border-b border-line bg-ink px-5 py-3">
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
                <button
                  onClick={() => setArtistFilter(null)}
                  className={cn(
                    "fv-tap shrink-0 rounded-full border px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em]",
                    !artistFilter
                      ? "border-lime bg-lime text-ink"
                      : "border-line bg-surface text-muted-foreground",
                  )}
                >
                  {ro ? "Toți artiștii" : "All artists"}
                </button>
                {data.artists.map((artist) => (
                  <button
                    key={artist.id}
                    onClick={() => setArtistFilter(artist.id === artistFilter ? null : artist.id)}
                    className={cn(
                      "fv-tap shrink-0 rounded-full border px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em]",
                      artistFilter === artist.id
                        ? "border-lime bg-lime text-ink"
                        : "border-line bg-surface text-muted-foreground",
                    )}
                  >
                    {artist.name}
                  </button>
                ))}
              </div>
              <div className="no-scrollbar mt-1.5 flex gap-1.5 overflow-x-auto">
                {CATEGORIES.map((item) => (
                  <button
                    key={item}
                    onClick={() => setCategory(item)}
                    className={cn(
                      "fv-tap shrink-0 rounded-full border px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-[0.1em]",
                      category === item
                        ? "border-cosmic bg-cosmic/20 text-[#c9b8ff]"
                        : "border-line text-white/45",
                    )}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[
                  { id: "trending", label: ro ? "Populare" : "Trending" },
                  { id: "recent", label: "Recent" },
                  { id: "most", label: ro ? "Cele mai apreciate" : "Most liked" },
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setSort(item.id)}
                    className={cn(
                      "fv-tap shrink-0 rounded-full border px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-[0.1em]",
                      sort === item.id ? "border-lime text-lime" : "border-line text-white/45",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <section className="px-4 pb-14 pt-4">
            {tab === "feed" && artworkPolls.length > 0 && (
              <button
                className="mb-4 flex w-full items-center gap-3 text-left"
                onClick={() => setTab("polls")}
              >
                <div className="flex shrink-0 -space-x-2">
                  {artworkPolls[0].options
                    .filter((o) => o.image)
                    .slice(0, 3)
                    .map((o) => (
                      <MediaImage
                        key={o.id}
                        src={o.image}
                        alt=""
                        className="size-10 rounded-full border-2 border-ink object-cover object-[50%_25%]"
                      />
                    ))}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-chalk">
                    {ro && artworkPolls[0].id === "sketchbook-choice"
                      ? "Ce portret alegi?"
                      : artworkPolls[0].title}
                  </p>
                  <p className="text-[11px] text-white/55">
                    {artworkPolls[0].total_votes} {ro ? "voturi" : "votes"} ·{" "}
                    {ro ? "Vezi sondajul" : "View poll"} →
                  </p>
                </div>
              </button>
            )}
            <div className="grid items-start gap-5 md:grid-cols-2">
              {artworks.map((artwork) => {
                const link = optionByArtwork.get(artwork.id);
                const choices = link ? (myVotes[link.poll.id] ?? []) : [];
                const changing = reaction.isPending && reaction.variables.artwork_id === artwork.id;
                const change = changing ? reaction.variables : null;
                const liked = !!myVoteData?.liked.includes(artwork.id);
                const saved = !!myVoteData?.saved.includes(artwork.id);
                const nextLike = change?.kind === "like" ? change.active : liked;
                return (
                  <ArtworkCard
                    key={artwork.id}
                    artwork={{
                      ...artwork,
                      likes: Math.max(0, artwork.likes + Number(nextLike) - Number(liked)),
                    }}
                    link={link}
                    lang={lang}
                    liked={nextLike}
                    saved={change?.kind === "save" ? change.active : saved}
                    pending={reaction.isPending || (isAuthenticated && !myVoteData)}
                    voting={mutation.isPending}
                    voted={choices.includes(link?.option.id)}
                    hasVote={choices.length > 0}
                    onReact={(kind, active) => respond(artwork.id, kind, active)}
                    onVote={() => link && castVote(link.poll.id, [link.option.id])}
                  />
                );
              })}
            </div>
            {!artworks.length && (
              <p className="py-12 text-center text-sm text-muted-foreground">
                {tab === "saved"
                  ? ro
                    ? "Salvează desenele preferate cu marcajul de sub fiecare poză."
                    : "Tap the bookmark under a drawing to save it here."
                  : ro
                    ? "Nicio lucrare pentru aceste filtre."
                    : "No artwork matches these filters yet."}
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
