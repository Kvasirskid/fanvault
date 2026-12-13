import { useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { Check, ChevronRight, Loader2, ShieldAlert, X } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminShell";
import { listSecurity, recordClearance } from "@/lib/api/ops";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/security")({
  loader: () => listSecurity(),
  head: () => ({ meta: [{ title: "Security — FANVAULT staff" }] }),
  component: SecurityPage,
});

function SecurityPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const [weights, setWeights] = useState({});
  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState(null);

  const clearance = useServerFn(recordClearance);
  const mutation = useMutation({
    mutationFn: (payload) => clearance({ data: payload }),
    onMutate: (payload) => setBusy(payload.submission_id),
    onSettled: () => setBusy(null),
    onSuccess: () => router.invalidate(),
  });

  const act = (submission_id, clearance_type, result) =>
    mutation.mutate({
      submission_id,
      clearance_type,
      result,
      notes: notes[submission_id] || undefined,
      reference_weight: weights[submission_id] ? Number(weights[submission_id]) : undefined,
    });

  return (
    <div>
      <AdminPageHeader
        kicker="Layers 2 and 4"
        title="SECURITY DESK"
        description="Physical inspection activates a pass. Final clearance is the only step that can mark a creation delivered. No automated score ever replaces these decisions."
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface">
          <Header title="Pending physical inspection" count={data.pending_inspection.length} tone="warn" />
          <div className="divide-y divide-line/70">
            {data.pending_inspection.map((submission) => (
              <div key={submission.id} className="p-4">
                <p className="text-[12.5px] font-semibold text-chalk">{submission.title}</p>
                <p className="text-[10px] uppercase tracking-[0.1em] text-lime/80">
                  {submission.artist_name} · {submission.user_name}
                </p>
                <div className="mt-2 flex gap-2">
                  <input
                    value={weights[submission.id] ?? ""}
                    onChange={(event) => setWeights({ ...weights, [submission.id]: event.target.value })}
                    placeholder="Reference weight (g)"
                    inputMode="decimal"
                    className="h-8 w-32 rounded-lg border border-line bg-ink px-2 text-[11px] text-chalk placeholder:text-muted-foreground"
                  />
                  <input
                    value={notes[submission.id] ?? ""}
                    onChange={(event) => setNotes({ ...notes, [submission.id]: event.target.value })}
                    placeholder="Inspection notes"
                    className="h-8 flex-1 rounded-lg border border-line bg-ink px-2 text-[11px] text-chalk placeholder:text-muted-foreground"
                  />
                </div>
                <div className="mt-2 flex gap-2">
                  <button
                    onClick={() => act(submission.id, "physical_inspection", "approved")}
                    disabled={busy === submission.id}
                    className="fv-tap flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-lime px-3 py-2 text-[9.5px] font-bold uppercase tracking-[0.1em] text-ink disabled:opacity-50"
                  >
                    {busy === submission.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                    Activate pass
                  </button>
                  <button
                    onClick={() => act(submission.id, "physical_inspection", "rejected")}
                    disabled={busy === submission.id}
                    className="fv-tap flex items-center justify-center gap-1.5 rounded-lg border border-err/40 bg-err/10 px-3 py-2 text-[9.5px] font-bold uppercase tracking-[0.1em] text-err disabled:opacity-50"
                  >
                    <X className="h-3 w-3" /> Refuse
                  </button>
                </div>
              </div>
            ))}
            {data.pending_inspection.length === 0 && <Empty text="No fan is waiting at the desk." />}
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-surface">
          <Header title="Pending final clearance" count={data.pending_final.length} tone="lime" />
          <div className="divide-y divide-line/70">
            {data.pending_final.map((submission) => (
              <div key={submission.id} className="p-4">
                <p className="text-[12.5px] font-semibold text-chalk">{submission.title}</p>
                <p className="text-[10px] uppercase tracking-[0.1em] text-lime/80">
                  {submission.artist_name} · {submission.status.replaceAll("_", " ")}
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    onClick={() => act(submission.id, "final_clearance", "approved")}
                    disabled={busy === submission.id}
                    className="fv-tap flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-lime px-3 py-2 text-[9.5px] font-bold uppercase tracking-[0.1em] text-ink disabled:opacity-50"
                  >
                    <Check className="h-3 w-3" /> Clear for delivery
                  </button>
                  <button
                    onClick={() => act(submission.id, "final_clearance", "rejected")}
                    disabled={busy === submission.id}
                    className="fv-tap flex items-center justify-center gap-1.5 rounded-lg border border-err/40 bg-err/10 px-3 py-2 text-[9.5px] font-bold uppercase tracking-[0.1em] text-err disabled:opacity-50"
                  >
                    <X className="h-3 w-3" /> Hold
                  </button>
                </div>
              </div>
            ))}
            {data.pending_final.length === 0 && <Empty text="Nothing waiting for final clearance." />}
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-surface">
          <Header title="Flagged deposits" count={data.flagged.length} tone="err" />
          <div className="divide-y divide-line/70">
            {data.flagged.map((deposit) => (
              <Link
                key={deposit.id}
                to="/admin/verify/$depositId"
                params={{ depositId: deposit.id }}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/[0.02]"
              >
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-semibold text-chalk">
                    {deposit.submission?.title ?? "Unknown creation"}
                  </p>
                  <p className="text-[10px] text-white/40">
                    {deposit.verification_status.replaceAll("_", " ")} · {deposit.similarity_score == null ? deposit.similarity_method : deposit.similarity_score+"% match"}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            ))}
            {data.flagged.length === 0 && <Empty text="No deposit is flagged." />}
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-surface">
          <Header title="Access anomalies" count={data.failed_access.length + data.expired_passes.length} tone="warn" />
          <div className="divide-y divide-line/70">
            {data.failed_access.map((entry) => (
              <div key={entry.id} className="px-4 py-2.5">
                <p className="text-[11px] font-semibold text-err">Denied attempt</p>
                <p className="text-[10px] text-white/40">
                  {entry.details} · {formatDateTime(entry.created_date)}
                </p>
              </div>
            ))}
            {data.expired_passes.map((pass) => (
              <div key={pass.id} className="px-4 py-2.5">
                <p className="text-[11px] font-semibold text-warn">Expired pass</p>
                <p className="text-[10px] text-white/40">
                  {pass.submission_id.slice(0, 8)} · expired {formatDateTime(pass.expires_at)}
                </p>
              </div>
            ))}
            {data.failed_access.length + data.expired_passes.length === 0 && (
              <Empty text="No anomalies recorded." />
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-surface xl:col-span-2">
          <Header title="Audit log" count={data.audit.length} tone="lime" />
          <div className="max-h-[420px] divide-y divide-line/70 overflow-y-auto">
            {data.audit.map((entry) => (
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
                  <p className="truncate text-[10px] text-white/40">
                    {entry.actor_name} · {entry.entity_type} · {entry.details}
                  </p>
                </div>
                <span className="shrink-0 text-[9px] tabular-nums text-white/25">
                  {formatDateTime(entry.created_date)}
                </span>
              </div>
            ))}
            {data.audit.length === 0 && <Empty text="No audit entries yet." />}
          </div>
        </section>
      </div>

      {mutation.error && (
        <p className="mt-4 rounded-xl border border-err/40 bg-err/10 px-3 py-2 text-[11.5px] text-err">
          {mutation.error.message}
        </p>
      )}

      <p className="mt-5 flex items-start gap-2 text-[10px] leading-relaxed text-white/30">
        <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0" />
        If a serious security concern is reported, halt the affected workflow and follow the festival's
        established emergency procedures. FANVAULT is not a certified screening device.
      </p>
    </div>
  );
}

function Header({ title, count, tone }) {
  return (
    <div className="flex items-center justify-between border-b border-line px-4 py-3">
      <p className="fv-kicker text-lime">{title}</p>
      <span
        className={cn(
          "rounded-full border px-2 py-0.5 text-[9px] font-bold tabular-nums",
          tone === "err" && "border-err/40 bg-err/10 text-err",
          tone === "warn" && "border-warn/40 bg-warn/10 text-warn",
          tone === "lime" && "border-lime/40 bg-lime/10 text-lime",
        )}
      >
        {count}
      </span>
    </div>
  );
}

function Empty({ text }) {
  return <p className="px-4 py-6 text-[11px] text-muted-foreground">{text}</p>;
}
