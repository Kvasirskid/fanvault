import { EVENTS, demoCampaigns, eventRows } from "./events.ts";
import { SAMPLE_ARTISTS } from "./sample.js";
export function normalizeCampaign(campaign, artists = []) {
  if (!campaign?.id || !campaign.artist_id) return null;
  const artist = artists.find((a) => a.id === campaign.artist_id) ?? null;
  return {
    ...campaign,
    campaign_status:
      campaign.campaign_status === "open" && !isOpen(campaign) ? "closed" : campaign.campaign_status,
    approved: campaign.approved_count ?? 0,
    artist,
    artist_name: campaign.artist_name || artist?.name || "Artist",
  };
}

export function campaignsForEvent(catalog, eventId) {
  return (catalog?.campaigns ?? [])
    .filter((campaign) => campaign && (!eventId || campaign.event_id === eventId))
    .map((campaign) => normalizeCampaign(campaign, catalog?.artists ?? []))
    .filter((c) => c?.artist && c.artist.participation_enabled !== false);
}

export function campaignForArtist(catalog, artistId, eventId) {
  const campaign = campaignsForEvent(catalog, eventId)
    .filter((c) => c.artist_id === artistId)
    .sort((a, b) => Number(isOpen(b)) - Number(isOpen(a)))[0];
  return campaign ? normalizeCampaign(campaign, catalog?.artists ?? []) : null;
}

export function homeSponsor(catalog) {
  return (catalog?.sponsors ?? []).find((s) => s.placement === "home" && s.active !== false) ?? null;
}
export function isOpen(c, now = Date.now()) {
  return Boolean(
    c?.id &&
    c.artist_id &&
    c.event_id &&
    c.campaign_status === "open" &&
    c.capacity > 0 &&
    (!c.submission_deadline || Date.parse(c.submission_deadline) > now) &&
    (!c.deposit_deadline || Date.parse(c.deposit_deadline) > now),
  );
}

export function buildCatalog(rows = [], artists = [], campaigns = [], sponsors = []) {
  const events = eventRows(rows.filter((r) => r.active !== false));
  const roster = [...artists];
  const demo = SAMPLE_ARTISTS.map((sample) => {
    const found = roster.find((a) => a.id === sample.id || a.name === sample.name);
    if (found) return found;
    roster.push({ ...sample, demo: true });
    return sample;
  });
  const result = campaigns
    .map((c) =>
      c?.rules?.startsWith("Demo campaign")
        ? { ...c, demo: true, campaign_status: c.campaign_status === "draft" ? "upcoming" : c.campaign_status }
        : c,
    )
    .filter((c) => c?.id && events.some((e) => e.id === c.event_id) && roster.some((a) => a.id === c.artist_id));
  for (const e of EVENTS) {
    const event = events.find((row) => row.stable_id === e.id);
    for (const c of demoCampaigns(e, demo, event.id)) {
      c.virtual = true;
      if (!result.some((r) => r.artist_id === c.artist_id && r.event_id === event.id)) result.push(c);
    }
  }
  return { events, artists: roster, campaigns: result, sponsors };
}
