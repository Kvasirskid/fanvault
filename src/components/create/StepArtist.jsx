import { Check } from "lucide-react";
import MediaImage from "@/components/app/MediaImage";
import { cn } from "@/lib/utils";
import { pct } from "@/lib/format";

export default function StepArtist({ campaigns, selectedId, onSelect }) {
  return (
    <div className="px-5 pb-8 pt-5">
      <h1 className="fv-display text-[38px] leading-[0.85] text-chalk">
        WHO IS THIS
        <br />
        <span className="text-lime">CREATION FOR?</span>
      </h1>
      <p className="mt-3 text-[12px] leading-relaxed text-white/50">
        One entry per fan per campaign. You can always confirm the artist again after the image check.
      </p>

      <div className="mt-5 space-y-2.5">
        {campaigns.map((campaign) => {
          const selected = campaign.id === selectedId;
          const over = campaign.approved > campaign.capacity;
          return (
            <button
              key={campaign.id}
              onClick={() => onSelect(campaign.id)}
              className={cn(
                "fv-tap flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition-colors",
                selected ? "border-lime bg-lime/[0.07] ring-1 ring-lime/40" : "border-line bg-surface",
              )}
            >
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl">
                <MediaImage
                  src={campaign.artist?.image}
                  alt={campaign.artist_name}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="fv-display text-[21px] leading-none text-chalk">{campaign.artist_name}</p>
                <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {campaign.artist?.genre} · {campaign.event_name} {campaign.demo && "· Demo"}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
                    <div
                      className={cn("h-full", over ? "bg-warn" : "bg-lime")}
                      style={{ width: `${Math.max(4, pct(campaign.approved, campaign.capacity))}%` }}
                    />
                  </div>
                  <span className="text-[9.5px] tabular-nums text-muted-foreground">
                    {campaign.approved}/{campaign.capacity}
                  </span>
                </div>
              </div>
              <div
                className={cn(
                  "grid h-6 w-6 shrink-0 place-items-center rounded-full border",
                  selected ? "border-lime bg-lime text-ink" : "border-line text-transparent",
                )}
              >
                <Check className="h-3.5 w-3.5" strokeWidth={3} />
              </div>
            </button>
          );
        })}
        {campaigns.length === 0 && (
          <p className="rounded-2xl border border-line bg-surface p-5 text-[12px] text-muted-foreground">
            No campaign is open right now.
          </p>
        )}
      </div>
    </div>
  );
}
