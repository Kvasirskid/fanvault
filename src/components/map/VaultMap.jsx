import { useRef, useState } from "react";
import {
  DoorOpen,
  Info,
  Lock,
  Minus,
  Music,
  Palette,
  Plus,
  RotateCcw,
  ShoppingBag,
  UtensilsCrossed,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS = {
  stage: Music,
  entrance: DoorOpen,
  food: UtensilsCrossed,
  creative: Palette,
  merch: ShoppingBag,
  info: Info,
  station: Lock,
};

const AVAILABILITY = {
  available: { ring: "border-lime bg-lime/15 text-lime", dot: "bg-lime", label: "Available" },
  limited: { ring: "border-warn bg-warn/15 text-warn", dot: "bg-warn", label: "Limited" },
  unavailable: { ring: "border-err bg-err/15 text-err", dot: "bg-err", label: "Full" },
  offline: { ring: "border-white/20 bg-white/5 text-white/40", dot: "bg-white/30", label: "Offline" },
};

export default function VaultMap({ locations, paths, stations, myStationId, route, selectedId, onSelect }) {
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const drag = useRef(null);
  const pinch = useRef(null);
  const byId = new Map(locations.map((location) => [location.id, location]));
  const stationByLocation = new Map(stations.map((station) => [station.location.id, station]));

  const zoom = (delta) =>
    setView((current) => ({ ...current, scale: Math.min(2.8, Math.max(0.75, current.scale + delta)) }));

  const onPointerDown = (event) => {
    if (event.touches?.length > 1) return;
    drag.current = { x: event.clientX, y: event.clientY, ox: view.x, oy: view.y };
  };
  const onPointerMove = (event) => {
    if (!drag.current) return;
    setView((current) => ({
      ...current,
      x: drag.current.ox + (event.clientX - drag.current.x),
      y: drag.current.oy + (event.clientY - drag.current.y),
    }));
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  const onTouchStart = (event) => {
    if (event.touches.length !== 2) return;
    drag.current = null;
    const [a, b] = event.touches;
    pinch.current = {
      distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
      scale: view.scale,
    };
  };
  const onTouchMove = (event) => {
    if (!pinch.current || event.touches.length !== 2) return;
    const [a, b] = event.touches;
    const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    const next = Math.min(2.8, Math.max(0.75, (distance / pinch.current.distance) * pinch.current.scale));
    setView((current) => ({ ...current, scale: next }));
  };
  const onTouchEnd = () => {
    pinch.current = null;
  };

  return (
    <div className="relative">
      <div
        className="relative aspect-[4/5] touch-none overflow-hidden rounded-3xl border border-line bg-[radial-gradient(circle_at_50%_20%,rgba(113,60,255,0.16),rgba(8,9,12,0)_60%)]"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onWheel={(event) => {
          event.stopPropagation();
          zoom(event.deltaY > 0 ? -0.12 : 0.12);
        }}
      >
        <div className="fv-grid-lines pointer-events-none absolute inset-0 opacity-30" />

        <div
          className="absolute inset-0 origin-center transition-transform duration-100"
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
        >
          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
            <defs>
              <linearGradient id="pathGlow" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#C4FF00" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#713CFF" stopOpacity="0.35" />
              </linearGradient>
            </defs>

            <ellipse cx="53" cy="20" rx="22" ry="12" fill="rgba(113,60,255,0.16)" />
            <ellipse cx="30" cy="32" rx="18" ry="10" fill="rgba(113,60,255,0.12)" />
            <ellipse cx="76" cy="38" rx="15" ry="9" fill="rgba(113,60,255,0.12)" />
            <rect x="6" y="40" width="18" height="12" rx="4" fill="rgba(54,92,255,0.12)" />
            <rect x="50" y="80" width="26" height="14" rx="5" fill="rgba(196,255,0,0.05)" />

            {paths.map((path) => {
              const a = byId.get(path.start_location_id);
              const b = byId.get(path.end_location_id);
              if (!a || !b) return null;
              const active = route?.edgeKeys?.has(`${path.start_location_id}|${path.end_location_id}`);
              return (
                <line
                  key={path.id}
                  x1={a.x_coordinate}
                  y1={a.y_coordinate}
                  x2={b.x_coordinate}
                  y2={b.y_coordinate}
                  stroke={active ? "#C4FF00" : "url(#pathGlow)"}
                  strokeWidth={active ? 1.1 : 0.6}
                  strokeDasharray={active ? "0" : "2 1.6"}
                  strokeLinecap="round"
                />
              );
            })}
          </svg>

          {locations.map((location) => {
            const station = stationByLocation.get(location.id);
            const Icon = ICONS[location.category] ?? Info;
            const tone = station ? AVAILABILITY[station.availability] : null;
            const mine = myStationId === location.id;
            const selected = selectedId === location.id;

            return (
              <button
                key={location.id}
                onClick={() => onSelect(location)}
                style={{ left: `${location.x_coordinate}%`, top: `${location.y_coordinate}%` }}
                className={cn(
                  "absolute -translate-x-1/2 -translate-y-1/2 rounded-xl border backdrop-blur transition-transform",
                  station
                    ? cn("flex flex-col items-center gap-1 px-2 py-1.5", tone.ring)
                    : "grid h-7 w-7 place-items-center border-white/15 bg-ink/80 text-white/60",
                  (selected || mine) && "scale-110",
                  mine && "shadow-[0_0_0_2px_rgba(196,255,0,0.9),0_0_24px_-4px_rgba(196,255,0,0.9)]",
                )}
              >
                {station ? (
                  <>
                    <span className="flex items-center gap-1">
                      <span className={cn("h-1.5 w-1.5 rounded-full", tone.dot)} />
                      <span className="text-[8px] font-bold uppercase tracking-[0.08em]">
                        {station.available}/{station.total}
                      </span>
                    </span>
                    <span className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-white/70">
                      {location.name.replace("FANVAULT Station ", "STN ")}
                    </span>
                  </>
                ) : (
                  <Icon className="h-3.5 w-3.5" />
                )}
                {mine && (
                  <span className="absolute -top-4 whitespace-nowrap rounded-full bg-lime px-1.5 py-0.5 text-[6.5px] font-bold uppercase tracking-[0.1em] text-ink">
                    Your locker
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="absolute bottom-3 right-3 flex flex-col gap-1.5">
          <button onClick={() => zoom(0.2)} className="fv-tap grid h-8 w-8 place-items-center rounded-lg border border-line bg-ink/90 text-chalk">
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button onClick={() => zoom(-0.2)} className="fv-tap grid h-8 w-8 place-items-center rounded-lg border border-line bg-ink/90 text-chalk">
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setView({ x: 0, y: 0, scale: 1 })}
            className="fv-tap grid h-8 w-8 place-items-center rounded-lg border border-line bg-ink/90 text-lime"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-2 px-1">
        {Object.entries(AVAILABILITY).map(([key, tone]) => (
          <span key={key} className="flex items-center gap-1 text-[8.5px] font-bold uppercase tracking-[0.1em] text-white/45">
            <span className={cn("h-1.5 w-1.5 rounded-full", tone.dot)} /> {tone.label}
          </span>
        ))}
        <span className="ml-auto text-[8.5px] uppercase tracking-[0.1em] text-white/25">
          Schematic map · not official
        </span>
      </div>
    </div>
  );
}