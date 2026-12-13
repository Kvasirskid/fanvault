import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

const LABELS = ["Artist", "Photos", "Details", "Analysis", "Confirm"];

export default function WizardHeader({ step, onBack }) {
  return (
    <div className="sticky top-0 z-30 border-b border-line bg-ink/92 backdrop-blur-xl">
      <div className="flex items-center gap-3 px-4 py-3">
        <button
          onClick={onBack}
          aria-label="Back"
          className="fv-tap grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-surface text-chalk disabled:opacity-40"
          disabled={step === 0}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="flex-1">
          <p className="fv-kicker text-lime">
            Step {Math.min(step + 1, 5)} of 5 · {LABELS[Math.min(step, 4)]}
          </p>
          <div className="mt-2 flex gap-1">
            {LABELS.map((label, index) => (
              <span
                key={label}
                className={cn(
                  "h-[3px] flex-1 rounded-full transition-colors",
                  index < step ? "bg-lime/60" : index === step ? "bg-lime" : "bg-white/10",
                )}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}