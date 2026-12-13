import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { HeartHandshake, Loader2, Star } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminShell";
import StatusPill from "@/components/app/StatusPill";
import { artistConfirmReceipt, getArtistPortal, setArtistParticipation } from "@/lib/api/ops";
import { formatDate, pct } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/portal")({
  loader: () => getArtistPortal(),
  head: () => ({ meta: [{ title: "Artist portal — FANVAULT" }] }),
  component: ArtistPortal,
});

function ArtistPortal() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const toggle = useServerFn(setArtistParticipation);
  const confirm = useServerFn(artistConfirmReceipt);

  const toggleMutation = useMutation({
    mutationFn: (payload) => toggle({ data: payload }),
    onSuccess: () => router.invalidate(),
  });
  const confirmMutation = useMutation({
    mutationFn: (submission_id) => confirm({ data: { submission_id } }),
    onSuccess: () => router.invalidate(),
  });

  if (!data?.artist) {
    return (
      <div>
        <AdminPageHeader kicker="Artist manager" title="ARTIST PORTAL" />
        <div className="rounded-2xl border border-line bg-surface px-6 py-14 text-center">
          <Star className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="fv-display mt-3 text-[22px] text-chalk">No artist linked</p>
          <p className="mx-auto mt-2 max-w-[420px] text-[11.5px] leading-relaxed text-muted-foreground">
            This portal is for artist managers. Ask an organiser to link your account to an artist
            before you can manage gift submissions.
          </p>
        </div>
      </div>
    );
  }

  const { artist, campaign, items } = data;
  const approved = items.filter((item) => item.status !== "ACCESS_AUTHORIZED").length;

  return (
    <div>
      <AdminPageHeader
        kicker="Artist manager"
        title={artist.name.toUpperCase()}
        description="Enable or pause gift submissions, review the capacity you agreed to, and confirm receipt of creations that staff have cleared."
        actions={
          <button
            onClick={() =>
              toggleMutation.mutate({ artist_id: artist.id, enabled: !artist.participation_enabled })
            }
            className={cn(
              "fv-tap rounded-full px-4 py-2 text-[10px] font-bold uppercase tracking-[0.14em]",
              artist.participation_enabled ? "border border-line text-chalk" : "bg-lime text-ink",
            )}
          >
            {artist.participation_enabled ? "Pause gifts" : "Enable gifts"}
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Metric label="Capacity" value={campaign?.capacity ?? "—"} />
        <Metric label="Cleared creations" value={approved} tone="lime" />
        <Metric label="Delivered" value={items.filter((i) => i.status === "DELIVERED").length} tone="ok" />
        <Metric
          label="Campaign closes"
          value={campaign ? formatDate(campaign.submission_deadline, { year: undefined }) : "—"}
        />
      </div>

      {campaign && (
        <div className="mt-3 rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <p className="fv-kicker text-lime">Campaign status</p>
            <span className="rounded-full border border-line px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
              {campaign.campaign_status}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-lime"
              style={{ width: `${Math.max(3, pct(campaign.approved_count ?? 0, campaign.capacity))}%` }}
            />
          </div>
          <p className="mt-2 text-[10.5px] text-muted-foreground">
            {campaign.approved_count ?? 0} approved entries · {campaign.capacity} slots agreed
          </p>
        </div>
      )}

      <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="border-b border-line px-4 py-3">
          <p className="fv-kicker text-lime">Cleared creations</p>
        </div>
        <div className="divide-y divide-line/70">
          {items.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-semibold text-chalk">{item.title}</p>
                <p className="text-[10px] text-white/40">
                  {item.category} · {item.dimensions || "no size recorded"}
                </p>
              </div>
              <StatusPill status={item.status} />
              {["DEPOSITED", "FINAL_SECURITY_REVIEW"].includes(item.status) ? (
                <button
                  onClick={() => confirmMutation.mutate(item.id)}
                  disabled={confirmMutation.isPending}
                  className="fv-tap flex items-center gap-1.5 rounded-lg border border-lime/40 bg-lime/10 px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.12em] text-lime disabled:opacity-50"
                >
                  {confirmMutation.isPending ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <HeartHandshake className="h-3 w-3" />
                  )}
                  Confirm receipt
                </button>
              ) : null}
            </div>
          ))}
          {items.length === 0 && (
            <p className="px-4 py-8 text-[11.5px] text-muted-foreground">
              No cleared creations yet. Fans only appear here after staff clearance.
            </p>
          )}
        </div>
      </div>

      {(confirmMutation.error || toggleMutation.error) && (
        <p className="mt-4 rounded-xl border border-err/40 bg-err/10 px-3 py-2 text-[11.5px] text-err">
          {(confirmMutation.error || toggleMutation.error)?.message}
        </p>
      )}

      <p className="mt-4 text-[10px] leading-relaxed text-white/30">
        Artist managers never see private messages or personal contact details. Unverified objects are
        never listed here.
      </p>
    </div>
  );
}

function Metric({ label, value, tone }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <p className="text-[8.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p
        className={cn(
          "fv-display mt-1 text-[24px] leading-none",
          tone === "lime" ? "text-lime" : tone === "ok" ? "text-ok" : "text-chalk",
        )}
      >
        {value}
      </p>
    </div>
  );
}