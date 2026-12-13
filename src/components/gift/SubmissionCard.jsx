import { Link } from "@tanstack/react-router";
import { ChevronRight, Clock } from "lucide-react";
import MediaImage from "@/components/app/MediaImage";
import StatusPill from "@/components/app/StatusPill";
import { formatDate } from "@/lib/format";
import { NEXT_ACTION } from "@/lib/statuses";
import { useLang } from "@/lib/i18n";

export default function SubmissionCard({ submission }) {
  const { t } = useLang();
  const action = t(`next.${submission.status}`, NEXT_ACTION[submission.status] ?? "Open for details");

  return (
    <Link
      to="/gifts/$submissionId"
      params={{ submissionId: submission.id }}
      className="fv-tap group block overflow-hidden rounded-2xl border border-line bg-surface"
    >
      <div className="flex gap-3 p-3">
        <div className="h-24 w-20 shrink-0 overflow-hidden rounded-xl border border-line">
          <MediaImage
            src={submission.reference_images?.[0]}
            alt={submission.title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="truncate text-[13px] font-semibold text-chalk">{submission.title}</p>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </div>
          <p className="mt-0.5 truncate text-[10px] uppercase tracking-[0.12em] text-lime/80">
            {submission.artist_name} · {submission.event_name || submission.event_id}
          </p>
          <div className="mt-2">
            <StatusPill status={submission.status} />
          </div>
          <p className="mt-2 flex items-center gap-1 text-[10px] text-muted-foreground">
            <Clock className="h-3 w-3" />
            {formatDate(submission.created_date)}
          </p>
          {submission.submission_deadline && (
            <p className="text-[11px] text-white/60">Deadline · {formatDate(submission.submission_deadline)}</p>
          )}
          {submission.station && (
            <p className="text-xs text-lime">
              {submission.station} · #{submission.cell}
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-line bg-ink/40 px-3 py-2">
        <span className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Next</span>
        <span className="max-w-[70%] truncate text-right text-[10.5px] font-semibold text-chalk">{action}</span>
      </div>
    </Link>
  );
}
