import { useState, useEffect } from "react";
import { useRouter } from "@tanstack/react-router";
import { EVENTS } from "@/lib/events.ts";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Gift, Plus } from "lucide-react";
import { listMySubmissions } from "@/lib/api/core";
import SubmissionCard from "@/components/gift/SubmissionCard";

export const Route = createFileRoute("/_authed/_app/gifts/")({
  loader: () => listMySubmissions(),
  head: () => ({ meta: [{ title: "My gifts — FANVAULT" }] }),
  component: GiftsPage,
});

function GiftsPage() {
  const all = Route.useLoaderData() ?? [];
  const [status, setStatus] = useState("All gifts");
  const [event, setEvent] = useState("");
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) router.invalidate({ filter: (m) => m.routeId.includes("/gifts") });
    };
    const timer = setInterval(refresh, 20000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [router]);
  const groups = {
    "All gifts": [],
    Drafts: ["DRAFT"],
    "Under review": ["SUBMITTED", "MANUAL_REVIEW", "AI_ANALYSIS"],
    Approved: ["APPROVED", "RAFFLE_PENDING"],
    Selected: ["SELECTED", "PHYSICAL_INSPECTION_PENDING", "ACCESS_AUTHORIZED"],
    Waitlisted: ["WAITLISTED"],
    Deposited: ["DEPOSITED", "FINAL_SECURITY_REVIEW"],
    Delivered: ["DELIVERED"],
    Rejected: ["REJECTED"],
    "Not selected": ["NOT_SELECTED", "EXPIRED"],
  };
  const submissions = all.filter(
    (s) => (!event || s.event_id === event) && (!groups[status].length || groups[status].includes(s.status)),
  );
  const choices = new Map(all.map((g) => [g.event_id, g.event_name || g.event_id]));
  for (const e of EVENTS) if (![...choices.values()].includes(e.name)) choices.set(e.id, e.name);
  const active = submissions.filter((s) => !["DELIVERED", "NOT_SELECTED", "EXPIRED"].includes(s.status));
  const history = submissions.filter((s) => ["DELIVERED", "NOT_SELECTED", "EXPIRED"].includes(s.status));

  return (
    <div className="px-5 pb-10 pt-6">
      <div className="flex items-start justify-between">
        <div>
          <p className="fv-kicker text-lime">My gifts</p>
          <h1 className="fv-display mt-2 text-[42px] leading-[0.85] text-chalk">
            YOUR
            <br />
            <span className="text-lime">CREATIONS</span>
          </h1>
        </div>
        <Link
          to="/create"
          aria-label="New submission"
          className="fv-tap grid h-10 w-10 place-items-center rounded-full border border-lime/40 bg-lime/10 text-lime"
        >
          <Plus className="h-5 w-5" strokeWidth={2.6} />
        </Link>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2 text-xs">
        <select
          aria-label="Gift event"
          className="min-w-0 rounded-xl bg-surface p-3"
          value={event}
          onChange={(e) => setEvent(e.target.value)}
        >
          <option value="">All events</option>
          {[...choices].map(([id, name]) => (
            <option value={id} key={id}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label="Gift status"
          className="min-w-0 rounded-xl bg-surface p-3"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          {Object.keys(groups).map((label) => (
            <option key={label}>{label}</option>
          ))}
        </select>
      </div>
      {submissions.length === 0 ? (
        <div className="mt-10 flex flex-col items-center rounded-2xl border border-line bg-surface px-6 py-12 text-center">
          <div className="grid h-12 w-12 place-items-center rounded-full border border-line bg-ink">
            <Gift className="h-5 w-5 text-muted-foreground" />
          </div>
          <p className="fv-display mt-4 text-[24px] text-chalk">
            {all.length ? "No matching gifts" : "Nothing submitted yet"}
          </p>
          <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground">
            Your creations, their status and your access passes will live here.
          </p>
          <Link
            to="/artists"
            className="fv-tap mt-5 rounded-full bg-lime px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.14em] text-ink"
          >
            Pick an artist
          </Link>
        </div>
      ) : (
        <>
          <section className="mt-6 space-y-2.5">
            <p className="fv-kicker text-muted-foreground">Active · {active.length}</p>
            {active.map((submission) => (
              <SubmissionCard key={submission.id} submission={submission} />
            ))}
            {active.length === 0 && (
              <p className="rounded-2xl border border-line bg-surface p-4 text-[11.5px] text-muted-foreground">
                No active submissions.
              </p>
            )}
          </section>

          {history.length > 0 && (
            <section className="mt-7 space-y-2.5">
              <p className="fv-kicker text-muted-foreground">History · {history.length}</p>
              {history.map((submission) => (
                <SubmissionCard key={submission.id} submission={submission} />
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}
