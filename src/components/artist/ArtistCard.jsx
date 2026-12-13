import { Link } from "@tanstack/react-router";
import { ArrowUpRight, CalendarClock, MapPin } from "lucide-react";
import FavoriteButton from "@/components/artist/FavoriteButton";
import { Image } from "@/components/ui/image";
import { cn } from "@/lib/utils";
import { deadlineLabel, pct } from "@/lib/format";

function CapacityBar({ approved, capacity, compact }) {
  const used = pct(approved, capacity);
  const over = approved > capacity;
  return (
    <div className={cn("w-full", compact ? "mt-2" : "mt-3")}>
      <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        <span>
          <span className={over ? "text-warn" : "text-chalk"}>{approved}</span> approved
        </span>
        <span>{capacity} slots</span>
      </div>
      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className={cn("h-full rounded-full transition-all", over ? "bg-warn" : "bg-lime")}
          style={{ width: `${Math.max(3, used)}%` }}
        />
      </div>
    </div>
  );
}

export default function ArtistCard({ artist, campaign, variant = "grid", className }) {
  if (!artist || !campaign) return null;
  if (variant === "rail") {
    return (
      <Link
        to="/artists/$artistId"
        params={{ artistId: artist.id }}
        className={cn(
          "fv-tap group relative block w-[186px] shrink-0 overflow-hidden rounded-2xl border border-line bg-surface",
          className,
        )}
      >
        <div className="relative h-[228px] overflow-hidden">
          <Image
            src={artist.image}
            alt={artist.name}
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
            fittingType="fill"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/25 to-transparent" />
          <span className="absolute left-2.5 top-2.5 rounded-full border border-white/15 bg-ink/70 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.16em] text-white/80 backdrop-blur">
            {artist.country === "RO" ? "RO" : "INTL"}
          </span>
          <div className="absolute inset-x-0 bottom-0 p-3">
            <p className="fv-display text-[22px] leading-none text-chalk">{artist.name}</p>
            <p className="mt-1 text-[10px] uppercase tracking-[0.14em] text-white/55">{artist.genre}</p>
          </div>
        </div>
        {campaign && (
          <div className="px-3 pb-3 pt-2.5">
            <CapacityBar approved={campaign.approved} capacity={campaign.capacity} compact />
          </div>
        )}
      </Link>
    );
  }

  const open = campaign?.campaign_status === "open";

  return (
    <div className="relative">
      <Link
        to="/artists/$artistId"
        params={{ artistId: artist.id }}
        className={cn(
          "fv-tap group relative block overflow-hidden rounded-2xl border border-line bg-surface",
          className,
        )}
      >
        <div className="relative aspect-[4/5] overflow-hidden">
          <Image
            src={artist.image}
            alt={artist.name}
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
            fittingType="fill"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/35 to-ink/5" />

          <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3">
            <span className="rounded-full border border-white/15 bg-ink/70 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.16em] text-white/80 backdrop-blur">
              {artist.country === "RO" ? "Romanian" : "International"}
            </span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.16em]",
                open ? "bg-lime text-ink" : "bg-ink/80 text-white/60",
              )}
            >
              {campaign?.demo ? "Demo · " : ""}
              {open ? "Open" : campaign?.campaign_status === "upcoming" ? "Upcoming" : "Closed"}
            </span>
          </div>

          <div className="absolute inset-x-0 bottom-0 p-3.5">
            <p className="fv-display text-[26px] leading-none text-chalk">{artist.name}</p>
            <p className="mt-1.5 flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-white/60">
              {artist.genre}
            </p>
            <div className="mt-2 flex items-center gap-3 text-[10px] text-white/60">
              <span className="flex items-center gap-1">
                <CalendarClock className="h-3 w-3" /> {deadlineLabel(campaign?.submission_deadline)}
              </span>
              <span className="flex items-center gap-1">
                <MapPin className="h-3 w-3" /> {campaign?.event_name ?? "Festival"}
              </span>
            </div>
          </div>
        </div>

        {campaign && (
          <div className="border-t border-line px-3.5 py-3">
            <CapacityBar approved={campaign.approved} capacity={campaign.capacity} compact />
            <div className="mt-2.5 flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                {campaign.approved > campaign.capacity ? "High demand · raffle" : "Capacity available"}
              </span>
              <ArrowUpRight className="h-4 w-4 text-lime" />
            </div>
          </div>
        )}
      </Link>
      <FavoriteButton artistId={artist.id} className="absolute right-2 top-11 z-10" />
    </div>
  );
}
