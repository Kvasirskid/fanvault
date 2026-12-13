import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, ArrowUpRight, Database, Loader2, Radio } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminShell";
import StatTile from "@/components/admin/StatTile";
import { getAdminOverview } from "@/lib/api/ops";
import { seedDemoData } from "@/lib/api/seed";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/")({
  loader: () => getAdminOverview(),
  head: () => ({ meta: [{ title: "Overview — FANVAULT staff" }] }),
  component: AdminOverview,
});

function AdminOverview() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const seed = useServerFn(seedDemoData);
  const seedMutation = useMutation({
    mutationFn: () => seed(),
    onSuccess: () => router.invalidate(),
  });

  const { counts, compartments, campaigns, system, recentAudit, lockers } = data;

  return (
    <div>
      <AdminPageHeader
        kicker="Operations"
        title="FANVAULT CONTROL"
        description="Live view of submissions, selection capacity, locker occupancy and hardware health."
        actions={
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "rounded-full border px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.14em]",
                system.demo_mode ? "border-warn/40 bg-warn/10 text-warn" : "border-ok/40 bg-ok/10 text-ok",
              )}
            >
              {system.demo_mode ? "Demo mode" : "Vision service live"}
            </span>
            <span className="rounded-full border border-line bg-surface px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              {lockers.length} locker{lockers.length === 1 ? "" : "s"}
            </span>
          </div>
        }
      />

      {(counts.total === 0 || !campaigns.some((c) => c.demo || c.rules?.startsWith("Demo campaign"))) && (
        <div className="mb-6 rounded-2xl border border-lime/30 bg-lime/[0.06] p-5">
          <div className="flex items-start gap-3">
            <Database className="mt-0.5 h-5 w-5 text-lime" />
            <div className="flex-1">
              <p className="text-[13px] font-semibold text-chalk">Festival demo setup</p>
              <p className="mt-1 max-w-[560px] text-[11.5px] leading-relaxed text-white/55">
                Add missing concept events, fictional campaigns and eight demo locker stations. Existing campaigns
                are preserved.
              </p>
              <button
                onClick={() => seedMutation.mutate()}
                disabled={seedMutation.isPending}
                className="fv-tap mt-3 flex items-center gap-2 rounded-full bg-lime px-4 py-2 text-[10.5px] font-bold uppercase tracking-[0.14em] text-ink"
              >
                {seedMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {seedMutation.isPending ? "Loading…" : "Load demo data"}
              </button>
              {seedMutation.isSuccess && <p className="text-xs text-lime">Demo setup complete</p>}
              {seedMutation.error && <p className="mt-2 text-[11px] text-err">{seedMutation.error.message}</p>}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-8">
        <StatTile label="Submissions" value={counts.total} />
        <StatTile label="Approved" value={counts.approved} tone="ok" />
        <StatTile label="Pending review" value={counts.pending} tone="warn" />
        <StatTile label="Rejected" value={counts.rejected} tone="err" />
        <StatTile label="Selected" value={counts.selected} tone="lime" />
        <StatTile label="Waitlisted" value={counts.waitlisted} />
        <StatTile label="Deposited" value={counts.deposited} />
        <StatTile label="Delivered" value={counts.delivered} tone="ok" />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Free compartments" value={compartments.available} tone="ok" />
        <StatTile label="Reserved" value={compartments.reserved} tone="lime" />
        <StatTile label="Occupied" value={compartments.occupied} />
        <StatTile label="Manual review" value={compartments.manual_review} tone="warn" />
        <StatTile label="Out of service" value={compartments.out_of_service} tone="err" />
        <StatTile label="Flagged deposits" value={counts.flagged} tone="err" />
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <section className="rounded-2xl border border-line bg-surface">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="fv-kicker text-lime">Campaigns</p>
            <Link
              to="/admin/raffle"
              className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground hover:text-lime"
            >
              Manage selection
            </Link>
          </div>
          <div className="divide-y divide-line/70">
            {campaigns.map((campaign) => (
              <div key={campaign.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-semibold text-chalk">{campaign.artist_name}</p>
                  <p className="truncate text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                    {campaign.event_name} · closes {formatDate(campaign.submission_deadline)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[12px] font-semibold tabular-nums text-chalk">
                    {campaign.approved} / {campaign.capacity}
                  </p>
                  <p className="text-[9px] uppercase tracking-[0.1em] text-muted-foreground">
                    {campaign.selected} selected
                  </p>
                </div>
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.12em]",
                    campaign.campaign_status === "open" && "border-lime/40 bg-lime/10 text-lime",
                    campaign.campaign_status === "closed" && "border-warn/40 bg-warn/10 text-warn",
                    campaign.campaign_status === "raffled" && "border-cosmic/40 bg-cosmic/15 text-[#b39dff]",
                    campaign.campaign_status === "draft" && "border-line bg-white/5 text-muted-foreground",
                  )}
                >
                  {campaign.campaign_status}
                </span>
              </div>
            ))}
            {campaigns.length === 0 && (
              <p className="px-4 py-6 text-[11.5px] text-muted-foreground">No campaigns yet.</p>
            )}
          </div>
        </section>

        <div className="space-y-4">
          <section className="rounded-2xl border border-line bg-surface p-4">
            <p className="fv-kicker text-lime">Hardware</p>
            <div className="mt-2.5 space-y-2">
              {lockers.map((locker) => (
                <div key={locker.id} className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[11.5px] font-semibold text-chalk">{locker.name}</p>
                    <p className="truncate text-[9.5px] uppercase tracking-[0.1em] text-muted-foreground">
                      {locker.device_id} · {locker.mode} mode
                    </p>
                  </div>
                  <span
                    className={cn(
                      "flex items-center gap-1 rounded-full border px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.12em]",
                      locker.connection_status === "online"
                        ? "border-ok/40 bg-ok/10 text-ok"
                        : "border-err/40 bg-err/10 text-err",
                    )}
                  >
                    <Radio className="h-2.5 w-2.5" /> {locker.connection_status}
                  </span>
                </div>
              ))}
              {lockers.length === 0 && <p className="text-[11px] text-muted-foreground">No locker registered.</p>}
            </div>
          </section>

          {system.demo_mode && (
            <div className="rounded-2xl border border-warn/30 bg-warn/[0.07] p-4">
              <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.12em] text-warn">
                <AlertTriangle className="h-3.5 w-3.5" /> No vision service configured
              </p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-warn/80">
                Submissions go straight to manual review. Add a service URL in the Vision Engine (or set
                CV_SERVICE_URL) to enable automatic object, OCR and artist detection.
              </p>
            </div>
          )}
        </div>
      </div>

      <section className="mt-4 rounded-2xl border border-line bg-surface">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <p className="fv-kicker text-lime">Audit log</p>
          <Link
            to="/admin/security"
            className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground hover:text-lime"
          >
            Full log <ArrowUpRight className="ml-1 inline h-3 w-3" />
          </Link>
        </div>
        <div className="divide-y divide-line/70">
          {recentAudit.map((entry) => (
            <div key={entry.id} className="flex items-start gap-3 px-4 py-2.5">
              <span
                className={cn(
                  "mt-1 h-1.5 w-1.5 shrink-0 rounded-full",
                  entry.severity === "critical" && "bg-err",
                  entry.severity === "warning" && "bg-warn",
                  (!entry.severity || entry.severity === "info") && "bg-lime",
                )}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11.5px] font-semibold text-chalk">
                  {entry.action.replaceAll("_", " ")}
                </p>
                <p className="truncate text-[10px] text-muted-foreground">
                  {entry.actor_name} · {entry.entity_type} {entry.entity_id?.slice(0, 6)}
                </p>
              </div>
              <span className="shrink-0 text-[9.5px] tabular-nums text-white/30">
                {formatDate(entry.created_date)}
              </span>
            </div>
          ))}
          {recentAudit.length === 0 && (
            <p className="px-4 py-6 text-[11.5px] text-muted-foreground">No activity recorded yet.</p>
          )}
        </div>
      </section>
    </div>
  );
}
