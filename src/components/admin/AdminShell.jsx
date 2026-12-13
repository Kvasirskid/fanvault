import { Link, Outlet, useLocation } from "@tanstack/react-router";
import {
  ClipboardCheck,
  Cpu,
  Eye,
  Heart,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Play,
  ShieldAlert,
  Shuffle,
  Star,
  Ticket,
  Truck,
  Users,
} from "lucide-react";
import Wordmark from "@/components/brand/Wordmark";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/admin/review", label: "Review queue", icon: ClipboardCheck },
  { to: "/admin/tickets", label: "Festival tickets", icon: Ticket },
  { to: "/admin/raffle", label: "Raffle", icon: Shuffle },
  { to: "/admin/artists", label: "Artists", icon: Users },
  { to: "/admin/lockers", label: "Lockers", icon: LayoutGrid },
  { to: "/admin/security", label: "Security", icon: ShieldAlert },
  { to: "/admin/deliveries", label: "Deliveries", icon: Truck },
  { to: "/admin/simulator", label: "Locker simulator", icon: Cpu },
  { to: "/admin/portal", label: "Artist portal", icon: Star },
  { to: "/admin/community", label: "Community polls", icon: Heart },
  { to: "/admin/vision", label: "Vision Engine", icon: Eye },
  { to: "/admin/hardware", label: "Hardware Settings", icon: Cpu },
  { to: "/admin/demo", label: "Demo center", icon: Play },
];

export default function AdminShell({ profile, children }) {
  const { pathname } = useLocation();

  return (
    <div className="min-h-[100dvh] bg-ink text-chalk">
      <div className="mx-auto flex w-full max-w-[1600px]">
        <aside className="sticky top-0 hidden h-[100dvh] w-[248px] shrink-0 flex-col border-r border-line bg-surface/60 px-4 py-5 lg:flex">
          <Link to="/" className="fv-tap px-1">
            <Wordmark size="md" />
          </Link>
          <p className="mt-2 px-1 text-[9px] font-bold uppercase tracking-[0.2em] text-lime/60">
            Organiser console
          </p>

          <nav className="mt-6 flex-1 space-y-0.5">
            {NAV.map((item) => {
              const Icon = item.icon;
              const active = item.exact ? pathname === item.to : pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    "fv-tap flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[11.5px] font-semibold uppercase tracking-[0.08em] transition-colors",
                    active ? "bg-lime/10 text-lime" : "text-muted-foreground hover:bg-white/5 hover:text-chalk",
                  )}
                >
                  <Icon className="h-4 w-4" strokeWidth={active ? 2.4 : 1.9} />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-4 border-t border-line pt-4">
            <p className="px-1 text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
              Signed in as
            </p>
            <p className="mt-1 truncate px-1 text-[11.5px] font-semibold text-chalk">
              {profile?.display_name || profile?.email}
            </p>
            <p className="px-1 text-[9px] uppercase tracking-[0.14em] text-lime/60">
              {(profile?.staff_role || "staff").replace("_", " ")}
            </p>
            <Link
              to="/"
              className="fv-tap mt-3 flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground hover:text-chalk"
            >
              <LogOut className="h-3.5 w-3.5" /> Fan app
            </Link>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-40 border-b border-line bg-ink/90 backdrop-blur-xl lg:hidden">
            <div className="flex items-center justify-between px-4 py-3">
              <Link to="/" className="fv-tap">
                <Wordmark size="sm" />
              </Link>
              <span className="rounded-full border border-lime/30 bg-lime/10 px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.16em] text-lime">
                Staff
              </span>
            </div>
            <div className="no-scrollbar flex gap-1 overflow-x-auto px-3 pb-2">
              {NAV.map((item) => {
                const active = item.exact ? pathname === item.to : pathname.startsWith(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={cn(
                      "shrink-0 rounded-full border px-3 py-1.5 text-[9.5px] font-bold uppercase tracking-[0.12em]",
                      active
                        ? "border-lime bg-lime text-ink"
                        : "border-line bg-surface text-muted-foreground",
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </header>

          <main className="px-4 py-6 md:px-7 md:py-8">{children}</main>
        </div>
      </div>
    </div>
  );
}

export function AdminPageHeader({ kicker, title, description, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {kicker && <p className="fv-kicker text-lime">{kicker}</p>}
        <h1 className="fv-display mt-1.5 text-[34px] leading-none text-chalk md:text-[40px]">{title}</h1>
        {description && (
          <p className="mt-2 max-w-[640px] text-[11.5px] leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {actions}
    </div>
  );
}

export function AdminGate({ children }) {
  return <Outlet />;
}
