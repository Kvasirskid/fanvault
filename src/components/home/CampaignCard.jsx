import { Link } from "@tanstack/react-router";
import { ArrowUpRight, CalendarClock } from "lucide-react";
import { deadlineLabel, formatDate, pct } from "@/lib/format";
import { cn } from "@/lib/utils";

export default function CampaignCard({ campaign, artist }) {
  if (!campaign || !artist) return null;
  const over = campaign.approved > campaign.capacity;
  const used = pct(campaign.approved, campaign.capacity);

  return (
    <Link
      to="/artists/$artistId"
      params={{ artistId: campaign.artist_id }}
      className="fv-tap group block w-[286px] shrink-0 rounded-2xl border border-line bg-surface p-4"
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="fv-kicker text-lime/80">{artist?.genre ?? "Artist campaign"}</p>
          <p className="fv-display mt-1.5 text-[24px] leading-none text-chalk">{artist?.name ?? "Artist"}</p>
        </div>
        <span
          className={cn(
            "rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em]",
            campaign.campaign_status === "open"
              ? "border-lime/40 bg-lime/10 text-lime"
              : "border-line bg-white/5 text-muted-foreground",
          )}
        >
          {campaign.campaign_status}
        </span>
      </div>

      <div className="mt-4 flex items-baseline gap-1.5">
        <span className="fv-display text-[34px] leading-none text-chalk">{campaign.approved}</span>
        <span className="text-[11px] text-muted-foreground">/ {campaign.capacity} slots claimed</span>
      </div>

      <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className={cn("h-full rounded-full", over ? "bg-warn" : "bg-lime")}
          style={{ width: `${Math.max(4, used)}%` }}
        />
      </div>

      <div className="mt-3.5 flex items-center justify-between border-t border-line pt-3">
        <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
          <CalendarClock className="h-3.5 w-3.5" />
          {campaign.demo && "Demo · "}
          {deadlineLabel(campaign.submission_deadline)}
        </span>
        <ArrowUpRight className="h-4 w-4 text-lime transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </div>

      <p className="mt-2.5 text-[11px] leading-relaxed text-white/45">
        {over
          ? "High demand — a random raffle selects eligible participants."
          : `Closes ${formatDate(campaign.submission_deadline)}. All approved creations can be accepted if capacity remains.`}
      </p>
    </Link>
  );
}
