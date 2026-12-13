import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { ArrowUpRight, Dices, Loader2, Ticket, Users } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminShell";
import { closeCampaign, getAdminOverview, getRaffle, promoteWaitlist } from "@/lib/api/ops";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authed/admin/raffle")({
  loader: async () => {
    const overview = await getAdminOverview();
    const raffles = await Promise.all(
      overview.campaigns.map((campaign) =>
        getRaffle({ data: { campaign_id: campaign.id } }).then((result) => ({
          campaign_id: campaign.id,
          ...result,
        })),
      ),
    );
    return { overview, raffles };
  },
  head: () => ({ meta: [{ title: "Raffle — FANVAULT staff" }] }),
  component: RafflePage,
});

function RafflePage() {
  const { overview, raffles } = Route.useLoaderData();
  const router = useRouter();
  const [busy, setBusy] = useState(null);

  const runSelection = useServerFn(closeCampaign);
  const promote = useServerFn(promoteWaitlist);

  const runMutation = useMutation({
    mutationFn: (campaign_id) => runSelection({ data: { campaign_id } }),
    onMutate: (id) => setBusy(id),
    onSettled: () => setBusy(null),
    onSuccess: () => router.invalidate(),
  });

  const promoteMutation = useMutation({
    mutationFn: (campaign_id) => promote({ data: { campaign_id } }),
    onMutate: (id) => setBusy(id),
    onSettled: () => setBusy(null),
    onSuccess: () => router.invalidate(),
  });

  return (
    <div>
      <AdminPageHeader
        kicker="Fair capacity selection"
        title="RAFFLE CONTROL"
        description="Close a campaign to run the selection once. Approved entries under capacity are all accepted; above capacity, a cryptographic shuffle draws exactly the artist's capacity and orders a waiting list."
      />

      <div className="space-y-4">
        {overview.campaigns.map((campaign) => {
          const raffleData = raffles.find((r) => r.campaign_id === campaign.id);
          const raffle = raffleData?.raffle ?? null;
          const over = campaign.approved > campaign.capacity;
          const mode = over ? "raffle" : "automatic";
          const waitingActive = (raffleData?.waiting ?? []).filter((s) => s.status === "WAITLISTED");

          return (
            <section key={campaign.id} className="rounded-2xl border border-line bg-surface">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3.5">
                <div>
                  <p className="fv-display text-[24px] leading-none text-chalk">{campaign.artist_name}</p>
                  <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                    {campaign.event_name} · closes {formatDate(campaign.submission_deadline)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.12em]",
                      raffle
                        ? "border-cosmic/40 bg-cosmic/15 text-[#b39dff]"
                        : "border-lime/40 bg-lime/10 text-lime",
                    )}
                  >
                    {raffle ? "Selection complete" : "Awaiting selection"}
                  </span>
                </div>
              </div>

              <div className="grid gap-4 p-4 lg:grid-cols-[1fr_1.2fr]">
                <div>
                  <div className="grid grid-cols-3 gap-2">
                    <Metric label="Approved" value={campaign.approved} />
                    <Metric label="Capacity" value={campaign.capacity} />
                    <Metric label="Selected" value={campaign.selected} />
                  </div>

                  <div className="mt-3 rounded-xl border border-line bg-ink/50 p-3">
                    <p className="text-[8.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                      Predicted outcome
                    </p>
                    <p className="mt-1 flex items-center gap-2 text-[11.5px] font-semibold text-chalk">
                      {over ? <Dices className="h-3.5 w-3.5 text-cosmic" /> : <Users className="h-3.5 w-3.5 text-lime" />}
                      {over
                        ? `Raffle — ${campaign.capacity} of ${campaign.approved} entries drawn`
                        : "All approved entries accepted — no raffle"}
                    </p>
                    <p className="mt-1.5 text-[10.5px] leading-relaxed text-white/40">
                      {over
                        ? `${campaign.approved - campaign.capacity} entries will form a randomised waiting list.`
                        : "Approved entries fit inside capacity, so every eligible fan gets access."}
                    </p>
                  </div>

                  {!raffle && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <button
                          disabled={busy === campaign.id || campaign.approved === 0}
                          className="fv-tap mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-lime px-4 py-3 text-[10.5px] font-bold uppercase tracking-[0.14em] text-ink disabled:opacity-40"
                        >
                          {busy === campaign.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Dices className="h-3.5 w-3.5" />
                          )}
                          Run selection now
                        </button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className="border-line bg-elevated">
                        <AlertDialogHeader>
                          <AlertDialogTitle className="text-chalk">
                            Run the selection for {campaign.artist_name}?
                          </AlertDialogTitle>
                          <AlertDialogDescription className="text-[12px] leading-relaxed text-muted-foreground">
                            This closes the campaign, creates the audit record and issues single-use
                            access passes. It cannot be re-run. Mode:{" "}
                            <strong className="text-chalk">{mode}</strong>.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel className="border-line bg-surface text-chalk">Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => runMutation.mutate(campaign.id)}
                            className="bg-lime text-ink hover:bg-lime/90"
                          >
                            Run selection
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>

                <div className="rounded-xl border border-line bg-ink/40 p-3">
                  {raffle ? (
                    <>
                      <div className="flex items-center justify-between">
                        <p className="text-[8.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                          Audit record
                        </p>
                        <span className="text-[9px] uppercase tracking-[0.1em] text-white/30">
                          {formatDateTime(raffle.executed_at)}
                        </span>
                      </div>
                      <dl className="mt-2 grid grid-cols-2 gap-1.5 text-[10.5px]">
                        <Row label="Mode" value={raffle.mode} />
                        <Row label="Eligible" value={raffle.eligible_count} />
                        <Row label="Capacity" value={raffle.capacity} />
                        <Row label="By" value={raffle.executed_by} />
                        <Row label="Seed" value={raffle.audit_seed?.slice(0, 12)} />
                        <Row label="Waitlist" value={raffle.waiting_list?.length ?? 0} />
                      </dl>

                      <div className="mt-2.5 max-h-40 space-y-1 overflow-y-auto pr-1">
                        {(raffleData?.selected ?? []).map((submission, index) => (
                          <div key={submission.id} className="flex items-center gap-2 rounded-lg bg-white/[0.03] px-2 py-1.5">
                            <span className="w-4 text-[9px] tabular-nums text-lime">{index + 1}</span>
                            <span className="min-w-0 flex-1 truncate text-[10.5px] text-chalk">
                              {submission.title}
                            </span>
                            <span className="truncate text-[9px] text-white/35">{submission.user_name}</span>
                          </div>
                        ))}
                        {(raffleData?.waiting ?? []).map((submission, index) => (
                          <div key={submission.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5">
                            <span className="w-4 text-[9px] tabular-nums text-white/30">{index + 1}</span>
                            <span className="min-w-0 flex-1 truncate text-[10.5px] text-white/45">
                              {submission.title}
                            </span>
                            <span className="text-[9px] uppercase tracking-[0.1em] text-white/25">
                              {submission.status}
                            </span>
                          </div>
                        ))}
                      </div>

                      {waitingActive.length > 0 && (
                        <button
                          onClick={() => promoteMutation.mutate(campaign.id)}
                          disabled={busy === campaign.id}
                          className="fv-tap mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-[9.5px] font-bold uppercase tracking-[0.12em] text-warn disabled:opacity-50"
                        >
                          <Ticket className="h-3 w-3" />
                          Promote next from waiting list ({waitingActive.length})
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="flex h-full flex-col justify-center py-6 text-center">
                      <Dices className="mx-auto h-5 w-5 text-white/20" />
                      <p className="mt-2 text-[11px] text-muted-foreground">
                        No selection has run for this campaign yet.
                      </p>
                      <p className="mt-1 text-[10px] text-white/30">
                        Selection is free and cannot be influenced by purchases or followers.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {(runMutation.error || promoteMutation.error) && (
        <p className="mt-4 rounded-xl border border-err/40 bg-err/10 px-3 py-2 text-[11.5px] text-err">
          {(runMutation.error || promoteMutation.error)?.message}
        </p>
      )}

      <p className="mt-6 flex items-start gap-2 text-[10px] leading-relaxed text-white/30">
        <ArrowUpRight className="mt-0.5 h-3 w-3 shrink-0" />
        Selection runs server-side with the platform CSPRNG. The audit record stores the eligible
        count, capacity, selected ids, waiting-list order and a random seed for later verification.
      </p>
    </div>
  );
}

function Metric({ label, value }) {
  return (
    <div className="rounded-lg border border-line bg-ink/40 px-2.5 py-2">
      <p className="text-[8px] uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p className="fv-display mt-0.5 text-[22px] leading-none text-chalk">{value}</p>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="truncate text-right font-semibold text-chalk">{value}</dd>
    </div>
  );
}