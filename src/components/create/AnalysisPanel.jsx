import MediaImage from "@/components/app/MediaImage";
import { AlertTriangle, CheckCircle2, Loader2, ScanLine, ShieldAlert, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const VERDICT = {
  ELIGIBLE_FOR_REVIEW: {
    icon: CheckCircle2,
    tone: "text-ok border-ok/40 bg-ok/10",
    title: "Eligible for review",
    body: "The preliminary check found nothing blocking. Staff still review the submission.",
  },
  MANUAL_REVIEW_REQUIRED: {
    icon: ShieldAlert,
    tone: "text-warn border-warn/40 bg-warn/10",
    title: "Manual review required",
    body: "The automatic check could not confirm everything. Staff review the photos by hand.",
  },
  DOES_NOT_MEET_SUBMISSION_RULES: {
    icon: XCircle,
    tone: "text-err border-err/40 bg-err/10",
    title: "Does not meet submission rules",
    body: "This submission cannot be accepted as it is.",
  },
};

export default function AnalysisPanel({ photo, pending, analysis, error, onRetry }) {
  const meta = analysis ? VERDICT[analysis.verdict] : null;
  const Icon = meta?.icon;

  return (
    <div className="px-5 pb-8 pt-5">
      <h1 className="fv-display text-[38px] leading-[0.85] text-chalk">
        PRELIMINARY
        <br />
        <span className="text-lime">IMAGE CHECK</span>
      </h1>

      <div className="relative mt-5 overflow-hidden rounded-2xl border border-line bg-surface">
        {photo ? (
          <MediaImage
            src={photo.preview || photo.uri}
            alt="Creation being checked"
            className="h-56 w-full object-cover"
          />
        ) : (
          <div className="h-56 w-full bg-elevated" />
        )}
        {pending && (
          <>
            <div className="absolute inset-0 bg-ink/35" />
            <div className="fv-scanline" />
            <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-ink/80 px-3 py-2 backdrop-blur">
              <ScanLine className="h-3.5 w-3.5 animate-pulse text-lime" />
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-lime">Checking photo…</span>
            </div>
          </>
        )}
      </div>

      {pending && (
        <div className="mt-4 flex items-center gap-2 text-[11.5px] text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-lime" />
          Validating category, duplicates and service availability…
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-2xl border border-err/40 bg-err/10 p-4">
          <p className="text-[12px] font-semibold text-err">The check did not complete</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-err/80">{error}</p>
          <button
            onClick={onRetry}
            className="fv-tap mt-3 rounded-full border border-err/40 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-err"
          >
            Try again
          </button>
        </div>
      )}

      {meta && (
        <div className={cn("mt-4 rounded-2xl border p-4", meta.tone)}>
          <div className="flex items-center gap-2">
            <Icon className="h-4 w-4" />
            <p className="text-[12px] font-bold uppercase tracking-[0.12em]">{meta.title}</p>
          </div>
          <p className="mt-1.5 text-[11.5px] leading-relaxed opacity-80">{meta.body}</p>

          {analysis.demo_mode && (
            <p className="mt-3 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-warn">
              Demo mode — no computer-vision service configured
            </p>
          )}

          <dl className="mt-3 space-y-1.5 border-t border-current/20 pt-3 text-[11px]">
            {analysis.predicted_category && (
              <div className="flex justify-between gap-3">
                <dt className="opacity-60">Detected category</dt>
                <dd className="text-right font-semibold">{analysis.predicted_category}</dd>
              </div>
            )}
            {typeof analysis.confidence === "number" && (
              <div className="flex justify-between gap-3">
                <dt className="opacity-60">Model confidence</dt>
                <dd className="text-right font-semibold">{Math.round(analysis.confidence * 100)}%</dd>
              </div>
            )}
            {analysis.detected_text && (
              <div className="flex justify-between gap-3">
                <dt className="opacity-60">Visible text</dt>
                <dd className="text-right font-semibold">{analysis.detected_text}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt className="opacity-60">Duplicate check</dt>
              <dd className="text-right font-semibold">
                {analysis.duplicate ? "Possible duplicate" : "No duplicate"}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="opacity-60">Method</dt>
              <dd className="text-right font-semibold uppercase">{analysis.mode}</dd>
            </div>
          </dl>

          <p className="my-2 text-xs">
            {analysis.provider ?? analysis.mode} · Physical inspection and final staff clearance required.
          </p>
          {analysis.labels?.map((l) => (
            <p className="text-xs" key={l.name}>
              {l.name} · {(l.score * 100).toFixed(1)}%
            </p>
          ))}
          {analysis.reasons?.length > 0 && (
            <ul className="mt-3 space-y-1 text-[11px] leading-relaxed opacity-75">
              {analysis.reasons.map((reason) => (
                <li key={reason}>• {reason}</li>
              ))}
            </ul>
          )}

          {analysis.suggested_artist && (
            <div className="mt-3 rounded-xl border border-current/30 px-3 py-2 text-[11px]">
              <AlertTriangle className="mr-1.5 inline h-3.5 w-3.5" />
              The service reads this as <strong>{analysis.suggested_artist}</strong>. Confirm the intended artist
              in the next step.
            </div>
          )}
        </div>
      )}

      <p className="mt-4 flex items-start gap-2 text-[10.5px] leading-relaxed text-white/35">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        An image check never certifies that an object is safe. Physical inspection by staff is mandatory before any
        locker access.
      </p>
    </div>
  );
}
