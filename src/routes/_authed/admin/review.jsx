import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { Check, Flag, ImagePlus, Loader2, X } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminShell";
import StatusPill from "@/components/app/StatusPill";
import { listReviewQueue, reviewSubmission } from "@/lib/api/ops";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/review")({
  loader: () => listReviewQueue(),
  head: () => ({ meta: [{ title: "Review queue — FANVAULT staff" }] }),
  component: ReviewQueue,
});

function ReviewQueue() {
  const items = Route.useLoaderData() ?? [];
  const router = useRouter();
  const [reasons, setReasons] = useState({});
  const [busyId, setBusyId] = useState(null);

  const review = useServerFn(reviewSubmission);
  const mutation = useMutation({
    mutationFn: (payload) => review({ data: payload }),
    onMutate: (payload) => setBusyId(payload.id),
    onSettled: () => setBusyId(null),
    onSuccess: () => router.invalidate(),
  });

  const act = (id, action) => mutation.mutate({ id, action, reason: reasons[id] || undefined });

  return (
    <div>
      <AdminPageHeader
        kicker="Layer 1 · digital screening"
        title="REVIEW QUEUE"
        description="Every submission is checked by a person. Approving adds the entry to the artist's eligible pool; it does not grant locker access."
        actions={
          <span className="rounded-full border border-line bg-surface px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
            {items.length} waiting
          </span>
        }
      />

      {items.length === 0 && (
        <div className="rounded-2xl border border-line bg-surface px-6 py-14 text-center">
          <p className="fv-display text-[24px] text-chalk">Queue is clear</p>
          <p className="mt-2 text-[11.5px] text-muted-foreground">
            New submissions appear here the moment a fan submits.
          </p>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        {items.map((item) => (
          <article key={item.id} className="overflow-hidden rounded-2xl border border-line bg-surface">
            <div className="flex gap-2 overflow-x-auto border-b border-line bg-ink/40 p-2 no-scrollbar">
              {(item.signed_images ?? []).map((src, index) => (
                <img
                  key={`${item.id}-${index}`}
                  src={src}
                  alt={`${item.title} ${index + 1}`}
                  className="h-32 w-32 shrink-0 rounded-lg object-cover"
                />
              ))}
              {(item.signed_images ?? []).length === 0 && (
                <div className="grid h-32 w-full place-items-center text-[11px] text-muted-foreground">
                  No image available
                </div>
              )}
            </div>

            <div className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="fv-display text-[22px] leading-none text-chalk">{item.title}</p>
                  <p className="mt-1 truncate text-[10.5px] uppercase tracking-[0.12em] text-lime/80">
                    {item.artist_name} · {item.user_name}
                  </p>
                </div>
                <StatusPill status={item.status} />
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                <Field label="Category" value={item.category} />
                <Field label="Submitted" value={formatDate(item.created_date)} />
                <Field label="Materials" value={item.materials || "—"} />
                <Field label="Dimensions" value={item.dimensions || "—"} />
              </dl>

              {item.description && (
                <p className="mt-2.5 text-[11px] leading-relaxed text-white/50">{item.description}</p>
              )}

              <div className="mt-3 rounded-xl border border-line bg-ink/50 p-2.5">
                <p className="text-[8.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  Preliminary check
                </p>
                <p className="mt-1 text-[11px] font-semibold text-chalk">
                  {(item.analysis_result?.verdict ?? "not run").replaceAll("_", " ")}
                  {item.analysis_result?.demo_mode ? " · demo mode" : ""}
                </p>
                {item.analysis_result?.reasons?.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-[10px] leading-relaxed text-white/40">
                    {item.analysis_result.reasons.map((reason) => (
                      <li key={reason}>• {reason}</li>
                    ))}
                  </ul>
                )}
              </div>

              <textarea
                value={reasons[item.id] ?? ""}
                onChange={(event) => setReasons({ ...reasons, [item.id]: event.target.value })}
                rows={2}
                maxLength={500}
                placeholder="Reason for rejection or request (shown to the fan)"
                className="mt-3 w-full resize-none rounded-lg border border-line bg-ink px-3 py-2 text-[11px] text-chalk placeholder:text-muted-foreground focus:border-lime/40 focus:outline-none"
              />

              <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <button
                  onClick={() => act(item.id, "approve")}
                  disabled={busyId === item.id}
                  className="fv-tap flex items-center justify-center gap-1.5 rounded-lg bg-lime px-2 py-2.5 text-[9.5px] font-bold uppercase tracking-[0.1em] text-ink disabled:opacity-50"
                >
                  {busyId === item.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                  Approve
                </button>
                <button
                  onClick={() => act(item.id, "request_photos")}
                  disabled={busyId === item.id}
                  className="fv-tap flex items-center justify-center gap-1.5 rounded-lg border border-warn/40 bg-warn/10 px-2 py-2.5 text-[9.5px] font-bold uppercase tracking-[0.1em] text-warn disabled:opacity-50"
                >
                  <ImagePlus className="h-3 w-3" /> Photos
                </button>
                <button
                  onClick={() => act(item.id, "flag")}
                  disabled={busyId === item.id}
                  className="fv-tap flex items-center justify-center gap-1.5 rounded-lg border border-cosmic/40 bg-cosmic/10 px-2 py-2.5 text-[9.5px] font-bold uppercase tracking-[0.1em] text-[#b39dff] disabled:opacity-50"
                >
                  <Flag className="h-3 w-3" /> Flag
                </button>
                <button
                  onClick={() => act(item.id, "reject")}
                  disabled={busyId === item.id}
                  className="fv-tap flex items-center justify-center gap-1.5 rounded-lg border border-err/40 bg-err/10 px-2 py-2.5 text-[9.5px] font-bold uppercase tracking-[0.1em] text-err disabled:opacity-50"
                >
                  <X className="h-3 w-3" /> Reject
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {mutation.error && (
        <p className="mt-4 rounded-xl border border-err/40 bg-err/10 px-3 py-2 text-[11.5px] text-err">
          {mutation.error.message}
        </p>
      )}
    </div>
  );
}

function Field({ label, value }) {
  return (
    <div>
      <dt className="text-[8.5px] uppercase tracking-[0.12em] text-muted-foreground">{label}</dt>
      <dd className={cn("mt-0.5 font-semibold text-chalk")}>{value}</dd>
    </div>
  );
}