import { cn } from "@/lib/utils";
import { STATUS_META, TONE_CLASS } from "@/lib/statuses";
import { useLang } from "@/lib/i18n";

export default function StatusPill({ status, label, className, tone }) {
  const { t } = useLang();
  const meta = STATUS_META[status] ?? { label: label ?? status, tone: "muted" };
  const text = label ?? (status ? t(`status.${status}`, meta.label) : meta.label);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em]",
        TONE_CLASS[tone ?? meta.tone] ?? TONE_CLASS.muted,
        className,
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {text}
    </span>
  );
}