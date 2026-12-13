import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Image } from "@/components/ui/image";
import Wordmark from "@/components/brand/Wordmark";
import { IMG } from "@/lib/sample";
import { cn } from "@/lib/utils";

function LockerVisual() {
  const cells = [0, 1, 2, 3, 4, 5];
  return (
    <div className="grid h-full w-full grid-cols-3 gap-2 p-6">
      {cells.map((i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0.35 }}
          animate={{ opacity: [0.35, 1, 0.35] }}
          transition={{ duration: 2.4, delay: i * 0.18, repeat: Infinity, repeatDelay: 1.2 }}
          className={cn(
            "rounded-lg border border-lime/25 bg-lime/[0.06]",
            i === 4 && "border-lime/70 bg-lime/20 shadow-[0_0_28px_-6px_rgba(196,255,0,0.6)]",
          )}
        />
      ))}
    </div>
  );
}

const SLIDES = [
  {
    kicker: "01 — The idea",
    headline: ["MORE THAN", "A FAN."],
    sub: "Turn your creativity into something your favorite artist can actually hold.",
    image: IMG.lights,
  },
  {
    kicker: "02 — The system",
    headline: ["CREATE.", "SUBMIT.", "UNLOCK."],
    sub: "Submit your creation, get approved and unlock your FANVAULT compartment.",
    locker: true,
  },
  {
    kicker: "03 — The delivery",
    headline: ["FROM THE CROWD", "TO THE ARTIST."],
    sub: "A real connection, built around creativity, fairness and safety.",
    image: IMG.crowd,
  },
];

export default function Onboarding({ onDone }) {
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index];
  const last = index === SLIDES.length - 1;

  return (
    <div className="fixed inset-0 z-[110] flex flex-col bg-ink">
      <div className="flex items-center justify-between px-5 pt-6">
        <Wordmark size="sm" />
        <button
          onClick={onDone}
          className="fv-tap rounded-full border border-line px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground hover:text-chalk"
        >
          Skip
        </button>
      </div>

      <div className="relative mx-5 mt-5 flex-1 overflow-hidden rounded-3xl border border-line bg-surface">
        <AnimatePresence mode="wait">
          <motion.div
            key={index}
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -40 }}
            transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}
            className="absolute inset-0"
          >
            {slide.locker ? (
              <div className="fv-grid-lines absolute inset-0 bg-surface">
                <LockerVisual />
                <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/20 to-transparent" />
              </div>
            ) : (
              <>
                <Image
                  src={slide.image}
                  alt=""
                  className="absolute inset-0 h-full w-full"
                  fittingType="fill"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-ink/10" />
              </>
            )}

            <div className="absolute inset-x-0 bottom-0 p-6">
              <p className="fv-kicker text-lime">{slide.kicker}</p>
              <h1 className="fv-display mt-3 text-[44px] leading-[0.86] text-chalk">
                {slide.headline.map((line, i) => (
                  <span key={line} className={cn("block", i === slide.headline.length - 1 && "text-lime")}>
                    {line}
                  </span>
                ))}
              </h1>
              <p className="mt-4 max-w-[300px] text-[13px] leading-relaxed text-white/70">{slide.sub}</p>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="flex items-center justify-between px-5 py-6">
        <div className="flex gap-1.5">
          {SLIDES.map((_, i) => (
            <span
              key={i}
              className={cn(
                "h-1 rounded-full transition-all",
                i === index ? "w-6 bg-lime" : "w-1.5 bg-white/20",
              )}
            />
          ))}
        </div>
        <button
          onClick={() => (last ? onDone() : setIndex((i) => i + 1))}
          className="fv-tap flex items-center gap-2 rounded-full bg-lime px-6 py-3.5 text-[11px] font-bold uppercase tracking-[0.18em] text-ink"
        >
          {last ? "Let's go" : "Next"}
          <ArrowRight className="h-4 w-4" strokeWidth={2.6} />
        </button>
      </div>
    </div>
  );
}