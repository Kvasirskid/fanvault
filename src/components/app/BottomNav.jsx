import { Link, useLocation } from "@tanstack/react-router";
import { Home, Users, Plus, Gift, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLang } from "@/lib/i18n";

const ITEMS = [
  { to: "/", key: "nav.home", icon: Home },
  { to: "/artists", key: "nav.artists", icon: Users },
  { to: "/create", key: "nav.create", icon: Plus, primary: true },
  { to: "/gifts", key: "nav.gifts", icon: Gift },
  { to: "/profile", key: "nav.profile", icon: User },
];

export default function BottomNav() {
  const { pathname } = useLocation();
  const { t } = useLang();

  const isActive = (to) => (to === "/" ? pathname === "/" : pathname.startsWith(to));

  return (
    <nav className="fixed inset-x-0 bottom-0 z-50">
      <div className="mx-auto w-full max-w-[560px] border-t border-line bg-ink/90 backdrop-blur-xl md:max-w-[720px] md:rounded-t-2xl md:border-x">
        <div className="fv-safe-bottom grid grid-cols-5 items-end px-1 pb-2 pt-2">
          {ITEMS.map((item) => {
            const active = isActive(item.to);
            const Icon = item.icon;
            if (item.primary) {
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-label="Create a submission"
                  className="fv-tap flex flex-col items-center gap-1 pb-0.5"
                >
                  <span
                    className={cn(
                      "grid h-14 w-14 -translate-y-3 place-items-center rounded-full bg-lime text-ink shadow-[0_12px_34px_-10px_rgba(196,255,0,0.75)]",
                      active && "ring-2 ring-lime/50 ring-offset-2 ring-offset-ink",
                    )}
                  >
                    <Plus className="h-7 w-7" strokeWidth={3} />
                  </span>
                  <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-lime">
                    {t(item.key)}
                  </span>
                </Link>
              );
            }
            return (
              <Link
                key={item.to}
                to={item.to}
                className="fv-tap flex flex-col items-center gap-1.5 rounded-xl py-1.5"
              >
                <Icon
                  className={cn(
                    "h-[21px] w-[21px] transition-colors",
                    active ? "text-lime" : "text-muted-foreground",
                  )}
                  strokeWidth={active ? 2.4 : 1.9}
                />
                <span
                  className={cn(
                    "text-[9px] font-semibold uppercase tracking-[0.13em] transition-colors",
                    active ? "text-chalk" : "text-muted-foreground",
                  )}
                >
                  {t(item.key)}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}