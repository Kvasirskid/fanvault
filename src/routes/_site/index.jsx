import { useEvent, eventCommunity } from "@/lib/EventContext";
import { useLang } from "@/lib/i18n";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Heart, Lock, MapPin, QrCode, Sparkles, Users } from "lucide-react";
import MediaImage from "@/components/app/MediaImage";
import TopBar from "@/components/app/TopBar";
import SectionHeading from "@/components/app/SectionHeading";
import Hero from "@/components/home/Hero";
import CampaignCard from "@/components/home/CampaignCard";
import HowItWorks from "@/components/home/HowItWorks";
import SecurityBand from "@/components/home/SecurityBand";
import ArtistCard from "@/components/artist/ArtistCard";
import { getCatalog } from "@/lib/api/core";
import { getCommunity } from "@/lib/api/community";
import { campaignsForEvent, homeSponsor } from "@/lib/catalog";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/_site/")({
  loader: async () => {
    const [catalog, community] = await Promise.all([
      getCatalog(),
      getCommunity().catch(() => ({ artworks: [], polls: [], artists: [] })),
    ]);
    return { catalog, community };
  },
  head: () => ({
    meta: [
      { title: "FANVAULT — Made by fans. Delivered to artists." },
      {
        name: "description",
        content:
          "Submit a handmade creation, get approved, and unlock a supervised FANVAULT locker at the festival.",
      },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  const { catalog, community: allCommunity } = Route.useLoaderData();
  const events = catalog?.events ?? [];
  const { activeEventId, selectEvent: setEventId, event } = useEvent(events);

  const { lang } = useLang();
  const community = eventCommunity(allCommunity, activeEventId);
  const campaigns = campaignsForEvent(catalog, activeEventId);
  const openCampaigns = campaigns.filter((c) => c.campaign_status === "open");
  const totalSlots = campaigns.reduce((sum, c) => sum + (c.capacity ?? 0), 0);
  const approved = campaigns.reduce((sum, c) => sum + (c.approved ?? 0), 0);
  const nextDeadline = openCampaigns
    .map((c) => c.submission_deadline)
    .filter(Boolean)
    .sort((a, b) => new Date(a) - new Date(b))[0];
  const featured = campaigns.filter((c) => c.artist && c.campaign_status === "open").slice(0, 6);
  const sponsor = homeSponsor(catalog);

  return (
    <div>
      <TopBar events={events} eventId={activeEventId} onEventChange={setEventId} />
      <Hero event={event} open={openCampaigns.length > 0} />
      <section className="px-5 pb-6">
        <p className="fv-kicker text-lime">{event.name} · Concept</p>
        <p className="mt-2 text-sm leading-relaxed text-white/70">{event.description[lang]}</p>
        {catalog.unavailable && <p role="alert">Catalog offline. Showing demo campaigns.</p>}
      </section>

      <div className="grid grid-cols-3 divide-x divide-line border-y border-line bg-surface/60">
        {[
          { icon: Users, value: openCampaigns.length, label: "Open campaigns" },
          { icon: Sparkles, value: approved, label: "Approved creations" },
          { icon: QrCode, value: totalSlots, label: "Artist slots" },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="px-3 py-4 text-center">
              <Icon className="mx-auto h-3.5 w-3.5 text-lime/70" strokeWidth={2} />
              <p className="fv-display mt-1.5 text-[26px] leading-none text-chalk">{stat.value}</p>
              <p className="mt-1 text-[9px] uppercase tracking-[0.12em] text-muted-foreground">{stat.label}</p>
            </div>
          );
        })}
      </div>

      <section className="pt-8">
        <SectionHeading
          kicker={nextDeadline ? `Next deadline · ${formatDate(nextDeadline)}` : "Artist campaigns"}
          title={campaigns.some((c) => c.demo) ? "Campaigns · Demo included" : "Live campaigns"}
          action="All artists"
          to="/artists"
        />
        <div className="no-scrollbar mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1">
          {campaigns.map((campaign) => (
            <div key={campaign.id} className="snap-start">
              <CampaignCard campaign={campaign} artist={campaign.artist} />
            </div>
          ))}
          {campaigns.length === 0 && (
            <p className="rounded-2xl border border-line bg-surface p-5 text-[12px] leading-relaxed text-muted-foreground">
              No campaigns are open for this event yet. Check back when the organiser publishes the artist list.
            </p>
          )}
        </div>
      </section>

      <section className="pt-9">
        <SectionHeading kicker="Featured" title="Artists taking gifts" action="See all" to="/artists" />
        <div className="no-scrollbar mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1">
          {featured.map((campaign) => (
            <div key={campaign.id} className="snap-start">
              <ArtistCard artist={campaign.artist} campaign={campaign} variant="rail" />
            </div>
          ))}
          {featured.length === 0 && (
            <p className="px-1 text-[12px] text-muted-foreground">Artists appear here once published.</p>
          )}
        </div>
      </section>

      {community.artworks.length > 0 && (
        <section className="pt-9">
          <SectionHeading kicker="Free fan vote" title="Community Choice" action="Vote" to="/community" />
          <div className="no-scrollbar mt-4 flex gap-3 overflow-x-auto px-5 pb-1">
            {community.artworks.slice(0, 8).map((artwork) => (
              <Link
                key={artwork.id}
                to="/community"
                search={{ art: artwork.id }}
                className="fv-tap relative block w-[152px] shrink-0 overflow-hidden rounded-2xl border border-line bg-surface"
              >
                <div className="relative h-[190px]">
                  <MediaImage
                    src={artwork.image}
                    alt={artwork.title}
                    className="h-full w-full object-cover"
                    fittingType="fill"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/20 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-2.5">
                    <p className="line-clamp-2 text-[11px] font-semibold leading-snug text-chalk">
                      {artwork.title}
                    </p>
                    <p className="mt-1 flex items-center gap-1 text-[9px] uppercase tracking-[0.1em] text-lime/70">
                      <Heart className="h-3 w-3" /> {artwork.likes} {lang==="ro"?"aprecieri":"likes"}
                    </p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="px-5 pt-9">
        <div className="grid grid-cols-2 gap-2.5">
          <Link
            to="/vaultmap"
            className="fv-tap relative overflow-hidden rounded-2xl border border-lime/30 bg-[linear-gradient(150deg,rgba(196,255,0,0.12),rgba(8,9,12,0))] p-3.5"
          >
            <MapPin className="h-4 w-4 text-lime" />
            <p className="fv-display mt-2 text-[20px] leading-none text-chalk">VAULT MAP</p>
            <p className="mt-1 text-[9.5px] uppercase tracking-[0.1em] text-white/45">Find your station</p>
          </Link>
          <Link
            to="/community"
            className="fv-tap relative overflow-hidden rounded-2xl border border-cosmic/40 bg-[linear-gradient(150deg,rgba(113,60,255,0.18),rgba(8,9,12,0))] p-3.5"
          >
            <Sparkles className="h-4 w-4 text-[#b39dff]" />
            <p className="fv-display mt-2 text-[20px] leading-none text-chalk">POLLS</p>
            <p className="mt-1 text-[9.5px] uppercase tracking-[0.1em] text-white/45">
              {community.polls.filter((poll) => poll.status === "published").length} open now
            </p>
          </Link>
        </div>
      </section>

      <section className="px-5 pt-9">
        <div className="relative overflow-hidden rounded-2xl border border-line bg-[linear-gradient(135deg,rgba(113,60,255,0.18),rgba(54,92,255,0.10)_45%,rgba(196,255,0,0.08))] p-4">
          <div className="flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 text-lime" />
            <p className="fv-kicker text-lime">How selection works</p>
          </div>
          <p className="mt-2.5 text-[12.5px] leading-relaxed text-white/70">
            Every artist sets a maximum number of creations. If approved submissions stay under capacity, everyone
            gets in. If demand is higher, a free random raffle selects the participants — no purchases, no extra
            chances.
          </p>
          <Link
            to="/artists"
            className="fv-tap mt-3.5 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-lime"
          >
            Check artist capacity <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>

      <section className="pt-10">
        <SectionHeading kicker="Four steps" title="How it works" />
        <HowItWorks />
      </section>

      <SecurityBand />

      <section className="px-5 pb-10">
        <div className="flex items-center justify-between rounded-2xl border border-dashed border-line bg-surface/50 px-4 py-3.5">
          <div>
            <p className="fv-kicker text-muted-foreground">Sponsor placement</p>
            <p className="mt-1 text-[12px] font-semibold uppercase tracking-[0.12em] text-chalk">
              FANVAULT — powered by <span className="text-lime">{sponsor?.name ?? "your brand"}</span>
            </p>
          </div>
          <span className="rounded-full border border-line px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
            {sponsor ? "Partner" : "Available"}
          </span>
        </div>
      </section>

      <footer className="border-t border-line px-5 pb-8 pt-7">
        <p className="fv-display text-[22px] leading-none text-chalk">
          Made by fans. <span className="text-lime">Delivered to artists.</span>
        </p>
        <p className="mt-3 text-[10.5px] leading-relaxed text-white/35">
          FANVAULT is an independent concept product. Demo artists are fictional and no festival partnership is
          implied. Not a certified physical security screening device.
        </p>
      </footer>
    </div>
  );
}
