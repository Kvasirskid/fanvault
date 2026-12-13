import { useEvent, eventCommunity } from "@/lib/EventContext";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Info, Plus, ShieldCheck, Ticket } from "lucide-react";
import { getMyPasses } from "@/lib/api/tickets";
import { useLang } from "@/lib/i18n";
import FestivalPassCard from "@/components/pass/FestivalPassCard";

export const Route = createFileRoute("/_authed/_app/festival-pass/")({
  loader: () => getMyPasses(),
  head: () => ({ meta: [{ title: "Festival Pass — FANVAULT" }] }),
  component: WalletPage,
});

function WalletPage() {
  const data = Route.useLoaderData();
  const { t } = useLang();
  const navigate = useNavigate();

  const passes = data?.passes ?? [];
  const events = data?.events ?? [];
  const { activeEventId } = useEvent(events);

  return (
    <div className="px-5 pb-10 pt-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="fv-kicker text-lime">{t("pass.wallet")}</p>
          <h1 className="fv-display mt-2 text-[40px] leading-[0.85] text-chalk">
            FESTIVAL
            <br />
            <span className="text-lime">PASS</span>
          </h1>
          <p className="mt-2 max-w-xs text-[11px] leading-relaxed text-white/45">{t("pass.subtitle")}</p>
        </div>
        <Link
          to="/festival-pass/add"
          aria-label={t("pass.add")}
          className="fv-tap grid h-10 w-10 shrink-0 place-items-center rounded-full border border-lime/40 bg-lime/10 text-lime"
        >
          <Plus className="h-5 w-5" strokeWidth={2.6} />
        </Link>
      </div>

      <div className="mt-5 space-y-3">
        {passes.map((pass) => (
          <FestivalPassCard
            key={pass.id}
            pass={pass}
            event={events.find((event) => event.id === pass.event_id)}
            onClick={() => navigate({ to: "/festival-pass/$passId", params: { passId: pass.id } })}
          />
        ))}
      </div>

      <p className="my-4 text-xs text-lime">
        {events.find((e) => e.id === activeEventId)?.name} ·{" "}
        {data.eligibility[activeEventId] ? "Verified" : "Verification required for deposit"}
      </p>
      {passes.length === 0 && (
        <div className="mt-5 rounded-3xl border border-dashed border-line bg-surface p-6 text-center">
          <Ticket className="mx-auto h-6 w-6 text-lime" />
          <p className="mt-2 text-[11px] font-bold uppercase tracking-[0.12em] text-chalk">{t("pass.empty")}</p>
          <p className="mt-1.5 text-[11px] leading-relaxed text-white/45">{t("pass.emptyBody")}</p>
          <Link
            to="/festival-pass/add"
            className="fv-tap mt-3 inline-flex items-center gap-1.5 rounded-full bg-lime px-4 py-2 text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink"
          >
            <Plus className="h-3 w-3" /> {t("pass.add")}
          </Link>
        </div>
      )}

      <section className="mt-5 rounded-2xl border border-line bg-surface p-4">
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-lime">
          <ShieldCheck className="h-3.5 w-3.5" /> What a pass unlocks
        </p>
        <ul className="mt-2 space-y-1.5 text-[10.5px] leading-relaxed text-white/50">
          <li>• Entering the physical gift selection for that festival's campaigns.</li>
          <li>• Locker access eligibility is revalidated against the pass before every deposit.</li>
          <li>• A festival ticket never unlocks a locker on its own — staff clearance is always required.</li>
        </ul>
        <p className="mt-2 flex items-start gap-1.5 text-[10px] leading-relaxed text-warn/80">
          <Info className="mt-0.5 h-3 w-3 shrink-0" />
          {t("pass.demoNotice")}
        </p>
      </section>

      <section className="mt-3 rounded-2xl border border-line bg-surface p-4">
        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-chalk">Verification methods</p>
        <div className="mt-2 space-y-2">
          {Object.values(data?.provider ?? {}).map((provider) => (
            <div key={provider.id} className="rounded-xl border border-line/70 p-2.5">
              <div className="flex items-center justify-between">
                <p className="text-[10.5px] font-semibold text-chalk">{provider.label}</p>
                <span
                  className={
                    provider.available
                      ? "rounded-full border border-ok/40 bg-ok/10 px-2 py-0.5 text-[8px] font-bold uppercase tracking-[0.1em] text-ok"
                      : "rounded-full border border-white/15 px-2 py-0.5 text-[8px] font-bold uppercase tracking-[0.1em] text-white/40"
                  }
                >
                  {provider.available ? "Active" : "Unavailable"}
                </span>
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-white/40">{provider.description}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
