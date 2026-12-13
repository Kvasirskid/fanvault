import { cn } from "@/lib/utils";

/**
 * FANVAULT wordmark: a vault ring with a V cut through it.
 * The mark is drawn in electric lime; the wordmark is condensed uppercase.
 */
export default function Wordmark({ size = "md", withText = true, className, tone = "lime" }) {
  const mark = {
    sm: "h-7 w-7",
    md: "h-9 w-9",
    lg: "h-14 w-14",
  }[size];

  const text = {
    sm: "text-[15px]",
    md: "text-[19px]",
    lg: "text-[34px]",
  }[size];

  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <svg viewBox="0 0 40 40" className={cn(mark, "shrink-0")} aria-hidden="true">
        <rect
          x="1.6"
          y="1.6"
          width="36.8"
          height="36.8"
          rx="10"
          fill="none"
          stroke={tone === "ink" ? "#08090C" : "#C4FF00"}
          strokeWidth="2.4"
        />
        <path
          d="M11.5 12.5 L20 28.5 L28.5 12.5"
          fill="none"
          stroke={tone === "ink" ? "#08090C" : "#C4FF00"}
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="20" cy="9.6" r="1.7" fill={tone === "ink" ? "#08090C" : "#C4FF00"} />
      </svg>
      {withText && (
        <span
          className={cn(
            "fv-display leading-none",
            text,
            tone === "ink" ? "text-ink" : "text-chalk",
          )}
          style={{ letterSpacing: "0.06em" }}
        >
          FAN<span className={tone === "ink" ? "text-ink" : "text-lime"}>VAULT</span>
        </span>
      )}
    </span>
  );
}