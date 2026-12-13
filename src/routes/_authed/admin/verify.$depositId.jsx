import { useState } from "react";
import { createFileRoute, Link, useParams, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Check, Loader2, X } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminShell";
import { getDepositDetail, recordClearance } from "@/lib/api/ops";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/verify/$depositId")({
  loader: ({ params }) => getDepositDetail({ data: { deposit_id: params.depositId } }),
  head: () => ({ meta: [{ title: "Verification — FANVAULT staff" }] }),
  component: VerifyPage,
});

const RESULT_META = {
  consistent: { label: "Consistent with reference", tone: "border-ok/40 bg-ok/10 text-ok" },
  manual_review: { label: "Requires manual review", tone: "border-warn/40 bg-warn/10 text-warn" },
  failed: { label: "Verification failed", tone: "border-err/40 bg-err/10 text-err" },
};

function VerifyPage() {
  const { depositId } = useParams({ from: "/_authed/admin/verify/$depositId" });
  const data = Route.useLoaderData();
  const router = useRouter();
  const [notes, setNotes] = useState("");

  const clearance = useServerFn(recordClearance);
  const mutation = useMutation({
    mutationFn: (result) =>
      clearance({
        data: {
          submission_id: data.submission.id,
          clearance_type: "final_clearance",
          result,
          notes: notes || undefined,
        },
      }),
    onSuccess: () => router.invalidate(),
  });

  const meta = RESULT_META[data.deposit.verification_status] ?? RESULT_META.manual_review;

  return (
    <div>
      <AdminPageHeader
        kicker="Object verification"
        title="REFERENCE VS DEPOSIT"
        description={`Deposit ${depositId.slice(0, 8)} · ${formatDateTime(data.deposit.deposited_at)}`}
        actions={
          <Link
            to="/admin/security"
            className="fv-tap flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground hover:text-chalk"
          >
            <ArrowLeft className="h-3 w-3" /> Security desk
          </Link>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {[
          { label: "Approved reference", src: data.reference_image },
          { label: "Locker deposit capture", src: data.deposited_image },
        ].map((panel) => (
          <div key={panel.label} className="overflow-hidden rounded-2xl border border-line bg-surface">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                {panel.label}
              </p>
            </div>
            <div className="aspect-[4/3] bg-ink">
              {panel.src ? (
                <img src={panel.src} alt={panel.label} className="h-full w-full object-contain" />
              ) : (
                <div className="grid h-full place-items-center text-[11px] text-muted-foreground">
                  No image
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <section className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <p className="fv-kicker text-lime">Consistency report</p>
            <span className={cn("rounded-full border px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.12em]", meta.tone)}>
              {meta.label}
            </span>
          </div>

          <dl className="mt-3 space-y-2 text-[11.5px]">
            <Row label="Submission" value={data.submission?.title ?? "—"} />
            <Row label="Artist" value={data.submission?.artist_name ?? "—"} />
            <Row label="Fan" value={data.submission?.user_name ?? "—"} />
            <Row label="Compartment" value={`#${data.compartment?.compartment_number ?? "—"}`} />
            <Row label="Locker" value={data.locker?.name ?? "—"} />
            {data.deposit.similarity_score != null && <Row label="Visual similarity" value={`${data.deposit.similarity_score}%`} />}
            <Row label="Method" value={data.deposit.similarity_method || "Average hash (aHash 8×8, Hamming)"} />
            <Row label="Category match" value={data.deposit.category_match ? "Yes" : "No"} />
            <Row
              label="Reference weight"
              value={data.deposit.reference_weight != null ? `${data.deposit.reference_weight} g` : "not recorded"}
            />
            <Row
              label="Deposited weight"
              value={data.deposit.deposited_weight != null ? `${data.deposit.deposited_weight} g` : "not recorded"}
            />
            <Row label="Door closed" value={data.deposit.door_closed ? "Confirmed" : "Not confirmed"} />
          </dl>

          {data.deposit.verification_notes && (
            <p className="mt-3 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[11px] leading-relaxed text-warn">
              {data.deposit.verification_notes}
            </p>
          )}

          <p className="mt-3 flex items-start gap-2 border-t border-line pt-3 text-[10px] leading-relaxed text-white/35">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
            Visual and weight consistency do not establish physical safety. A similarity score never
            approves or rejects an object on its own.
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-surface p-4">
          <p className="fv-kicker text-lime">Final clearance</p>
          <p className="mt-1.5 text-[11px] leading-relaxed text-white/45">
            Approving marks the creation as delivered to the artist and notifies the fan. Holding keeps
            the object in the compartment for manual review; the compartment is never reopened
            automatically.
          </p>

          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={3}
            maxLength={600}
            placeholder="Clearance notes"
            className="mt-3 w-full resize-none rounded-lg border border-line bg-ink px-3 py-2 text-[11.5px] text-chalk placeholder:text-muted-foreground focus:border-lime/40 focus:outline-none"
          />

          <div className="mt-3 space-y-2">
            <button
              onClick={() => mutation.mutate("approved")}
              disabled={mutation.isPending}
              className="fv-tap flex w-full items-center justify-center gap-2 rounded-lg bg-lime px-3 py-2.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-ink disabled:opacity-50"
            >
              {mutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              Approve final clearance
            </button>
            <button
              onClick={() => mutation.mutate("rejected")}
              disabled={mutation.isPending}
              className="fv-tap flex w-full items-center justify-center gap-2 rounded-lg border border-err/40 bg-err/10 px-3 py-2.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-err disabled:opacity-50"
            >
              <X className="h-3.5 w-3.5" /> Hold for review
            </button>
          </div>

          {mutation.error && (
            <p className="mt-2 rounded-lg border border-err/40 bg-err/10 px-3 py-2 text-[11px] text-err">
              {mutation.error.message}
            </p>
          )}
          {mutation.isSuccess && (
            <p className="mt-2 rounded-lg border border-ok/40 bg-ok/10 px-3 py-2 text-[11px] text-ok">
              Clearance recorded.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-semibold text-chalk">{value}</dd>
    </div>
  );
}
