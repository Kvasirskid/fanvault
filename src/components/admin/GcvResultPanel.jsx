import { Eye, FileText, ShieldAlert, Sparkles, Tag } from "lucide-react";
import { cn } from "@/lib/utils";

const LEVEL_TONE = {
  VERY_UNLIKELY: "text-ok",
  UNLIKELY: "text-ok",
  POSSIBLE: "text-warn",
  LIKELY: "text-err",
  VERY_LIKELY: "text-err",
  UNKNOWN: "text-white/35",
};

function Confidence({ value }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="h-1 w-10 overflow-hidden rounded-full bg-white/10">
        <span
          className="block h-full rounded-full bg-lime"
          style={{ width: `${Math.round((value ?? 0) * 100)}%` }}
        />
      </span>
      <span className="tabular-nums text-[9px] text-white/50">{Math.round((value ?? 0) * 100)}%</span>
    </span>
  );
}

export default function GcvResultPanel({ result }) {
  const labels = result?.labels ?? [];
  const objects = result?.objects ?? [];
  const text = result?.text ?? { full: "", word_count: 0 };
  const safe = result?.safe_search ?? {};
  const flags = result?.flags ?? [];

  return (
    <div className="mt-2 space-y-2">
      <div className="rounded-lg border border-line/80 bg-ink/60 p-2">
        <p className="flex items-center gap-1.5 text-[8.5px] font-bold uppercase tracking-[0.12em] text-lime">
          <Eye className="h-2.5 w-2.5" /> Detected objects ({objects.length})
        </p>
        <div className="mt-1 space-y-1">
          {objects.slice(0, 6).map((object) => (
            <div key={object.name} className="flex items-center justify-between gap-2">
              <span className="truncate text-[10px] text-chalk">{object.name}</span>
              <Confidence value={object.score} />
            </div>
          ))}
          {objects.length === 0 && <p className="text-[9.5px] text-white/35">No objects localised.</p>}
        </div>
      </div>

      <div className="rounded-lg border border-line/80 bg-ink/60 p-2">
        <p className="flex items-center gap-1.5 text-[8.5px] font-bold uppercase tracking-[0.12em] text-lime">
          <Tag className="h-2.5 w-2.5" /> Labels ({labels.length})
        </p>
        <div className="mt-1 flex flex-wrap gap-1">
          {labels.slice(0, 10).map((label) => (
            <span
              key={label.name}
              className="rounded-full border border-line px-1.5 py-0.5 text-[9px] text-white/60"
            >
              {label.name} · {Math.round(label.score * 100)}%
            </span>
          ))}
          {labels.length === 0 && <p className="text-[9.5px] text-white/35">No labels returned.</p>}
        </div>
      </div>

      <div className="rounded-lg border border-line/80 bg-ink/60 p-2">
        <p className="flex items-center gap-1.5 text-[8.5px] font-bold uppercase tracking-[0.12em] text-lime">
          <FileText className="h-2.5 w-2.5" /> Recognised text ({text.word_count ?? 0} words)
        </p>
        <p className="mt-1 max-h-24 overflow-auto whitespace-pre-wrap text-[9.5px] leading-relaxed text-white/55">
          {text.full || "No text detected."}
        </p>
      </div>

      <div className="rounded-lg border border-line/80 bg-ink/60 p-2">
        <p className="flex items-center gap-1.5 text-[8.5px] font-bold uppercase tracking-[0.12em] text-lime">
          <ShieldAlert className="h-2.5 w-2.5" /> SafeSearch moderation
        </p>
        <div className="mt-1 grid grid-cols-2 gap-1">
          {Object.entries(safe).map(([key, value]) => (
            <div key={key} className="flex items-center justify-between rounded border border-line/60 px-1.5 py-0.5">
              <span className="text-[8.5px] uppercase tracking-[0.08em] text-white/40">{key}</span>
              <span className={cn("text-[8.5px] font-bold uppercase", LEVEL_TONE[value] ?? "text-white/40")}>
                {String(value).replace("VERY_", "V.")}
              </span>
            </div>
          ))}
        </div>
        {flags.length > 0 && (
          <p className="mt-1 text-[9px] text-err">Flagged: {flags.join(", ")}</p>
        )}
      </div>

      {result?.safety_note && (
        <p className="flex items-start gap-1.5 rounded-lg border border-warn/30 bg-warn/[0.07] px-2 py-1.5 text-[9px] leading-relaxed text-warn/85">
          <Sparkles className="mt-0.5 h-2.5 w-2.5 shrink-0" />
          {result.safety_note}
        </p>
      )}
    </div>
  );
}