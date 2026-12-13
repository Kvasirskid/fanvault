import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { Loader2, Plus, Save } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminShell";
import { getAdminOverview, saveArtist, saveCampaign, setArtistParticipation } from "@/lib/api/ops";
import { getCatalog } from "@/lib/api/core";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/artists")({
  loader: async () => {
    const [overview, catalog] = await Promise.all([getAdminOverview(), getCatalog()]);
    return { overview, catalog };
  },
  head: () => ({ meta: [{ title: "Artists — FANVAULT staff" }] }),
  component: ArtistsAdmin,
});

const toInput = (iso) => (iso ? new Date(iso).toISOString().slice(0, 16) : "");
const fromInput = (value) => (value ? new Date(`${value}:00Z`).toISOString() : null);

function ArtistsAdmin() {
  const { overview, catalog } = Route.useLoaderData();
  const router = useRouter();
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState(null);
  const [newArtist, setNewArtist] = useState({
    name: "",
    genre: "",
    country: "RO",
    image: "",
    description: "",
    event_id: catalog.events[0]?.id ?? "",
    capacity: 25,
  });

  const artistMutation = useServerFn(saveArtist);
  const campaignMutation = useServerFn(saveCampaign);
  const participationMutation = useServerFn(setArtistParticipation);

  const createArtist = useMutation({
    mutationFn: async () => {
      const artist = await artistMutation({ data: { ...newArtist, participation_enabled: true } });
      await campaignMutation({
        data: {
          artist_id: artist.id,
          event_id: newArtist.event_id,
          capacity: Number(newArtist.capacity),
          campaign_status: "open",
          allowed_categories: [
            "Drawing",
            "Illustration",
            "Poster",
            "Letter",
            "Photograph",
            "Handmade card",
            "Paper artwork",
          ],
        },
      });
      return artist;
    },
    onSuccess: () => {
      setCreating(false);
      setNewArtist({ ...newArtist, name: "", genre: "", image: "", description: "" });
      router.invalidate();
    },
  });

  const saveCampaignMutation = useMutation({
    mutationFn: (payload) => campaignMutation({ data: payload }),
    onSuccess: () => router.invalidate(),
  });

  const toggleParticipation = useMutation({
    mutationFn: (payload) => participationMutation({ data: payload }),
    onSuccess: () => router.invalidate(),
  });

  const rows = overview.artists.map((artist) => ({
    artist,
    campaign: overview.campaigns.find((c) => c.artist_id === artist.id) ?? null,
  }));

  const openRow = rows.find((row) => row.artist.id === openId);
  const campaignDraft = draft ?? (openRow?.campaign
    ? {
        id: openRow.campaign.id,
        capacity: openRow.campaign.capacity,
        submission_deadline: toInput(openRow.campaign.submission_deadline),
        deposit_deadline: toInput(openRow.campaign.deposit_deadline),
        selection_date: toInput(openRow.campaign.selection_date),
        campaign_status: openRow.campaign.campaign_status,
        rules: openRow.campaign.rules ?? "",
      }
    : null);

  return (
    <div>
      <AdminPageHeader
        kicker="Roster & capacity"
        title="ARTISTS"
        description="Capacity is a promise to the artist: the maximum number of creations they agreed to receive. Changing it does not affect an executed selection."
        actions={
          <button
            onClick={() => setCreating((value) => !value)}
            className="fv-tap flex items-center gap-2 rounded-full bg-lime px-4 py-2 text-[10.5px] font-bold uppercase tracking-[0.14em] text-ink"
          >
            <Plus className="h-3.5 w-3.5" /> Add artist
          </button>
        }
      />

      {creating && (
        <div className="mb-5 rounded-2xl border border-lime/30 bg-lime/[0.05] p-4">
          <p className="fv-kicker text-lime">New artist + campaign</p>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            <Input label="Name" value={newArtist.name} onChange={(v) => setNewArtist({ ...newArtist, name: v })} />
            <Input label="Genre" value={newArtist.genre} onChange={(v) => setNewArtist({ ...newArtist, genre: v })} />
            <Input label="Image URL" value={newArtist.image} onChange={(v) => setNewArtist({ ...newArtist, image: v })} />
            <label className="block">
              <span className="text-[8.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Event</span>
              <select
                value={newArtist.event_id}
                onChange={(event) => setNewArtist({ ...newArtist, event_id: event.target.value })}
                className="mt-1 h-10 w-full rounded-lg border border-line bg-ink px-2 text-[12px] text-chalk"
              >
                {catalog.events.map((event) => (
                  <option key={event.id} value={event.id}>
                    {event.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[8.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Country</span>
              <select
                value={newArtist.country}
                onChange={(event) => setNewArtist({ ...newArtist, country: event.target.value })}
                className="mt-1 h-10 w-full rounded-lg border border-line bg-ink px-2 text-[12px] text-chalk"
              >
                <option value="RO">Romanian</option>
                <option value="INTL">International</option>
              </select>
            </label>
            <Input
              label="Capacity"
              type="number"
              value={newArtist.capacity}
              onChange={(v) => setNewArtist({ ...newArtist, capacity: v })}
            />
            <label className="block sm:col-span-2 lg:col-span-3">
              <span className="text-[8.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Description</span>
              <textarea
                value={newArtist.description}
                onChange={(event) => setNewArtist({ ...newArtist, description: event.target.value })}
                rows={2}
                className="mt-1 w-full resize-none rounded-lg border border-line bg-ink px-2 py-2 text-[12px] text-chalk"
              />
            </label>
          </div>
          <button
            onClick={() => createArtist.mutate()}
            disabled={!newArtist.name || createArtist.isPending}
            className="fv-tap mt-3 flex items-center gap-2 rounded-full bg-lime px-4 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-ink disabled:opacity-40"
          >
            {createArtist.isPending && <Loader2 className="h-3 w-3 animate-spin" />} Create artist
          </button>
          {createArtist.error && (
            <p className="mt-2 text-[11px] text-err">{createArtist.error.message}</p>
          )}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="hidden grid-cols-[1.4fr_0.8fr_0.6fr_0.7fr_0.7fr_0.8fr] gap-3 border-b border-line px-4 py-2.5 text-[8.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground lg:grid">
          <span>Artist</span>
          <span>Genre</span>
          <span>Country</span>
          <span>Capacity</span>
          <span>Approved</span>
          <span>Submissions</span>
        </div>
        {rows.map(({ artist, campaign }) => (
          <div key={artist.id} className="border-b border-line/60 last:border-b-0">
            <button
              onClick={() => {
                setOpenId(openId === artist.id ? null : artist.id);
                setDraft(null);
              }}
              className="grid w-full grid-cols-2 items-center gap-3 px-4 py-3 text-left hover:bg-white/[0.02] lg:grid-cols-[1.4fr_0.8fr_0.6fr_0.7fr_0.7fr_0.8fr]"
            >
              <span className="truncate text-[12.5px] font-semibold text-chalk">{artist.name}</span>
              <span className="truncate text-[11px] text-muted-foreground">{artist.genre}</span>
              <span className="text-[11px] text-muted-foreground">{artist.country}</span>
              <span className="text-[11px] tabular-nums text-chalk">{campaign?.capacity ?? "—"}</span>
              <span className="text-[11px] tabular-nums text-lime">{campaign?.approved ?? 0}</span>
              <span
                className={cn(
                  "w-fit rounded-full border px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.12em]",
                  artist.participation_enabled
                    ? "border-ok/40 bg-ok/10 text-ok"
                    : "border-line bg-white/5 text-muted-foreground",
                )}
              >
                {artist.participation_enabled ? "Opted in" : "Opted out"}
              </span>
            </button>

            {openId === artist.id && (
              <div className="border-t border-line bg-ink/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                    Campaign settings · {campaign?.event_name || "no campaign"}
                  </p>
                  <button
                    onClick={() =>
                      toggleParticipation.mutate({
                        artist_id: artist.id,
                        enabled: !artist.participation_enabled,
                      })
                    }
                    className="fv-tap rounded-full border border-line px-3 py-1.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-chalk"
                  >
                    {artist.participation_enabled ? "Disable gifts" : "Enable gifts"}
                  </button>
                </div>

                {campaignDraft ? (
                  <>
                    <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                      <Input
                        label="Capacity"
                        type="number"
                        value={campaignDraft.capacity}
                        onChange={(v) => setDraft({ ...campaignDraft, capacity: v })}
                      />
                      <Input
                        label="Submissions close (UTC)"
                        type="datetime-local"
                        value={campaignDraft.submission_deadline}
                        onChange={(v) => setDraft({ ...campaignDraft, submission_deadline: v })}
                      />
                      <Input
                        label="Deposit deadline (UTC)"
                        type="datetime-local"
                        value={campaignDraft.deposit_deadline}
                        onChange={(v) => setDraft({ ...campaignDraft, deposit_deadline: v })}
                      />
                      <label className="block">
                        <span className="text-[8.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                          Status
                        </span>
                        <select
                          value={campaignDraft.campaign_status}
                          onChange={(event) => setDraft({ ...campaignDraft, campaign_status: event.target.value })}
                          className="mt-1 h-10 w-full rounded-lg border border-line bg-ink px-2 text-[12px] text-chalk"
                        >
                          <option value="draft">Draft</option>
                          <option value="open">Open</option>
                          <option value="closed">Closed</option>
                          <option value="raffled">Raffled</option>
                        </select>
                      </label>
                    </div>
                    <label className="mt-2.5 block">
                      <span className="text-[8.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                        Artist rules
                      </span>
                      <textarea
                        value={campaignDraft.rules}
                        onChange={(event) => setDraft({ ...campaignDraft, rules: event.target.value })}
                        rows={2}
                        className="mt-1 w-full resize-none rounded-lg border border-line bg-ink px-2 py-2 text-[12px] text-chalk"
                      />
                    </label>
                    <button
                      onClick={() =>
                        saveCampaignMutation.mutate({
                          id: campaignDraft.id,
                          artist_id: artist.id,
                          event_id: openRow.campaign.event_id,
                          capacity: Number(campaignDraft.capacity),
                          submission_deadline: fromInput(campaignDraft.submission_deadline),
                          deposit_deadline: fromInput(campaignDraft.deposit_deadline),
                          selection_date: openRow.campaign.selection_date,
                          campaign_status: campaignDraft.campaign_status,
                          rules: campaignDraft.rules,
                          allowed_categories: openRow.campaign.allowed_categories ?? [],
                        })
                      }
                      disabled={saveCampaignMutation.isPending}
                      className="fv-tap mt-3 flex items-center gap-2 rounded-full bg-lime px-4 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-ink"
                    >
                      {saveCampaignMutation.isPending ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Save className="h-3 w-3" />
                      )}
                      Save campaign
                    </button>
                  </>
                ) : (
                  <p className="mt-3 text-[11px] text-muted-foreground">
                    This artist has no campaign yet. Create one to accept submissions.
                  </p>
                )}
              </div>
            )}
          </div>
        ))}
        {rows.length === 0 && (
          <p className="px-4 py-8 text-[11.5px] text-muted-foreground">
            No artists yet. Load demo data from the overview or add an artist.
          </p>
        )}
      </div>

      {(saveCampaignMutation.error || toggleParticipation.error) && (
        <p className="mt-4 rounded-xl border border-err/40 bg-err/10 px-3 py-2 text-[11.5px] text-err">
          {(saveCampaignMutation.error || toggleParticipation.error)?.message}
        </p>
      )}
    </div>
  );
}

function Input({ label, value, onChange, type = "text" }) {
  return (
    <label className="block">
      <span className="text-[8.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{label}</span>
      <input
        type={type}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 h-10 w-full rounded-lg border border-line bg-ink px-2 text-[12px] text-chalk focus:border-lime/40 focus:outline-none"
      />
    </label>
  );
}