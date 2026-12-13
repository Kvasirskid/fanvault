import { motion } from "framer-motion";
import { QrCode, Radio } from "lucide-react";
import { cn } from "@/lib/utils";

const TONE = {
  available: { dot: "bg-lime", ring: "border-lime/40", text: "text-lime", label: "Free" },
  reserved: { dot: "bg-cosmic", ring: "border-cosmic/50", text: "text-[#b39dff]", label: "Reserved" },
  occupied: { dot: "bg-cosmic", ring: "border-cosmic/60", text: "text-[#b39dff]", label: "Occupied" },
  manual_review: { dot: "bg-warn", ring: "border-warn/50", text: "text-warn", label: "Review" },
  out_of_service: { dot: "bg-err", ring: "border-err/50", text: "text-err", label: "Service" },
  offline: { dot: "bg-white/30", ring: "border-white/15", text: "text-white/40", label: "Offline" },
};

export default function LockerCompartments({ locker, compartments, myNumber, openNumber, compact }) {
  const offline = locker?.connection_status === "offline";

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-[linear-gradient(180deg,#15181d,#0b0d10)] p-3">
      <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
        <p className="fv-display text-[15px] leading-none text-chalk">{locker?.name ?? "FANVAULT"}</p>
        <span className="flex items-center gap-1 text-[8.5px] font-bold uppercase tracking-[0.14em] text-white/45">
          <Radio className={cn("h-2.5 w-2.5", offline ? "text-err" : "text-lime")} />
          {offline ? "Offline" : "Online"}
        </span>
      </div>

      <div className={cn("mt-3 grid gap-1.5", compact ? "grid-cols-4" : "grid-cols-4")}>
        {compartments.map((cell) => {
          const tone = TONE[cell.status] ?? TONE.offline;
          const mine = myNumber === cell.number;
          const opening = openNumber === cell.number;
          return (
            <motion.div
              key={cell.id}
              animate={opening ? { rotateY: -58, x: -6 } : { rotateY: 0, x: 0 }}
              transition={{ duration: 0.55, ease: [0.2, 0.8, 0.2, 1] }}
              style={{ transformOrigin: "left center", perspective: 600 }}
              className={cn(
                "relative flex h-16 flex-col justify-between rounded-lg border bg-ink/70 p-1.5",
                tone.ring,
                mine && "shadow-[0_0_0_1.5px_rgba(196,255,0,0.9),0_0_18px_-4px_rgba(196,255,0,0.8)]",
                offline && "opacity-60",
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-bold tabular-nums text-white/55">
                  {String(cell.number).padStart(2, "0")}
                </span>
                <span className={cn("h-1.5 w-1.5 rounded-full", tone.dot)} />
              </div>
              <span className={cn("text-[8px] font-bold uppercase tracking-[0.08em]", tone.text)}>
                {tone.label}
              </span>
              {mine && (
                <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 rounded-full bg-lime px-1.5 py-0.5 text-[6.5px] font-bold uppercase tracking-[0.1em] text-ink">
                  You
                </span>
              )}
            </motion.div>
          );
        })}
        {compartments.length === 0 && (
          <p className="col-span-4 py-6 text-center text-[11px] text-muted-foreground">
            No compartments registered for this station.
          </p>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
        <div className="flex items-center gap-1.5">
          <QrCode className="h-3.5 w-3.5 text-lime" />
          <span className="text-[8.5px] font-bold uppercase tracking-[0.14em] text-white/50">
            Scan pass here
          </span>
        </div>
        <span className="text-[8px] font-bold uppercase tracking-[0.14em] text-white/25">
          Sponsor space
        </span>
      </div>
    </div>
  );
}