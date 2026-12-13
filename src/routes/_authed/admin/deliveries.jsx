import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { Check, Loader2, PackageCheck } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminShell";
import StatusPill from "@/components/app/StatusPill";
import { confirmDelivery, listDeliveries } from "@/lib/api/ops";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authed/admin/deliveries")({
  loader: () => listDeliveries(),
  head: () => ({ meta: [{ title: "Deliveries — FANVAULT staff" }] }),
  component: DeliveriesPage,
});

function DeliveriesPage() {
  const groups = Route.useLoaderData() ?? [];
  const router = useRouter();
  const confirm = useServerFn(confirmDelivery);
  const mutation = useMutation({
    mutationFn: (submission_id) => confirm({ data: { submission_id } }),
    onSuccess: () => router.invalidate(),
  });

  return (
    <div>
      <AdminPageHeader
        kicker="Layer 4 · handover"
        title="DELIVERIES"
        description="Creations grouped by destination artist. Confirm delivery only after the object has physically been handed over and cleared."
      />

      {groups.length === 0 && (
        <div className="rounded-2xl border border-line bg-surface px-6 py-14 text-center">
          <PackageCheck className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="fv-display mt-3 text-[22px] text-chalk">No deliveries in progress</p>
          <p className="mt-1 text-[11.5px] text-muted-foreground">
            Selected creations appear here once their selection has run.
          </p>
        </div>
      )}

      <div className="space-y-4">
        {groups.map((group) => (
          <section key={group.artist_name} className="rounded-2xl border border-line bg-surface">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div>
                <p className="fv-display text-[24px] leading-none text-chalk">{group.artist_name}</p>
                <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {group.items.length} creations · {group.cleared} cleared
                </p>
              </div>
              <span className="rounded-full border border-line px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                Destination
              </span>
            </div>
            <div className="divide-y divide-line/70">
              {group.items.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-semibold text-chalk">{item.title}</p>
                    <p className="truncate text-[10px] text-white/40">
                      {item.user_name} · compartment{" "}
                      {item.deposit?.compartment_id ? item.deposit.compartment_id.slice(-4) : "—"} ·{" "}
                      {item.deposit ? formatDateTime(item.deposit.deposited_at) : "not deposited"}
                    </p>
                  </div>
                  <StatusPill status={item.status} />
                  {["DEPOSITED", "FINAL_SECURITY_REVIEW"].includes(item.status) ? (
                    <button
                      onClick={() => mutation.mutate(item.id)}
                      disabled={mutation.isPending}
                      className="fv-tap flex items-center gap-1.5 rounded-lg bg-lime px-3 py-2 text-[9.5px] font-bold uppercase tracking-[0.1em] text-ink disabled:opacity-50"
                    >
                      {mutation.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                      Confirm delivery
                    </button>
                  ) : (
                    <span className="text-[9.5px] uppercase tracking-[0.12em] text-white/25">
                      {item.status === "DELIVERED" ? "Complete" : "Awaiting deposit"}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>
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