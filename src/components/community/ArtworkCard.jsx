import { useRef, useState } from "react";
import { Bookmark, Check, Heart, Maximize2, Send, Vote } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import MediaImage from "@/components/app/MediaImage";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export default function ArtworkCard({
  artwork,
  link,
  lang,
  voted,
  hasVote,
  liked,
  saved,
  onReact,
  onVote,
  pending,
  voting,
}) {
  const ro = lang === "ro";
  const [zoom, setZoom] = useState(false);
  const [pulse, setPulse] = useState(0);
  const reduced = useReducedMotion();
  const tap = useRef(null);
  const { poll, option } = link ?? {};
  const canVote =
    poll?.status === "published" &&
    (!poll.end_date || Date.parse(poll.end_date) > Date.now()) &&
    (!poll.start_date || Date.parse(poll.start_date) <= Date.now());
  const showResults =
    poll &&
    (!canVote ||
      poll.results_visibility === "always" ||
      (hasVote && poll.results_visibility === "after_vote"));
  const caption = artwork.artist_name ? (ro ? "Pentru " : "For ") + artwork.artist_name : artwork.category;
  const likeLabel = liked ? (ro ? "Retrage aprecierea" : "Unlike") : ro ? "Apreciază" : "Like";
  const saveLabel = saved ? (ro ? "Elimină din salvate" : "Unsave") : ro ? "Salvează" : "Save";
  function like() {
    if (!liked) setPulse((p) => p + 1);
    onReact("like", !liked);
  }
  function tapPhoto(e) {
    // Double tap only adds a like, even if this post is already liked.
    const now = e.timeStamp;
    if (tap.current && now - tap.current < 330) {
      tap.current = null;
      if (!liked && !pending) like();
      else setPulse((p) => p + 1);
    } else tap.current = now;
  }
  async function share() {
    const target = new URL("/community", window.location.origin);
    target.searchParams.set("art", artwork.id);
    const url = target.href;
    try {
      if (navigator.share) await navigator.share({ title: artwork.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success(ro ? "Link copiat" : "Link copied");
      }
    } catch (error) {
      if (error.name !== "AbortError") window.prompt(ro ? "Copiază linkul" : "Copy link", url);
    }
  }
  const actions = (
    <div className="flex items-center gap-1 px-3 py-2">
      <button
        type="button"
        aria-label={likeLabel + " · " + artwork.title}
        aria-pressed={liked}
        disabled={pending}
        onClick={like}
        className={cn(
          "fv-tap inline-flex h-11 min-w-11 items-center gap-1.5 px-1 text-[13px] font-bold tabular-nums",
          liked && "text-[#ff5576]",
        )}
      >
        <Heart size={23} className={liked ? "fill-current" : ""} />
        <span aria-live="polite">{artwork.likes}</span>
      </button>
      <button
        aria-pressed={saved}
        aria-label={saveLabel + " · " + artwork.title}
        onClick={() => onReact("save", !saved)}
        className="fv-tap grid size-10 place-items-center"
        disabled={pending}
      >
        <Bookmark size={21} className={saved ? "fill-lime text-lime" : ""} />
      </button>
      <button
        aria-label={(ro ? "Distribuie" : "Share") + " · " + artwork.title}
        className="fv-tap grid size-10 place-items-center"
        onClick={share}
      >
        <Send size={20} />
      </button>
      {canVote && (
        <button
          aria-pressed={voted}
          disabled={voted || voting}
          onClick={onVote}
          className={cn(
            "fv-tap ml-auto flex min-h-10 items-center justify-center gap-1.5 rounded-full px-4 text-[11px] font-bold uppercase tracking-wider",
            voted ? "bg-lime/10 text-lime" : "bg-lime text-ink",
          )}
        >
          {voted ? <Check size={16} /> : <Vote size={16} />}
          {voted
            ? ro
              ? "Votat"
              : "Voted"
            : hasVote
              ? ro
                ? "Schimbă"
                : "Switch vote"
              : ro
                ? "Votează"
                : "Vote"}
        </button>
      )}
    </div>
  );
  return (
    <article className="overflow-hidden rounded-[22px] border border-line bg-surface text-chalk">
      <div className="flex items-center gap-3 px-4 py-3">
        <div
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-lime via-[#c6e667] to-[#9b85fa] text-sm font-black text-ink"
        >
          {(artwork.display_name || "F").slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[14px] font-bold">{artwork.title}</h3>
          <p className="truncate text-[11px] text-white/60">
            {artwork.display_name} · {caption}
          </p>
        </div>
        <button
          onClick={() => setZoom(true)}
          className="fv-tap grid size-10 place-items-center rounded-full border border-line"
          aria-label={(ro ? "Mărește" : "Expand") + " · " + artwork.title}
        >
          <Maximize2 size={16} />
        </button>
      </div>
      <div
        className="relative select-none overflow-hidden bg-black/50 [touch-action:manipulation]"
        onClick={tapPhoto}
      >
        <MediaImage
          src={artwork.image}
          alt={artwork.title}
          fittingType="fit"
          className="block aspect-[3/4] max-h-[60svh] w-full object-contain"
        />
        {pulse > 0 && (
          <motion.div
            key={pulse}
            aria-hidden
            className="pointer-events-none absolute inset-0 grid place-items-center"
            initial={{ opacity: 0, scale: reduced ? 1 : 0.6 }}
            animate={{ opacity: [0, 1, 1, 0], scale: reduced ? 1 : [0.6, 1.15, 1, 1] }}
            transition={{ duration: 0.72 }}
          >
            <Heart className="size-24 fill-white text-white drop-shadow-lg" />
          </motion.div>
        )}
      </div>
      {actions}
      {showResults && (
        <div className="border-t border-line px-4 py-3 text-xs text-white/65">
          <div className="flex justify-between gap-2">
            <span>
              {option.votes} {ro ? "voturi" : "votes"}
            </span>
            <span>{poll.total_votes ? Math.round((option.votes * 100) / poll.total_votes) : 0}%</span>
          </div>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-lime"
              style={{ width: (poll.total_votes ? (option.votes * 100) / poll.total_votes : 0) + "%" }}
            />
          </div>
        </div>
      )}
      <Dialog open={zoom} onOpenChange={setZoom}>
        <DialogContent
          aria-describedby={undefined}
          className="z-[80] max-h-[96dvh] w-[96vw] max-w-2xl gap-0 overflow-auto rounded-2xl border-line bg-ink p-0 text-chalk"
        >
          <DialogTitle className="px-4 py-4 pr-11 text-sm">{artwork.title}</DialogTitle>
          <MediaImage
            src={artwork.image}
            alt={artwork.title}
            fittingType="fit"
            className="max-h-[70dvh] w-full object-contain"
          />
          {actions}
        </DialogContent>
      </Dialog>
    </article>
  );
}
