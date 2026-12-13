import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  Loader2,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Ticket,
} from "lucide-react";
import { getMyPasses, removePass, requestVerification } from "@/lib/api/tickets";
import { createSupportRequest } from "@/lib/api/vaultbot";
import { useLang } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";
import FestivalPassCard, { PassStatusPill } from "@/components/pass/FestivalPassCard";

export const Route = createFileRoute("/_authed/_app/festival-pass/$passId")({
  loader: () => getMyPasses(),
  head: () => ({ meta: [{ title: "Festival pass — FANVAULT" }] }),
  component: PassDetails,
});

function Row({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-line/60 py-2 last:border-0">
      <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p className="max-w-[62%] text-right text-[11px] text-chalk">{value || "—"}</p>
    </div>
  );
}

function PassDetails() {
  const { passId } = Route.useParams();
  const data = Route.useLoaderData();
  const { t } = useLang();
  const router = useRouter();

  const request = useServerFn(requestVerification);
  const remove = useServerFn(removePass);
  const support = useServerFn(createSupportRequest);

  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);

  const pass = (data?.passes ?? []).find((row) => row.id === passId);
  const event = (data?.events ?? []).find((row) => row.id === pass?.event_id);

  if (!pass) {
    return (
      <div className="px-5 pb-10 pt-6">
        <p className="text-[11px] text-muted-foreground">This pass is no longer on your account.</p>
        <Link
          to="/festival-pass"
          className="fv-tap mt-3 inline-flex rounded-full border border-line px-3 py-1.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-chalk"
        >
          Back to wallet
        </Link>
      </div>
    );
  }

  const run = async (name, action) => {
    setBusy(name);
    try {
      await action();
      await router.invalidate();
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="px-5 pb-10 pt-6">
      <div className="flex items-center gap-2">
        <Link
          to="/festival-pass"
          className="fv-tap grid h-8 w-8 place-items-center rounded-full border border-line text-white/60"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <p className="fv-kicker text-lime">{t("pass.details")}</p>
          <h1 className="fv-display text-2xl leading-none text-chalk">{pass.event_name}</h1>
        </div>
      </div>

      <div className="mt-4">
        <FestivalPassCard pass={pass} event={event} />
      </div>

      <section className="mt-4 rounded-2xl border border-line bg-surface p-4">
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-chalk">Pass record</p>
          <PassStatusPill status={pass.status} label={t(`pass.${pass.status}`)} />
        </div>
        <div className="mt-2">
          <Row label={t("pass.event")} value={pass.event_name} />
          <Row label={t("pass.type")} value={pass.ticket_type} />
          <Row label={t("pass.holder")} value={pass.holder_name} />
          <Row label={t("pass.ticket")} value={pass.code_masked} />
          <Row label={t("pass.method")} value={pass.method} />
          <Row label={t("pass.connected")} value={formatDateTime(pass.created_date)} />
          {pass.verified_at && <Row label="Verified" value={formatDateTime(pass.verified_at)} />}
          {pass.rejection_reason && <Row label="Reason" value={pass.rejection_reason} />}
          {pass.staff_note && <Row label="Staff note" value={pass.staff_note} />}
        </div>
        <p className="mt-2 text-[9.5px] leading-relaxed text-white/35">
          Only a masked identifier is stored on your account. The original QR code is never shown,
          published or returned by the API.
        </p>
      </section>

      <div className="mt-3 space-y-2">
        {pass.status !== "verified" && pass.status !== "revoked" && (
          <button
            onClick={() => run("request", () => request({ data: { pass_id: pass.id } }))}
            disabled={busy === "request"}
            className="fv-tap flex w-full items-center justify-center gap-1.5 rounded-full bg-lime py-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-ink disabled:opacity-50"
          >
            {busy === "request" ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
            {t("pass.request")}
          </button>
        )}

        <Link
          to="/festival-pass/add"
          className="fv-tap flex w-full items-center justify-center gap-1.5 rounded-full border border-line py-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-chalk"
        >
          <Ticket className="h-3 w-3" /> {t("pass.add")}
        </Link>

        {pass.status !== "revoked" && (
          <button
            onClick={() => run("remove", () => remove({ data: { pass_id: pass.id } }))}
            disabled={busy === "remove"}
            className="fv-tap flex w-full items-center justify-center gap-1.5 rounded-full border border-err/40 py-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-err disabled:opacity-50"
          >
            {busy === "remove" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
            {t("pass.remove")}
          </button>
        )}
      </div>

      <section className="mt-4 rounded-2xl border border-line bg-surface p-4">
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-chalk">
          <MessageSquare className="h-3.5 w-3.5 text-lime" /> {t("pass.support")}
        </p>
        <p className="mt-1 text-[10px] leading-relaxed text-white/40">
          Transfer or reassignment of a connected ticket is handled by authorised staff.
        </p>
        <textarea
          value={message}
          onChange={(event2) => setMessage(event2.target.value)}
          rows={3}
          placeholder="Describe the problem with this ticket…"
          className="mt-2 w-full rounded-lg border border-line bg-ink px-3 py-2 text-[11px] text-chalk placeholder:text-white/25 focus:border-lime focus:outline-none"
        />
        <button
          onClick={() =>
            run("support", async () => {
              await support({ data: { message: `Festival pass ${pass.code_masked}: ${message}` } });
              setMessage("");
              setSent(true);
            })
          }
          disabled={busy === "support" || message.trim().length < 4}
          className="fv-tap mt-2 flex w-full items-center justify-center gap-1.5 rounded-full border border-lime/40 py-2 text-[9.5px] font-bold uppercase tracking-[0.12em] text-lime disabled:opacity-40"
        >
          {busy === "support" ? <Loader2 className="h-3 w-3 animate-spin" /> : <ShieldCheck className="h-3 w-3" />}
          Send to support
        </button>
        {sent && <p className="mt-1.5 text-[10px] text-ok">Support request sent.</p>}
      </section>
    </div>
  );
}