import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Share2 } from "lucide-react";
import { getPublicationStatus, publishArtwork, unpublishArtwork } from "@/lib/api/community";

const VOTABLE = [
  "APPROVED",
  "SELECTED",
  "WAITLISTED",
  "ACCESS_AUTHORIZED",
  "DEPOSITED",
  "FINAL_SECURITY_REVIEW",
  "DELIVERED",
];

export default function PublishToCommunity({ submission }) {
  const queryClient = useQueryClient();
  const publish = useServerFn(publishArtwork);
  const unpublish = useServerFn(unpublishArtwork);

  const [consent, setConsent] = useState(false);
  const [anonymous, setAnonymous] = useState(false);

  const check = useServerFn(getPublicationStatus);
  const { data: published } = useQuery({
    queryKey: ["publication", submission.id],
    queryFn: () => check({ data: { submission_id: submission.id } }),
    enabled: VOTABLE.includes(submission.status),
  });

  const publishMutation = useMutation({
    mutationFn: () => publish({ data: { submission_id: submission.id, anonymous, consent: true } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["publication", submission.id] }),
  });
  const unpublishMutation = useMutation({
    mutationFn: () => unpublish({ data: { submission_id: submission.id } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["publication", submission.id] }),
  });

  if (!VOTABLE.includes(submission.status)) return null;

  return (
    <div className="mb-2.5 rounded-2xl border border-line bg-surface p-3.5">
      <div className="flex items-center gap-2">
        <Share2 className="h-3.5 w-3.5 text-lime" />
        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-chalk">Community Choice</p>
        {published && (
          <span className="ml-auto flex items-center gap-1 rounded-full border border-lime/40 bg-lime/10 px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.1em] text-lime">
            <Check className="h-2.5 w-2.5" /> Published
          </span>
        )}
      </div>

      {published ? (
        <>
          <p className="mt-1.5 text-[11px] leading-relaxed text-white/50">
            Your creation is in the public gallery. Votes are free and never affect the locker raffle.
          </p>
          <button
            onClick={() => unpublishMutation.mutate()}
            disabled={unpublishMutation.isPending}
            className="fv-tap mt-2 rounded-full border border-line px-3 py-1.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-white/60"
          >
            {unpublishMutation.isPending ? "Removing…" : "Remove from gallery"}
          </button>
        </>
      ) : (
        <>
          <p className="mt-1.5 text-[11px] leading-relaxed text-white/50">
            Publish the front photo of your approved creation so other fans can vote for it. Your private
            message to the artist is never published.
          </p>
          <label className="mt-2 flex items-start gap-2 text-[10.5px] leading-relaxed text-white/60">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#C4FF00]"
            />
            I consent to publishing this artwork, its title and my display name in the public gallery.
          </label>
          <label className="mt-1.5 flex items-center gap-2 text-[10.5px] text-white/60">
            <input
              type="checkbox"
              checked={anonymous}
              onChange={(event) => setAnonymous(event.target.checked)}
              className="h-3.5 w-3.5 accent-[#C4FF00]"
            />
            Publish anonymously
          </label>
          <button
            onClick={() => publishMutation.mutate()}
            disabled={!consent || publishMutation.isPending}
            className="fv-tap mt-2 flex items-center gap-1.5 rounded-full bg-lime px-3.5 py-1.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink disabled:opacity-40"
          >
            {publishMutation.isPending && <Loader2 className="h-3 w-3 animate-spin" />} Publish to gallery
          </button>
        </>
      )}

      {publishMutation.error && (
        <p className="mt-1.5 text-[10px] text-err">{publishMutation.error.message}</p>
      )}
    </div>
  );
}
