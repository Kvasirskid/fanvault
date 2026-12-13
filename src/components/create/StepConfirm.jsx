import MediaImage from "@/components/app/MediaImage";
import { useState } from "react";
import { Check, Loader2, ShieldCheck } from "lucide-react";
import StatusPill from "@/components/app/StatusPill";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export default function StepConfirm({ campaign, photos, details, analysis, onBack, onSubmit, submitting, error }) {
  const [accurate, setAccurate] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const canSubmit = accurate && agreed && !submitting;

  return (
    <div className="px-5 pb-8 pt-5">
      <h1 className="fv-display text-[38px] leading-[0.85] text-chalk">
        CHECK IT
        <br />
        <span className="text-lime">BEFORE YOU SEND</span>
      </h1>

      <div className="mt-5 flex gap-2 overflow-x-auto no-scrollbar">
        {photos.map((photo, index) => (
          <MediaImage
            key={photo.uri}
            src={photo.preview || photo.uri}
            alt={`Creation ${index + 1}`}
            className="h-24 w-24 shrink-0 rounded-xl border border-line object-cover"
          />
        ))}
      </div>

      <div className="mt-4 rounded-2xl border border-line bg-surface p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="fv-kicker text-muted-foreground">For</p>
            <p className="fv-display mt-1 text-[26px] leading-none text-chalk">{campaign?.artist_name}</p>
          </div>
          {analysis && (
            <StatusPill
              status={null}
              label={analysis.verdict.replaceAll("_", " ")}
              tone={analysis.verdict === "ELIGIBLE_FOR_REVIEW" ? "ok" : "warn"}
            />
          )}
        </div>

        <dl className="mt-3 space-y-2 border-t border-line pt-3 text-[11.5px]">
          {[
            ["Title", details.title || "Untitled creation"],
            ["Category", details.category],
            ["Materials", details.materials || "—"],
            ["Dimensions", details.dimensions || "—"],
            ["Submissions close", formatDate(campaign?.submission_deadline)],
            ["Selection", formatDate(campaign?.selection_date)],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-right font-semibold text-chalk">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="mt-4 rounded-2xl border border-line bg-surface p-4">
        <p className="fv-kicker text-lime">Selection procedure</p>
        <p className="mt-2 text-[11.5px] leading-relaxed text-white/55">
          When submissions close, approved entries are counted against the artist's capacity. If they fit, everyone
          is accepted. If they do not, a free random raffle selects participants and creates a waiting list. No
          purchase or extra chance affects the result.
        </p>
      </div>

      <div className="mt-4 space-y-2.5">
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface p-3">
          <input
            type="checkbox"
            checked={accurate}
            onChange={(event) => setAccurate(event.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[#C4FF00]"
          />
          <span className="text-[11.5px] leading-relaxed text-white/70">
            These photographs accurately represent the physical creation I will bring to the festival.
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface p-3">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(event) => setAgreed(event.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[#C4FF00]"
          />
          <span className="text-[11.5px] leading-relaxed text-white/70">
            I accept the festival submission rules and the privacy policy, and I understand the object is inspected
            by staff and can be refused.
          </span>
        </label>
      </div>

      {error && (
        <p className="mt-3 rounded-xl border border-err/40 bg-err/10 px-3 py-2.5 text-[11.5px] leading-relaxed text-err">
          {error}
        </p>
      )}

      <button
        onClick={onSubmit}
        disabled={!canSubmit}
        className={cn(
          "fv-tap mt-5 flex h-[54px] w-full items-center justify-center gap-2 rounded-xl text-[12px] font-bold uppercase tracking-[0.16em]",
          canSubmit ? "bg-lime text-ink" : "cursor-not-allowed bg-white/10 text-white/35",
        )}
      >
        {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
        {submitting ? "Submitting…" : "Submit creation"}
      </button>

      <button
        onClick={onBack}
        className="fv-tap mt-2 w-full py-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground"
      >
        Back to analysis
      </button>
    </div>
  );
}
