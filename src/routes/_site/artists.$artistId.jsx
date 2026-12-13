import { useEvent, eventCommunity } from "@/lib/EventContext";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, CalendarClock, Info, MapPin, QrCode, ShieldCheck } from "lucide-react";
import { Image } from "@/components/ui/image";
import { getCatalog } from "@/lib/api/core";
import { campaignForArtist } from "@/lib/catalog";
import { deadlineLabel, formatDate, pct } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_site/artists/$artistId")({
  loader: () => getCatalog(),
  head: ({ params, loaderData }) => {
    const artist = (loaderData?.artists ?? []).find((a) => a.id === params.artistId);
    return { meta: [{ title: `${artist?.name ?? "Artist"} — FANVAULT` }] };
  },
  component: ArtistDetailPage,
});

function ArtistDetailPage() {
  const { artistId } = useParams({ from: "/_site/artists/$artistId" });
  const catalog = Route.useLoaderData();
  const artist = (catalog?.artists ?? []).find((a) => a.id === artistId);
  const { activeEventId } = useEvent(catalog.events);
  const campaign = campaignForArtist(catalog, artistId, activeEventId);
  const event = (catalog?.events ?? []).find((e) => e.id === campaign?.event_id);

  if (!artist || !campaign) {
    return (
      <div className="px-5 py-24 text-center">
        <p className="fv-display text-[28px] text-chalk">Artist not found</p>
        <p className="mt-2 text-[12px] text-muted-foreground">Choose an artist with a campaign for this event.</p>
        <Link
          to="/artists"
          className="mt-5 inline-block rounded-full bg-lime px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.14em] text-ink"
        >
          Back to artists
        </Link>
      </div>
    );
  }

  const over = campaign.approved > campaign.capacity;
  const used = pct(campaign.approved, campaign.capacity);
  const categories = campaign.allowed_categories?.length ? campaign.allowed_categories : [];

  return (
    <div>
      <div className="relative h-[430px]">
        <Image
          src={artist.image}
          alt={artist.name}
          className="absolute inset-0 h-full w-full object-cover"
          fittingType="fill"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-ink/75 via-ink/30 to-ink" />
        <Link
          to="/artists"
          className="fv-tap absolute left-4 top-4 grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-ink/60 text-chalk backdrop-blur"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>

        <div className="absolute inset-x-0 bottom-0 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-white/15 bg-ink/60 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-white/75 backdrop-blur">
              {artist.country === "RO" ? "Romanian artist" : "International artist"}
            </span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em]",
                campaign.campaign_status === "open" ? "bg-lime text-ink" : "bg-ink/80 text-white/60",
              )}
            >
              {campaign.campaign_status === "open" ? "Submissions open" : "Closed"}
            </span>
          </div>
          <h1 className="fv-display mt-3 text-[52px] leading-[0.82] text-chalk">{artist.name}</h1>
          {campaign.demo && <p className="fv-kicker text-lime">Demo campaign · Fictional lineup</p>}
          <p className="mt-2 flex flex-wrap items-center gap-3 text-[10.5px] uppercase tracking-[0.14em] text-white/60">
            <span>{artist.genre}</span>
            <span className="flex items-center gap-1">
              <MapPin className="h-3 w-3" /> {event?.short_name}
            </span>
          </p>
        </div>
      </div>

      <div className="px-5 pt-5">
        <p className="text-[12.5px] leading-relaxed text-white/60">{artist.description}</p>

        <div className="mt-5 rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-end justify-between">
            <div>
              <p className="fv-kicker text-muted-foreground">Approved / capacity</p>
              <p className="fv-display mt-1 text-[40px] leading-none text-chalk">
                {campaign.approved}
                <span className="text-[20px] text-muted-foreground"> / {campaign.capacity}</span>
              </p>
            </div>
            <p
              className={cn("text-[11px] font-bold uppercase tracking-[0.12em]", over ? "text-warn" : "text-lime")}
            >
              {over ? "Raffle likely" : "Capacity available"}
            </p>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className={cn("h-full rounded-full", over ? "bg-warn" : "bg-lime")}
              style={{ width: `${Math.max(4, used)}%` }}
            />
          </div>
          <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-white/50">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lime/70" />
            {over
              ? "High demand. A random raffle will select eligible participants when the campaign closes."
              : "All approved creations can be accepted if capacity remains available at the deadline."}
          </p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-line bg-surface p-3">
            <p className="text-[9px] uppercase tracking-[0.14em] text-muted-foreground">Submissions close</p>
            <p className="mt-1 text-[12px] font-semibold text-chalk">{formatDate(campaign.submission_deadline)}</p>
            <p className="text-[10px] text-lime">{deadlineLabel(campaign.submission_deadline)}</p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-3">
            <p className="text-[9px] uppercase tracking-[0.14em] text-muted-foreground">Deposit deadline</p>
            <p className="mt-1 text-[12px] font-semibold text-chalk">{formatDate(campaign.deposit_deadline)}</p>
            <p className="text-[10px] text-muted-foreground">At the FANVAULT desk</p>
          </div>
        </div>

        <div className="mt-5">
          <p className="fv-kicker text-lime">Accepted categories</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {categories.map((category) => (
              <span
                key={category}
                className="rounded-full border border-line bg-surface px-2.5 py-1 text-[10.5px] text-white/70"
              >
                {category}
              </span>
            ))}
            {categories.length === 0 && (
              <span className="text-[11px] text-muted-foreground">No categories published yet.</span>
            )}
          </div>
        </div>

        <div className="mt-5 rounded-2xl border border-line bg-surface p-4">
          <p className="fv-kicker text-lime">Artist restrictions</p>
          <p className="mt-2.5 text-[11.5px] leading-relaxed text-white/55">
            {campaign.rules ||
              "Flat, paper-based creations only. No electronics, food, liquids, sharp objects or sealed packages."}
          </p>
          <ul className="mt-2.5 space-y-1.5 text-[11.5px] leading-relaxed text-white/45">
            <li>• One eligible submission per fan for this campaign.</li>
            <li>• Every object is inspected in the open by staff before deposit.</li>
          </ul>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-line bg-surface p-3">
            <CalendarClock className="h-3.5 w-3.5 text-lime" />
            <p className="mt-2 text-[9px] uppercase tracking-[0.14em] text-muted-foreground">Selection</p>
            <p className="mt-0.5 text-[11.5px] font-semibold text-chalk">{formatDate(campaign.selection_date)}</p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-3">
            <ShieldCheck className="h-3.5 w-3.5 text-lime" />
            <p className="mt-2 text-[9px] uppercase tracking-[0.14em] text-muted-foreground">Verification</p>
            <p className="mt-0.5 text-[11.5px] font-semibold text-chalk">4 layers, staff-run</p>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2.5">
          <QrCode className="h-4 w-4 shrink-0 text-lime" />
          <p className="text-[10.5px] leading-relaxed text-white/50">
            Selected fans receive one single-use QR pass. Physical inspection happens before the pass opens
            anything.
          </p>
        </div>
      </div>

      <div className="sticky bottom-24 mt-6 px-5 pb-4">
        {campaign.campaign_status === "open" ? (
          <Link
            to="/create"
            search={{ artist: artist.id }}
            className="fv-tap flex h-[54px] w-full items-center justify-between rounded-xl bg-lime px-5 text-[12px] font-bold uppercase tracking-[0.16em] text-ink shadow-[0_16px_40px_-16px_rgba(196,255,0,0.8)]"
          >
            Create for this artist
            <ArrowRight className="h-4 w-4" strokeWidth={2.8} />
          </Link>
        ) : (
          <p className="rounded-xl bg-surface p-4 text-sm">
            {campaign.campaign_status === "upcoming" ? "Coming soon" : "Submissions closed"}
          </p>
        )}
      </div>
    </div>
  );
}
