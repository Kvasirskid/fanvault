import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Bell, CheckCheck } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useAuth } from "@/lib/AuthContext";
import { listMyNotifications, markNotificationsRead } from "@/lib/api/core";
import { cn } from "@/lib/utils";

export default function NotificationBell() {
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  const fetchNotifications = useServerFn(listMyNotifications);
  const markRead = useServerFn(markNotificationsRead);

  const { data, refetch } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => fetchNotifications(),
    enabled: isAuthenticated,
    staleTime: 15_000,
  });

  const items = data ?? [];
  const unread = items.filter((item) => !item.read).length;

  useEffect(() => {
    if (!open) return;
    refetch();
    if (unread > 0) {
      markRead()
        .then(() => queryClient.invalidateQueries({ queryKey: ["notifications"] }))
        .catch(() => {});
    }
  }, [open]);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          aria-label="Notifications"
          className="fv-tap relative grid h-8 w-8 place-items-center rounded-full border border-line bg-surface text-chalk"
        >
          <Bell className="h-4 w-4" strokeWidth={1.9} />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-lime px-1 text-[8px] font-bold text-ink">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      </SheetTrigger>
      <SheetContent side="right" className="w-[330px] border-line bg-ink p-0">
        <SheetHeader className="border-b border-line px-5 py-4 text-left">
          <SheetTitle className="fv-display text-[22px] text-chalk">Notifications</SheetTitle>
        </SheetHeader>

        <div className="max-h-[80vh] overflow-y-auto">
          {isLoadingAuth && <p className="px-5 py-8 text-center text-[11.5px] text-muted-foreground">Loading…</p>}

          {!isLoadingAuth && !isAuthenticated && (
            <div className="px-6 py-12 text-center">
              <Bell className="mx-auto h-6 w-6 text-muted-foreground" />
              <p className="mt-3 text-[12px] font-semibold text-chalk">Sign in to see updates</p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                Submission, raffle and deposit notifications appear here.
              </p>
            </div>
          )}

          {isAuthenticated && items.length === 0 && (
            <div className="px-6 py-12 text-center">
              <Bell className="mx-auto h-6 w-6 text-muted-foreground" />
              <p className="mt-3 text-[12px] font-semibold text-chalk">Nothing here yet</p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                We will tell you the moment your submission moves.
              </p>
            </div>
          )}

          {items.map((item) => {
            const body = (
              <div
                className={cn(
                  "flex gap-3 border-b border-line/70 px-5 py-3.5",
                  !item.read && "bg-lime/[0.04]",
                )}
              >
                <span className={cn("mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full", item.read ? "bg-line" : "bg-lime")} />
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold text-chalk">{item.title}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-white/50">{item.message}</p>
                </div>
              </div>
            );
            return item.link ? (
              <Link key={item.id} to={item.link} onClick={() => setOpen(false)} className="block hover:bg-white/[0.03]">
                {body}
              </Link>
            ) : (
              <div key={item.id}>{body}</div>
            );
          })}
        </div>

        {isAuthenticated && items.length > 0 && (
          <div className="border-t border-line px-5 py-3">
            <p className="flex items-center gap-1.5 text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
              <CheckCheck className="h-3.5 w-3.5" /> All caught up
            </p>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}