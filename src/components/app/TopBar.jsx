import { Link } from "@tanstack/react-router";
import { Check, ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import Wordmark from "@/components/brand/Wordmark";
import NotificationBell from "@/components/app/NotificationBell";
import { cn } from "@/lib/utils";

export default function TopBar({ events = [], eventId, onEventChange }) {
  const activeEvent = events.find((event) => event.id === eventId) ?? events[0];

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-ink/85 backdrop-blur-xl">
      <div className="flex items-center justify-between px-5 py-3">
        <Link to="/" className="fv-tap">
          <Wordmark size="sm" />
        </Link>

        <div className="flex items-center gap-2">
          {events.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="fv-tap flex max-w-[150px] items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-chalk">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-lime" />
                  <span className="truncate">{activeEvent?.short_name ?? "Event"}</span>
                  <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64 border-line bg-elevated">
                {events.map((event) => (
                  <DropdownMenuItem
                    key={event.id}
                    onClick={() => onEventChange?.(event.id)}
                    className="flex items-center justify-between gap-2 text-[12px]"
                  >
                    <span className="flex flex-col">
                      <span className="font-semibold text-chalk">{event.name}</span>
                      <span className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                        {event.location_label}
                      </span>
                    </span>
                    {event.id === eventId && <Check className="h-3.5 w-3.5 text-lime" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <NotificationBell />

          <Link
            to="/profile"
            aria-label="Profile"
            className="fv-tap grid h-8 w-8 place-items-center rounded-full border border-line bg-elevated text-chalk"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
              <circle cx="12" cy="8.5" r="3.6" stroke="currentColor" strokeWidth="1.7" />
              <path
                d="M4.8 20c1.1-3.5 3.8-5.2 7.2-5.2s6.1 1.7 7.2 5.2"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            </svg>
          </Link>
        </div>
      </div>
    </header>
  );
}

export function EventBadge({ event, className }) {
  return (
    <span
      className={cn(
        "rounded-full border border-line bg-surface px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground",
        className,
      )}
    >
      {event?.tag ?? "Concept"}
    </span>
  );
}