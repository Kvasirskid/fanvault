import { cn } from "@/lib/utils";

export default function StatTile({ label, value, tone = "default", hint }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3.5">
      <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p
        className={cn(
          "fv-display mt-1.5 text-[30px] leading-none",
          tone === "lime" && "text-lime",
          tone === "warn" && "text-warn",
          tone === "err" && "text-err",
          tone === "ok" && "text-ok",
          tone === "default" && "text-chalk",
        )}
      >
        {value}
      </p>
      {hint && <p className="mt-1 text-[10px] text-white/35">{hint}</p>}
    </div>
  );
}