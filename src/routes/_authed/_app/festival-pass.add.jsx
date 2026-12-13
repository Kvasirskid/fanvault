import { useEvent, eventCommunity } from "@/lib/EventContext";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { getMyPasses } from "@/lib/api/tickets";
import AddTicketWizard from "@/components/pass/AddTicketWizard";

export const Route = createFileRoute("/_authed/_app/festival-pass/add")({
  loader: () => getMyPasses(),
  head: () => ({ meta: [{ title: "Add festival ticket — FANVAULT" }] }),
  component: AddPassPage,
});

function AddPassPage() {
  const data = Route.useLoaderData();
  const navigate = useNavigate();
  const { activeEventId } = useEvent(data.events);
  const eligibility = data?.eligibility ?? {};
  const events = (data?.events ?? [])
    .filter((event) => !eligibility[event.id])
    .sort((a, b) => Number(b.id === activeEventId) - Number(a.id === activeEventId));

  return (
    <div className="pb-10">
      <div className="flex items-center gap-2 px-5 pt-6">
        <Link
          to="/festival-pass"
          className="fv-tap grid h-8 w-8 place-items-center rounded-full border border-line text-white/60"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <p className="fv-kicker text-lime">Festival Pass</p>
          <h1 className="fv-display text-2xl leading-none text-chalk">ADD TICKET</h1>
        </div>
      </div>

      {events.length === 0 ? (
        <div className="mx-5 mt-5 rounded-2xl border border-line bg-surface p-4">
          <p className="text-[11px] leading-relaxed text-white/50">
            Every published festival already has a verified pass on this account.
          </p>
          <Link
            to="/festival-pass"
            className="fv-tap mt-3 inline-flex rounded-full border border-line px-3 py-1.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-chalk"
          >
            Back to wallet
          </Link>
        </div>
      ) : (
        <AddTicketWizard events={events} onDone={() => navigate({ to: "/festival-pass" })} />
      )}
    </div>
  );
}
