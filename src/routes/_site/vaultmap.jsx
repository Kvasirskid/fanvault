import { useEvent } from "@/lib/EventContext";
import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, MapPin, Search, ShieldCheck } from "lucide-react";
import TopBar from "@/components/app/TopBar";
import VaultMap from "@/components/map/VaultMap";
import StationSheet from "@/components/map/StationSheet";
import { getMyStation, getVaultMap } from "@/lib/api/vaultmap";
import { buildRoute } from "@/lib/route";
import { useAuth } from "@/lib/AuthContext";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_site/vaultmap")({
  ssr: false,
  loader: () => getVaultMap(),
  head: () => ({
    meta: [
      { title: "VAULT MAP — FANVAULT" },
      {
        name: "description",
        content: "Find the FANVAULT station and your assigned compartment on the festival map.",
      },
    ],
  }),
  component: VaultMapPage,
});

const FILTERS = [
  { id: "all", label: "All stations" },
  { id: "available", label: "Available" },
  { id: "limited", label: "Limited" },
  { id: "offline", label: "Offline" },
];

function VaultMapPage() {
  const all = Route.useLoaderData();
  const { activeEventId, selectEvent } = useEvent(all.events);
  const locations = all.locations.filter(
    (l) => l.event_id === activeEventId || (!l.event_id && activeEventId === all.events[0].id),
  );
  const data = {
    locations,
    stations: all.stations.filter(
      (s) => locations.includes(s.location) || locations.some((l) => l.id === s.location.id),
    ),
    paths: all.paths.filter(
      (p) =>
        locations.some((l) => l.id === p.start_location_id) && locations.some((l) => l.id === p.end_location_id),
    ),
  };
  const { isAuthenticated, user } = useAuth();
  const fetchMine = useServerFn(getMyStation);
  const { data: mine, isLoading: loadingMine } = useQuery({
    queryKey: ["my-station", user?.id, activeEventId],
    queryFn: () => fetchMine({ data: { event_id: activeEventId } }),
    enabled: isAuthenticated,
  });

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(null);

  const entrance = data.locations.find((location) => location.category === "entrance") ?? null;
  const myLocationId = mine?.location?.id ?? null;
  const route = useMemo(
    () => (myLocationId && entrance ? buildRoute(data.paths, entrance.id, myLocationId) : null),
    [data.paths, entrance, myLocationId],
  );

  const stations = data.stations.filter((station) => {
    if (query && !station.location.name.toLowerCase().includes(query.toLowerCase())) return false;
    if (filter === "all") return true;
    if (filter === "offline") return station.availability === "offline";
    return station.availability === filter;
  });

  return (
    <div>
      <TopBar
        events={all.events}
        eventId={activeEventId}
        onEventChange={(id) => {
          selectEvent(id);
          setSelected(null);
          setQuery("");
          setFilter("all");
        }}
      />

      <header className="px-5 pb-4 pt-6">
        <p className="fv-kicker text-lime">Wayfinding</p>
        <h1 className="fv-display mt-2 text-[40px] leading-[0.85] text-chalk">
          VAULT
          <br />
          <span className="text-lime">MAP</span>
        </h1>
        <p className="mt-3 max-w-[320px] text-[12px] leading-relaxed text-white/50">
          Schematic festival layout — not the official event map. Pinch, drag and tap a station to see demo
          compartment availability. These stations are conceptual.
        </p>
      </header>

      {isAuthenticated && (
        <div className="px-5">
          {loadingMine ? (
            <div className="flex items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-3 text-[11px] text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Looking up your assigned locker…
            </div>
          ) : mine?.location ? (
            <button
              onClick={() => setSelected(data.stations.find((s) => s.location.id === mine.location.id) ?? null)}
              className="fv-tap w-full rounded-2xl border border-lime/50 bg-lime/[0.07] px-4 py-3 text-left"
            >
              <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-lime">Your assigned locker</p>
              <p className="fv-display mt-1 text-[24px] leading-none text-chalk">
                {mine.locker.name} · #{String(mine.compartment.number).padStart(2, "0")}
              </p>
              <p className="mt-1 flex items-center gap-1 text-[10.5px] text-white/55">
                <MapPin className="h-3 w-3 text-lime" /> {mine.location.name}
                {route ? ` · ${route.distance} m from the entrance` : ""}
              </p>
            </button>
          ) : (
            <div className="rounded-2xl border border-line bg-surface px-4 py-3">
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                No locker yet
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-white/50">
                Your station appears here once you are selected and your creation passes staff review.
              </p>
            </div>
          )}
        </div>
      )}

      <div className="px-5 py-4">
        <VaultMap
          locations={data.locations}
          paths={data.paths}
          stations={data.stations}
          myStationId={myLocationId}
          route={route}
          selectedId={selected?.location.id ?? null}
          onSelect={(location) => {
            const station = data.stations.find((s) => s.location.id === location.id);
            if (station) setSelected(station);
            else
              setSelected({
                location,
                locker: null,
                availability: "available",
                available: 0,
                occupied: 0,
                total: 0,
                hardware: "n/a",
              });
          }}
        />
      </div>

      <div className="px-5">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search a station"
            className="h-11 w-full rounded-xl border border-line bg-surface pl-9 pr-3 text-[13px] text-chalk placeholder:text-muted-foreground focus:border-lime/50 focus:outline-none"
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

      <div className="mt-3 space-y-2 px-5 pb-10">
        {stations.map((station) => (
          <button
            key={station.location.id}
            onClick={() => setSelected(station)}
            className={cn(
              "fv-tap flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left",
              station.location.id === myLocationId ? "border-lime/50 bg-lime/[0.06]" : "border-line bg-surface",
            )}
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-semibold text-chalk">{station.location.name}</p>
              <p className="truncate text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                {station.location.opening_hours || "12:00 – 04:00"} · {station.hardware}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[12px] font-semibold tabular-nums text-chalk">
                {station.available}/{station.total}
              </p>
              <p className="text-[9px] uppercase tracking-[0.1em] text-muted-foreground">free</p>
            </div>
          </button>
        ))}
        {stations.length === 0 && (
          <p className="py-8 text-center text-[11.5px] text-muted-foreground">No station matches that search.</p>
        )}
      </div>

      <p className="flex items-start gap-2 px-5 pb-10 text-[9.5px] leading-relaxed text-white/30">
        <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-lime/50" />
        Directions follow the configured festival pathways only. FANVAULT does not track live GPS location, and
        other fans' compartments are never shown.
      </p>

      <StationSheet
        station={selected}
        onClose={() => setSelected(null)}
        myStation={mine}
        route={route}
        locations={data.locations}
      />
    </div>
  );
}
