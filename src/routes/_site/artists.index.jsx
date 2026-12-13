import { useEvent } from "@/lib/EventContext";
import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Search } from "lucide-react";
import TopBar from "@/components/app/TopBar";
import ArtistCard from "@/components/artist/ArtistCard";
import { useAuth } from "@/lib/AuthContext";
import { getCatalog, getMyProfile } from "@/lib/api/core";
import { campaignsForEvent } from "@/lib/catalog";
import { daysUntil } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_site/artists/")({
  loader: () => getCatalog(),
  head: () => ({
    meta: [
      { title: "Artists — FANVAULT" },
      { name: "description", content: "Discover artists taking fan creations at the next FANVAULT events." },
    ],
  }),
  component: ArtistsPage,
});

const FILTERS = [
  { id: "all", label: "All" },
  { id: "ro", label: "Romanian" },
  { id: "intl", label: "International" },
  { id: "open", label: "Open" },
  { id: "soon", label: "Closing soon" },
  { id: "fav", label: "Favorites" },
];

const SORTS = [
  { id: "deadline", label: "Deadline" },
  { id: "trending", label: "Trending" },
  { id: "name", label: "A–Z" },
];

function ArtistsPage() {
  const catalog = Route.useLoaderData();
  const events = catalog?.events ?? [];
  const { activeEventId, selectEvent: setEventId } = useEvent(events);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("All");
  const [sort, setSort] = useState("deadline");

  const { isAuthenticated } = useAuth();
  const fetchProfile = useServerFn(getMyProfile);
  const { data: me } = useQuery({
    queryKey: ["my-profile"],
    queryFn: () => fetchProfile(),
    enabled: isAuthenticated,
  });
  const favorites = me?.profile?.favorite_artist_ids ?? [];

  const rows = useMemo(() => {
    return campaignsForEvent(catalog, activeEventId)
      .filter((campaign) => campaign.artist)
      .map((campaign) => ({ artist: campaign.artist, campaign }))
      .filter(({ artist, campaign }) => {
        if (query && !`${artist.name} ${artist.genre}`.toLowerCase().includes(query.toLowerCase())) return false;
        if (genre !== "All" && !(artist.genre ?? "").toLowerCase().includes(genre.toLowerCase())) return false;
        if (filter === "ro") return artist.country === "RO";
        if (filter === "intl") return artist.country !== "RO";
        if (filter === "open") return campaign.campaign_status === "open";
        if (filter === "fav") return favorites.includes(artist.id);
        if (filter === "soon") {
          const days = daysUntil(campaign.submission_deadline);
          return campaign.campaign_status === "open" && days !== null && days <= 30;
        }
        return true;
      })
      .sort((a, b) => {
        if (sort === "name") return a.artist.name.localeCompare(b.artist.name);
        if (sort === "trending") {
          const ratio = (row) => (row.campaign.approved ?? 0) / Math.max(1, row.campaign.capacity ?? 1);
          return ratio(b) - ratio(a);
        }
        return new Date(a.campaign.submission_deadline ?? 0) - new Date(b.campaign.submission_deadline ?? 0);
      });
  }, [catalog, activeEventId, filter, query, genre, sort, favorites]);

  return (
    <div>
      <TopBar
        events={events}
        eventId={activeEventId}
        onEventChange={(id) => {
          setEventId(id);
          setGenre("All");
          setFilter("all");
          setQuery("");
        }}
      />

      <header className="px-5 pb-5 pt-6">
        <p className="fv-kicker text-lime">Discover</p>
        <h1 className="fv-display mt-2 text-[42px] leading-[0.85] text-chalk">
          THE ARTISTS
          <br />
          <span className="text-lime">TAKING GIFTS</span>
        </h1>
        <p className="mt-3 max-w-[320px] text-[12px] leading-relaxed text-white/50">
          Every artist sets their own capacity and accepted categories. Capacity decides whether everything is
          accepted or a raffle runs.
        </p>
      </header>

      <div className="sticky top-[57px] z-30 border-y border-line bg-ink/92 px-5 py-3 backdrop-blur-xl">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search artists or genres"
            className="h-11 w-full rounded-xl border border-line bg-surface pl-9 pr-3 text-[13px] text-chalk placeholder:text-muted-foreground focus:border-lime/50 focus:outline-none focus:ring-1 focus:ring-lime/30"
          />
        </div>
        <div className="no-scrollbar mt-2.5 flex gap-1.5 overflow-x-auto">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              onClick={() => setFilter(item.id)}
              className={cn(
                "fv-tap shrink-0 rounded-full border px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em]",
                filter === item.id
                  ? "border-lime bg-lime text-ink"
                  : "border-line bg-surface text-muted-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <select
        aria-label="Sort artists"
        className="ml-5 rounded-xl bg-surface p-2 text-xs"
        value={sort}
        onChange={(e) => setSort(e.target.value)}
      >
        {SORTS.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Genre"
        value={genre}
        onChange={(e) => setGenre(e.target.value)}
        className="mx-5 rounded-xl bg-surface p-2 text-xs"
      >
        {[
          "All",
          ...new Set(
            campaignsForEvent(catalog, activeEventId)
              .map((c) => c.artist.genre)
              .filter(Boolean),
          ),
        ].map((g) => (
          <option key={g} value={g}>
            {g}
          </option>
        ))}
      </select>
      <div className="grid grid-cols-2 gap-3 px-5 py-5 md:grid-cols-3">
        {rows.map(({ artist, campaign }) => (
          <ArtistCard key={campaign.id} artist={artist} campaign={campaign} />
        ))}
      </div>

      {rows.length === 0 && (
        <div className="px-5 py-16 text-center">
          <p className="fv-display text-[24px] text-chalk">Nothing matches</p>
          <p className="mt-2 text-[12px] text-muted-foreground">
            Try a different filter, or check the other event.
          </p>
        </div>
      )}

      <p className="px-5 pb-10 text-[10px] leading-relaxed text-white/30">
        Demo artists are fictional. No real artist participation is implied until an agreement is signed and
        published by the event organiser.
      </p>
    </div>
  );
}
