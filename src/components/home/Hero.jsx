import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Image } from "@/components/ui/image";
import { IMG } from "@/lib/sample";

export default function Hero({ event, open }) {
  return (
    <section className="relative">
      <div className="relative h-[500px] overflow-hidden md:h-[560px]">
        <Image
          src={event?.hero ?? IMG.hero}
          alt="Festival crowd under stage light"
          className="absolute inset-0 h-full w-full object-cover"
          fittingType="fill"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-ink/80 via-ink/45 to-ink" />
        <div
          className="absolute inset-0 opacity-40"
          style={{ background: "radial-gradient(90% 55% at 50% 0%,var(--fv-glow),transparent 70%)" }}
        />

        <div className="relative flex h-full flex-col justify-end px-5 pb-7">
          <div className="mb-4 flex items-center gap-2">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lime opacity-70" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-lime" />
            </span>
            <span className="fv-kicker text-white/70">
              {open ? "Submissions open" : "Campaigns"} · {event.name}
            </span>
          </div>

          <h1
            className="fv-display text-chalk"
            style={{ fontSize: "clamp(54px, 15vw, 92px)", letterSpacing: "-0.01em" }}
          >
            MAKE IT.
            <br />
            LOCK IT.
            <br />
            <span className="text-lime">DELIVER IT.</span>
          </h1>

          <p className="mt-4 max-w-[330px] text-[13px] leading-relaxed text-white/65">
            A supervised locker line that carries handmade fan creations from the crowd to the artist's hands.
          </p>

          <div className="mt-6 space-y-2.5">
            <Link
              to="/create"
              className="fv-tap flex h-[54px] w-full items-center justify-between rounded-xl bg-lime px-5 text-[12px] font-bold uppercase tracking-[0.16em] text-ink"
            >
              Submit your creation
              <ArrowRight className="h-4 w-4" strokeWidth={2.8} />
            </Link>
            <Link
              to="/artists"
              className="fv-tap flex h-[54px] w-full items-center justify-between rounded-xl border border-white/20 bg-white/[0.04] px-5 text-[12px] font-bold uppercase tracking-[0.16em] text-chalk backdrop-blur"
            >
              Explore artists
              <ArrowUpRight className="h-4 w-4" strokeWidth={2.4} />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
