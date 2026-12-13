import { Check } from "lucide-react";
import { JOURNEY, JOURNEY_ORDER } from "@/lib/statuses";
import { cn } from "@/lib/utils";

export default function SubmissionTimeline({ status, camera }) {
  const current = JOURNEY_ORDER[status] ?? 0;
  const rejected = status === "REJECTED" || status === "EXPIRED";

  return (
    <ol className="relative ml-1 space-y-0">
      {JOURNEY.map((step, index) => {
        const done = index < current;
        const active = index === current && !rejected;
        const failed = index === current && rejected;

        return (
          <li key={step.key} className="relative flex gap-3 pb-4 last:pb-0">
            {index < JOURNEY.length - 1 && (
              <span
                className={cn(
                  "absolute left-[9px] top-5 h-full w-px",
                  done ? "bg-lime/50" : "bg-line",
                )}
                aria-hidden="true"
              />
            )}
            <span
              className={cn(
                "relative z-10 mt-0.5 grid h-[19px] w-[19px] shrink-0 place-items-center rounded-full border",
                done && "border-lime bg-lime text-ink",
                active && "border-lime bg-ink text-lime",
                failed && "border-err bg-err/15 text-err",
                !done && !active && !failed && "border-line bg-ink text-transparent",
              )}
            >
              {done ? (
                <Check className="h-3 w-3" strokeWidth={3.5} />
              ) : (
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    active && "animate-pulse bg-lime",
                    failed && "bg-err",
                    !active && !failed && "bg-line",
                  )}
                />
              )}
            </span>
            <span
              className={cn(
                "text-[11.5px] leading-tight",
                active ? "font-semibold text-chalk" : done ? "text-white/60" : "text-white/30",
                failed && "font-semibold text-err",
              )}
            >
              {camera && step.key==="DEPOSITED" ? "Camera verification received" : step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
