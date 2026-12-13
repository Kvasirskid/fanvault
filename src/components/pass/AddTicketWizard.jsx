import { useEvent, eventCommunity } from "@/lib/EventContext";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileText,
  Keyboard,
  Loader2,
  QrCode,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import { extractTicketCode, submitTicket } from "@/lib/api/tickets";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import QrScanner from "@/components/pass/QrScanner";
import FestivalPassCard, { PassStatusPill } from "@/components/pass/FestivalPassCard";

const METHODS = [
  { id: "qr", icon: QrCode, key: "pass.scan" },
  { id: "screenshot", icon: Upload, key: "pass.screenshot" },
  { id: "pdf", icon: FileText, key: "pass.pdf" },
  { id: "manual", icon: Keyboard, key: "pass.manual" },
];

const STEPS = ["pass.step1", "pass.step2", "pass.step3", "pass.step4", "pass.step5"];

export default function AddTicketWizard({ events, onDone }) {
  const { t } = useLang();
  const queryClient = useQueryClient();
  const extract = useServerFn(extractTicketCode);
  const verify = useServerFn(submitTicket);

  const { selectEvent } = useEvent(events);
  const [step, setStep] = useState(1);
  const [event, setEvent] = useState(null);
  const [method, setMethod] = useState(null);
  const [code, setCode] = useState("");
  const [candidates, setCandidates] = useState([]);
  const [fileUri, setFileUri] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      setFileUri(file_uri);
      if (method === "screenshot") {
        const scan = await extract({ data: { file_uri } });
        if (scan.codes?.length) {
          setCode(scan.codes[0]);
          setCandidates(scan.codes);
        } else {
          setError(
            scan.available
              ? "No ticket identifier was recognised in that image. Type it manually below."
              : "Automatic reading is unavailable. Type the identifier printed on the ticket.",
          );
        }
      }
      setStep(3);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const validate = async () => {
    setBusy(true);
    setError("");
    try {
      const response = await verify({
        data: {
          event_id: event.id,
          code,
          source: method ?? "manual",
          file_uri: fileUri || undefined,
        },
      });
      setResult(response);
      setStep(4);
      if (response.status === "verified") {
        queryClient.invalidateQueries({ queryKey: ["my-passes"] });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setStep(3);
    setResult(null);
    setError("");
    setCode("");
  };

  return (
    <div className="px-5 pb-8 pt-4">
      <div className="flex items-center gap-1.5">
        {STEPS.map((key, index) => {
          const number = index + 1;
          const done = step > number;
          const active = step === number;
          return (
            <div key={key} className="flex flex-1 items-center gap-1.5">
              <span
                className={cn(
                  "grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[9px] font-bold",
                  done && "border-lime bg-lime text-ink",
                  active && "border-lime text-lime",
                  !done && !active && "border-line text-white/30",
                )}
              >
                {done ? <Check className="h-2.5 w-2.5" /> : number}
              </span>
              {number < 5 && <span className={cn("h-px flex-1", done ? "bg-lime/60" : "bg-line")} />}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
        {t(STEPS[step - 1])}
      </p>

      {step === 1 && (
        <div className="mt-3 space-y-2">
          {events.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                selectEvent(item.id);
                setEvent(item);
                setStep(2);
              }}
              className="fv-tap flex w-full items-center justify-between rounded-2xl border border-line bg-surface p-3.5 text-left"
            >
              <span>
                <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-lime">
                  {item.tag || "Festival"}
                </span>
                <span className="fv-display block text-xl text-chalk">{item.name}</span>
                <span className="block text-[10px] uppercase tracking-[0.1em] text-white/40">
                  {item.location_label}
                </span>
              </span>
              <ArrowRight className="h-4 w-4 text-white/40" />
            </button>
          ))}
          {events.length === 0 && (
            <p className="rounded-2xl border border-line bg-surface p-4 text-[11px] text-muted-foreground">
              No festivals are published yet.
            </p>
          )}
        </div>
      )}

      {step === 2 && event && (
        <div className="mt-3">
          <div className="grid grid-cols-2 gap-2">
            {METHODS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setMethod(item.id)}
                  className={cn(
                    "fv-tap flex flex-col items-start gap-2 rounded-2xl border p-3 text-left",
                    method === item.id ? "border-lime bg-lime/10" : "border-line bg-surface",
                  )}
                >
                  <Icon className={cn("h-4 w-4", method === item.id ? "text-lime" : "text-white/50")} />
                  <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-chalk">
                    {t(item.key)}
                  </span>
                </button>
              );
            })}
          </div>

          {method === "qr" && (
            <div className="mt-3">
              <QrScanner
                onResult={(value) => {
                  setCode(value);
                  setStep(3);
                }}
              />
            </div>
          )}

          {(method === "screenshot" || method === "pdf") && (
            <label className="fv-tap mt-3 flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-surface p-6 text-center">
              {busy ? (
                <Loader2 className="h-5 w-5 animate-spin text-lime" />
              ) : (
                <Upload className="h-5 w-5 text-lime" />
              )}
              <span className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-chalk">
                {t(method === "pdf" ? "pass.pdf" : "pass.screenshot")}
              </span>
              <span className="text-[10px] text-white/40">
                {method === "pdf"
                  ? "PDF tickets are read by staff — you will type the identifier next."
                  : "PNG or JPG screenshot of the ticket."}
              </span>
              <input
                type="file"
                accept={method === "pdf" ? "application/pdf" : "image/*"}
                className="hidden"
                onChange={(event2) => upload(event2.target.files?.[0])}
              />
            </label>
          )}

          {method === "manual" && (
            <button
              onClick={() => setStep(3)}
              className="fv-tap mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-lime py-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-ink"
            >
              {t("pass.continue")} <ArrowRight className="h-3 w-3" />
            </button>
          )}

          {error && <p className="mt-2 text-[10px] text-warn">{error}</p>}

          <button
            onClick={() => {
              setStep(1);
              setMethod(null);
              setError("");
            }}
            className="mt-3 flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-[0.12em] text-white/40"
          >
            <ArrowLeft className="h-3 w-3" /> {t("pass.back")}
          </button>
        </div>
      )}

      {step === 3 && event && (
        <div className="mt-3">
          <div className="rounded-2xl border border-line bg-surface p-3.5">
            <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              {t("pass.code")} · {event.name}
            </p>
            <input
              value={code}
              onChange={(event2) => setCode(event2.target.value.toUpperCase())}
              placeholder="BP-DEMO-0001"
              className="mt-1.5 w-full rounded-lg border border-line bg-ink px-3 py-2 font-mono text-[13px] tracking-[0.16em] text-chalk placeholder:text-white/25 focus:border-lime focus:outline-none"
            />
            {candidates.length > 1 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {candidates.map((item) => (
                  <button
                    key={item}
                    onClick={() => setCode(item)}
                    className="rounded-full border border-line px-2 py-1 font-mono text-[9px] text-white/60"
                  >
                    {item}
                  </button>
                ))}
              </div>
            )}
            <p className="mt-2 text-[10px] leading-relaxed text-white/40">{t("pass.demoNotice")}</p>
          </div>

          {error && <p className="mt-2 text-[10px] text-err">{error}</p>}

          <button
            onClick={validate}
            disabled={busy || code.replace(/[^A-Z0-9]/g, "").length < 6}
            className="fv-tap mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-lime py-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-ink disabled:opacity-40"
          >
            {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <ShieldCheck className="h-3 w-3" />}
            {t("pass.step4")}
          </button>
          <button
            onClick={() => setStep(2)}
            className="mt-2 flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-[0.12em] text-white/40"
          >
            <ArrowLeft className="h-3 w-3" /> {t("pass.back")}
          </button>
        </div>
      )}

      {step === 4 && result && (
        <div className="mt-3">
          <div
            className={cn(
              "rounded-2xl border p-4",
              result.status === "verified"
                ? "border-lime/40 bg-lime/[0.07]"
                : result.status === "pending_manual"
                  ? "border-warn/40 bg-warn/[0.07]"
                  : "border-err/40 bg-err/[0.07]",
            )}
          >
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-chalk">{t("pass.step4")}</p>
              <PassStatusPill status={result.status} label={t(`pass.${result.status}`)} />
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-white/60">{result.message}</p>
            <p className="mt-2 text-[9.5px] uppercase tracking-[0.1em] text-white/35">
              {result.pass?.code_masked} · {result.pass?.event_name}
            </p>
          </div>

          {result.status === "verified" || result.status === "pending_manual" ? (
            <button
              onClick={() => setStep(5)}
              className="fv-tap mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-lime py-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-ink"
            >
              {t("pass.continue")} <ArrowRight className="h-3 w-3" />
            </button>
          ) : (
            <button
              onClick={reset}
              className="fv-tap mt-3 flex w-full items-center justify-center gap-1.5 rounded-full border border-line py-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-chalk"
            >
              <X className="h-3 w-3" /> Try another ticket
            </button>
          )}
        </div>
      )}

      {step === 5 && result && (
        <div className="mt-3">
          <div className="mx-auto max-w-sm">
            <FestivalPassCard pass={result.pass} event={event} />
          </div>
          <p className="mt-3 text-center text-[11px] leading-relaxed text-white/50">
            {result.status === "verified"
              ? `Connected. ${event.name} campaigns are now open for the physical selection.`
              : "Saved. Authorised staff will review this ticket before it becomes eligible."}
          </p>
          <button
            onClick={onDone}
            className="fv-tap mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-lime py-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-ink"
          >
            <Check className="h-3 w-3" /> Open my wallet
          </button>
          <Link
            to="/festival-pass"
            className="mt-2 block text-center text-[9.5px] font-bold uppercase tracking-[0.12em] text-white/40"
          >
            {t("pass.details")}
          </Link>
        </div>
      )}
    </div>
  );
}
