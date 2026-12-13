import { useMemo, useState } from "react";
import { Check, Crown, Trophy } from "lucide-react";
import MediaImage from "@/components/app/MediaImage";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";

function resultsVisible(poll, myVotes) {
  if (poll.status === "closed") return true;
  if (poll.results_visibility === "always") return true;
  if (poll.results_visibility === "after_vote") return (myVotes ?? []).length > 0;
  return false;
}

export default function PollCard({ poll, myVotes = [], onVote, pending, lang = "en" }) {
  const [selected, setSelected] = useState([]);
  const multiple = (poll.max_votes_per_user ?? 1) > 1;
  const closed = poll.status === "closed" || (poll.end_date && new Date(poll.end_date) < new Date());
  const showResults = resultsVisible({ ...poll, status: closed ? "closed" : poll.status }, myVotes);
  const winner = useMemo(
    () => [...poll.options].sort((a, b) => b.votes - a.votes)[0] ?? null,
    [poll.options],
  );
  const maxVotes = Math.max(1, ...poll.options.map((option) => option.votes));

  const toggle = (optionId) => {
    if (closed) return;
    setSelected((current) => {
      if (current.includes(optionId)) return current.filter((id) => id !== optionId);
      if (!multiple) return [optionId];
      return current.length >= (poll.max_votes_per_user ?? 1)
        ? [...current.slice(1), optionId]
        : [...current, optionId];
    });
  };

  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-lime/70">
            {closed ? (lang === "en" ? "Closed" : "Închis") : lang === "en" ? "Open poll" : "Sondaj deschis"}
            {multiple ? ` · ${poll.max_votes_per_user} ${lang === "en" ? "votes" : "voturi"}` : ""}
          </p>
          <h3 className="mt-1 text-[14px] font-semibold leading-snug text-chalk">
            {lang === "ro" && poll.id === "sketchbook-choice" ? "Ce portret alegi?" : poll.title}
          </h3>
        </div>
        {closed && winner && (
          <span className="flex shrink-0 items-center gap-1 rounded-full border border-lime/40 bg-lime/10 px-2 py-1 text-[8.5px] font-bold uppercase tracking-[0.12em] text-lime">
            <Trophy className="h-3 w-3" /> {lang === "en" ? "Result" : "Rezultat"}
          </span>
        )}
      </div>

      <div
        className={cn(
          "mt-3 grid gap-2",
          poll.poll_type === "artwork" || poll.poll_type === "image"
            ? poll.options.length > 2
              ? "grid-cols-2 sm:grid-cols-3"
              : "grid-cols-2"
            : "grid-cols-1",
        )}
      >
        {poll.options.map((option) => {
          const chosen = selected.includes(option.id);
          const mine = !selected.length && myVotes.includes(option.id);
          const percent = poll.total_votes > 0 ? Math.round((option.votes / poll.total_votes) * 100) : 0;
          const isWinner = closed && winner?.id === option.id;

          return (
            <button
              key={option.id}
              aria-pressed={chosen || mine}
              onClick={() => toggle(option.id)}
              disabled={closed}
              className={cn(
                "fv-tap relative overflow-hidden rounded-xl border text-left transition-colors",
                chosen || mine ? "border-lime/70 bg-lime/[0.07]" : "border-line bg-ink/40",
                closed && "cursor-default",
                poll.poll_type === "artwork" || poll.poll_type === "image" ? "p-0" : "px-3 py-2.5",
              )}
            >
              {(poll.poll_type === "artwork" || poll.poll_type === "image") && option.image && (
                <div className="relative aspect-[3/4] w-full overflow-hidden">
                  <MediaImage
                    src={option.image}
                    alt={option.title}
                    className="h-full w-full object-contain"
                    fittingType="fit"
                  />
                  {isWinner && (
                    <span className="absolute left-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-lime text-ink">
                      <Crown className="h-3 w-3" />
                    </span>
                  )}
                </div>
              )}

              <div className={cn(poll.poll_type === "artwork" || poll.poll_type === "image" ? "p-2" : "")}>
                <div className="flex items-center justify-between gap-2">
                  <span className="line-clamp-2 text-[11.5px] font-semibold text-chalk">{option.title}</span>
                  {(chosen || mine) && <Check className="h-3.5 w-3.5 shrink-0 text-lime" />}
                </div>

                {showResults && (
                  <div className="mt-1.5">
                    <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          isWinner ? "bg-lime" : "bg-lime/45",
                        )}
                        style={{ width: `${(option.votes / maxVotes) * 100}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[9.5px] tabular-nums text-muted-foreground">
                      {option.votes} · {percent}%
                    </p>
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <p className="text-[9.5px] uppercase tracking-[0.1em] text-muted-foreground">
          {closed || !poll.end_date
            ? `${poll.total_votes} ${lang === "en" ? "votes" : "voturi"} · ${poll.participants} ${lang === "en" ? "fans" : "fani"}`
            : `${lang === "en" ? "Closes" : "Se închide"} ${formatDate(poll.end_date)}`}
        </p>
        {!closed && (
          <button
            onClick={() => {
              if (selected.length === 0) return;
              onVote(poll.id, selected);
              setSelected([]);
            }}
            disabled={selected.length === 0 || pending}
            className="fv-tap rounded-full bg-lime px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-ink disabled:opacity-40"
          >
            {myVotes.length > 0
              ? lang === "en"
                ? "Change vote"
                : "Schimbă votul"
              : lang === "en"
                ? "Vote"
                : "Votează"}
          </button>
        )}
      </div>

      {closed && (
        <p className="mt-2 border-t border-line pt-2 text-[10px] leading-relaxed text-white/45">
          {lang === "en"
            ? "Community Choice is recognition only — it never changes locker raffle results."
            : "Community Choice este doar recunoaștere — nu schimbă niciodată rezultatul tragerii la sorți."}
        </p>
      )}
    </div>
  );
}
