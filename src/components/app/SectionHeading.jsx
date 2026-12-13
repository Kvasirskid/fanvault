import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export default function SectionHeading({ kicker, title, action, to, className }) {
  return (
    <div className={cn("flex items-end justify-between gap-4 px-5", className)}>
      <div>
        {kicker && <p className="fv-kicker text-lime/80">{kicker}</p>}
        <h2 className="fv-display mt-1.5 text-[26px] text-chalk md:text-[32px]">{title}</h2>
      </div>
      {action && to && (
        <Link
          to={to}
          className="fv-tap group flex shrink-0 items-center gap-1 pb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground hover:text-lime"
        >
          {action}
          <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>
      )}
    </div>
  );
}