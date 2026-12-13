import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Check, Loader2, ShieldCheck, ShieldX, Ticket } from "lucide-react";
import { getTicketAdmin, resolveDuplicate, reviewTicket, revokeTicket } from "@/lib/api/tickets";
import { AdminPageHeader } from "@/components/admin/AdminShell";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/tickets")({
  loader: () => getTicketAdmin(),
  head: () => ({ meta: [{ title: "Festival tickets — FANVAULT staff" }] }),
  component: TicketsAdmin,
});

const TILES = [
  { key: "total", label: "Connected", tone: "text-chalk" },
  { key: "verified", label: "Verified", tone: "text-ok" },
  { key: "pending", label: "Pending review", tone: "text-warn" },
  { key: "rejected", label: "Rejected", tone: "text-err" },
  { key: "duplicates", label: "Duplicates", tone: "text-[#c9b8ff]" },
  { key: "revoked", label: "Revoked", tone: "text-white/50" },
];

function TicketsAdmin() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const review = useServerFn(reviewTicket);
  const resolve = useServerFn(resolveDuplicate);
  const revoke = useServerFn(revokeTicket);

  const [busy, setBusy] = useState("");
  const [reasons, setReasons] = useState({});

  const act = async (id, action) => {
    setBusy(id);
    try {
      await action();
      await router.invalidate();
    } finally {
      setBusy("");
    }
  };

  return (
    <div>
      <AdminPageHeader
        title="FESTIVAL TICKETS"
        description="Review connected festival passes, resolve duplicate registrations and revoke associations. A pass is eligibility for FANVAULT only — never festival admission."
        actions={
          <span
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.14em]",
              data.gcv.configured
                ? "border-ok/40 bg-ok/10 text-ok"
                : "border-warn/40 bg-warn/10 text-warn",
            )}
          >
            <ShieldCheck className="h-3 w-3" />
            {data.gcv.configured ? "OCR active" : "OCR manual"}
          </span>
        }
      />

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {TILES.map((tile) => (
          <div key={tile.key} className="rounded-2xl border border-line bg-surface p-3">
            <p className={cn("fv-display text-2xl leading-none", tile.tone)}>{data.counts[tile.key]}</p>
            <p className="mt-1 text-[8.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
              {tile.label}
            </p>
          </div>
        ))}
      </div>

      <section className="mt-4 rounded-2xl border border-line bg-surface">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <p className="fv-kicker text-lime">Pending manual verification</p>
          <span className="text-[9px] uppercase tracking-[0.1em] text-muted-foreground">
            {data.pending.length}
          </span>
        </div>
        <div className="divide-y divide-line/70">
          {data.pending.map((pass) => (
            <div key={pass.id} className="px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[11.5px] font-semibold text-chalk">
                    {pass.event_name} · {pass.user_name || "Fan"}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] tracking-[0.14em] text-white/50">
                    {pass.code_masked} · {pass.source} · {formatDateTime(pass.created_date)}
                  </p>
                  {pass.staff_note && (
                    <p className="mt-1 text-[10px] leading-relaxed text-white/40">{pass.staff_note}</p>
                  )}
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button
                    onClick={() =>
                      act(pass.id, () => review({ data: { pass_id: pass.id, decision: "verify" } }))
                    }
                    disabled={busy === pass.id}
                    className="fv-tap grid h-8 w-8 place-items-center rounded-full border border-ok/40 text-ok disabled:opacity-40"
                  >
                    {busy === pass.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    onClick={() =>
                      act(pass.id, () =>
                        review({
                          data: {
                            pass_id: pass.id,
                            decision: "reject",
                            reason: reasons[pass.id] || "Ticket could not be confirmed.",
                          },
                        }),
                      )
                    }
                    disabled={busy === pass.id}
                    className="fv-tap grid h-8 w-8 place-items-center rounded-full border border-err/40 text-err disabled:opacity-40"
                  >
                    <ShieldX className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <input
                value={reasons[pass.id] ?? ""}
                onChange={(event) => setReasons((prev) => ({ ...prev, [pass.id]: event.target.value }))}
                placeholder="Rejection reason (required to reject)"
                className="mt-2 w-full rounded-lg border border-line bg-ink px-2.5 py-1.5 text-[10.5px] text-chalk placeholder:text-white/25 focus:border-lime focus:outline-none"
              />
            </div>
          ))}
          {data.pending.length === 0 && (
            <p className="px-4 py-5 text-[11px] text-muted-foreground">No tickets awaiting review.</p>
          )}
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-line bg-surface">
        <div className="border-b border-line px-4 py-3">
          <p className="fv-kicker text-[#c9b8ff]">Duplicate registration attempts</p>
        </div>
        <div className="divide-y divide-line/70">
          {data.duplicates.map((pass) => (
            <div key={pass.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-[11px] text-chalk">
                  {pass.user_name || "Fan"} · {pass.event_name}
                </p>
                <p className="font-mono text-[10px] tracking-[0.14em] text-white/45">{pass.code_masked}</p>
                <p className="mt-0.5 text-[9.5px] text-white/35">{pass.rejection_reason}</p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                <button
                  onClick={() => act(pass.id, () => resolve({ data: { pass_id: pass.id, decision: "approve" } }))}
                  disabled={busy === pass.id}
                  className="fv-tap rounded-full border border-lime/40 px-2.5 py-1 text-[8.5px] font-bold uppercase tracking-[0.1em] text-lime disabled:opacity-40"
                >
                  Reassign
                </button>
                <button
                  onClick={() => act(pass.id, () => resolve({ data: { pass_id: pass.id, decision: "reject" } }))}
                  disabled={busy === pass.id}
                  className="fv-tap rounded-full border border-line px-2.5 py-1 text-[8.5px] font-bold uppercase tracking-[0.1em] text-white/50 disabled:opacity-40"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
          {data.duplicates.length === 0 && (
            <p className="px-4 py-5 text-[11px] text-muted-foreground">No duplicate attempts recorded.</p>
          )}
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-line bg-surface">
        <div className="border-b border-line px-4 py-3">
          <p className="fv-kicker text-lime">Recent passes</p>
        </div>
        <div className="divide-y divide-line/70">
          {data.recent.map((pass) => (
            <div key={pass.id} className="flex items-center gap-3 px-4 py-2.5">
              <Ticket className="h-3.5 w-3.5 shrink-0 text-white/30" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[10.5px] text-chalk">
                  {pass.event_name} · {pass.code_masked}
                </p>
                <p className="text-[9px] uppercase tracking-[0.1em] text-white/35">
                  {pass.status.replace("_", " ")} · {pass.method}
                </p>
              </div>
              {pass.status === "verified" && (
                <button
                  onClick={() =>
                    act(pass.id, () =>
                      revoke({ data: { pass_id: pass.id, reason: "Revoked from the admin console." } }),
                    )
                  }
                  disabled={busy === pass.id}
                  className="fv-tap rounded-full border border-line px-2 py-1 text-[8px] font-bold uppercase tracking-[0.1em] text-white/45 disabled:opacity-40"
                >
                  Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-line bg-surface p-4">
        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-chalk">
          Verification providers
        </p>
        <div className="mt-2 space-y-2">
          {Object.values(data.provider).map((provider) => (
            <div key={provider.id} className="rounded-xl border border-line/70 p-2.5">
              <div className="flex items-center justify-between">
                <p className="text-[10.5px] font-semibold text-chalk">{provider.label}</p>
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[8px] font-bold uppercase tracking-[0.1em]",
                    provider.available
                      ? "border-ok/40 bg-ok/10 text-ok"
                      : "border-warn/40 bg-warn/10 text-warn",
                  )}
                >
                  {provider.available ? "Active" : "No integration"}
                </span>
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-white/40">{provider.description}</p>
            </div>
          ))}
        </div>
        <p className="mt-2 flex items-start gap-1.5 text-[10px] leading-relaxed text-warn/80">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
          No official ticketing provider integration exists. Nothing here certifies festival entry.
        </p>
      </section>
    </div>
  );
}