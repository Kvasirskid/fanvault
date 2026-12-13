import { CalendarDays, ShieldCheck, Ticket } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";

const STATUS_STYLES = {
  verified: "border-lime/50 bg-lime/15 text-lime",
  pending_manual: "border-warn/40 bg-warn/15 text-warn",
  rejected: "border-err/40 bg-err/15 text-err",
  revoked: "border-white/20 bg-white/10 text-white/60",
  duplicate: "border-cosmic/60 bg-cosmic/20 text-[#c9b8ff]",
};

export function PassStatusPill({ status, label, className }) {
  return (
    <span
      className={cn(
        "rounded-full border px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.12em]",
        STATUS_STYLES[status] ?? STATUS_STYLES.revoked,
        className,
      )}
    >
      {label}
    </span>
  );
}

export default function FestivalPassCard({ pass, event, onClick, className }) {
  const cosmic = /nibiru/i.test(pass.event_name ?? event?.name ?? "");
  const eligible = pass.status === "verified";

  return (
    <button
      onClick={onClick}
      className={cn(
        "fv-tap relative w-full overflow-hidden rounded-3xl border p-4 text-left animate-fv-rise",
        cosmic ? "border-cosmic/40 bg-[#160733]" : "border-lime/25 bg-[#0B0B0C]",
        className,
      )}
    >
      <div
        className={cn(
          "pointer-events-none absolute inset-0",
          cosmic
            ? "bg-[radial-gradient(circle_at_82%_18%,rgba(54,92,255,0.45),transparent_58%)]"
            : "bg-[radial-gradient(circle_at_85%_12%,rgba(196,255,0,0.28),transparent_55%)]",
        )}
      />
      {cosmic ? (
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full border border-electric/30" />
      ) : (
        <div className="pointer-events-none absolute inset-0 fv-grid-lines opacity-40" />
      )}
      <div className="pointer-events-none absolute inset-0 fv-ticket-shine" />

      <div className="relative flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className={cn("fv-kicker", cosmic ? "text-[#9FB4FF]" : "text-lime")}>
            {event?.tag || (cosmic ? "NIBIRU" : "BEACH, PLEASE!")}
          </p>
          <p className="fv-display mt-1 text-2xl leading-none text-chalk">{pass.event_name}</p>
        </div>
        <PassStatusPill status={pass.status} label={pass.status.replace("_", " ")} />
      </div>

      <div className="relative mt-4 flex items-end justify-between gap-3">
        <div>
          <p className="text-[8.5px] font-bold uppercase tracking-[0.16em] text-white/40">Ticket</p>
          <p className="mt-0.5 font-mono text-[13px] tracking-[0.18em] text-chalk">{pass.code_masked}</p>
          {pass.ticket_type && (
            <p className="mt-1 text-[10px] uppercase tracking-[0.1em] text-white/50">{pass.ticket_type}</p>
          )}
        </div>
        <div className="text-right">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.1em]",
              eligible ? "border-lime/40 text-lime" : "border-white/15 text-white/45",
            )}
          >
            <ShieldCheck className="h-2.5 w-2.5" /> {eligible ? "Eligible" : "Not eligible"}
          </span>
        </div>
      </div>

      <div className="relative mt-3 flex items-center justify-between border-t border-white/10 pt-2 text-[9px] uppercase tracking-[0.1em] text-white/40">
        <span className="flex items-center gap-1">
          <Ticket className="h-2.5 w-2.5" /> {pass.method}
        </span>
        <span className="flex items-center gap-1">
          <CalendarDays className="h-2.5 w-2.5" />
          {pass.verified_at ? formatDate(pass.verified_at) : formatDate(pass.created_date)}
        </span>
      </div>
    </button>
  );
}