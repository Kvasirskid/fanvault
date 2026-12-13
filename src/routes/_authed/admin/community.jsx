import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminShell";
import { closePoll, createPoll, getCommunity } from "@/lib/api/community";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import MediaImage from "@/components/app/MediaImage";

export const Route = createFileRoute("/_authed/admin/community")({
  loader: () => getCommunity(),
  head: () => ({ meta: [{ title: "Community polls — FANVAULT staff" }] }),
  component: AdminCommunity,
});

const TYPES = [
  { id: "artwork", label: "Fan art" },
  { id: "single", label: "Single choice" },
  { id: "multiple", label: "Multiple choice" },
  { id: "image", label: "Image based" },
  { id: "artist", label: "Artist selection" },
  { id: "rating", label: "Feedback rating" },
];

function AdminCommunity() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const create = useServerFn(createPoll);
  const close = useServerFn(closePoll);

  const [form, setForm] = useState({ title: "", poll_type: "single", options: "", days: 7, max: 1 });
  const [error, setError] = useState(null);
  const [picked, setPicked] = useState([]);
  const artPoll = form.poll_type === "artwork";
  const options = artPoll
    ? picked
    : form.options
        .split("\n")
        .map((row) => row.trim())
        .filter(Boolean);

  const createMutation = useMutation({
    mutationFn: () =>
      create({
        data: {
          title: form.title,
          poll_type: form.poll_type,
          max_votes_per_user: form.poll_type === "multiple" ? Math.max(2, form.max) : 1,
          end_in_days: form.days,
          options,
        },
      }),
    onSuccess: () => {
      setForm({ title: "", poll_type: "single", options: "", days: 7, max: 1 });
      setError(null);
      setPicked([]);
      router.invalidate();
    },
    onError: (mutationError) => setError(mutationError.message),
  });

  const closeMutation = useMutation({
    mutationFn: (pollId) => close({ data: { poll_id: pollId } }),
    onSuccess: () => router.invalidate(),
  });

  return (
    <div>
      <AdminPageHeader
        kicker="Engagement"
        title="COMMUNITY POLLS"
        description="Create aggregate preference polls. Votes are stored as records and never influence the locker raffle."
      />

      <div className="grid gap-4 xl:grid-cols-[1fr_1.2fr]">
        <section className="rounded-2xl border border-line bg-surface p-4">
          <p className="fv-kicker text-lime">New poll</p>
          <input
            value={form.title}
            onChange={(event) => setForm({ ...form, title: event.target.value })}
            placeholder="Question, e.g. Which artist should join next?"
            className="mt-2 h-10 w-full rounded-lg border border-line bg-ink px-3 text-[12px] text-chalk placeholder:text-white/25 focus:border-lime/50 focus:outline-none"
          />
          <div className="mt-2 grid grid-cols-2 gap-2">
            <select
              value={form.poll_type}
              onChange={(event) => setForm({ ...form, poll_type: event.target.value })}
              className="h-9 rounded-lg border border-line bg-ink px-2 text-[11.5px] text-chalk focus:outline-none"
            >
              {TYPES.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.label}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={30}
              value={form.days}
              onChange={(event) => setForm({ ...form, days: Number(event.target.value) })}
              className="h-9 rounded-lg border border-line bg-ink px-2 text-[11.5px] text-chalk focus:outline-none"
              placeholder="Days open"
            />
          </div>
          {artPoll ? (
            <fieldset className="mt-4">
              <legend className="text-xs text-white/70">Select 2–10 published works from one festival</legend>
              <div className="mt-2 grid max-h-80 grid-cols-2 gap-2 overflow-auto">
                {data.artworks.map((art) => (
                  <label
                    key={art.id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-line p-2 text-xs"
                  >
                    <input
                      type="checkbox"
                      className="accent-lime"
                      checked={picked.includes(art.id)}
                      disabled={picked.length >= 10 && !picked.includes(art.id)}
                      onChange={(e) =>
                        setPicked(
                          e.target.checked ? [...picked, art.id] : picked.filter((id) => id !== art.id),
                        )
                      }
                    />
                    <MediaImage src={art.image} alt="" className="h-14 w-10 rounded object-cover" />
                    <span className="min-w-0 truncate">
                      {art.title}
                      <small className="block text-white/50">
                        {data.events.find((e) => e.id === art.event_id)?.name || "All events"}
                      </small>
                    </span>
                  </label>
                ))}
              </div>
              {data.artworks.length < 2 && (
                <p className="text-xs text-white/60">At least two published artworks are needed.</p>
              )}
            </fieldset>
          ) : (
            <textarea
              value={form.options}
              onChange={(event) => setForm({ ...form, options: event.target.value })}
              rows={5}
              placeholder={"One answer per line\nSEA WORSHIP\nMONA LEE\nTRAIAN 3000"}
              className="mt-2 w-full resize-none rounded-lg border border-line bg-ink px-3 py-2 text-[11.5px] text-chalk placeholder:text-white/25 focus:border-lime/50 focus:outline-none"
            />
          )}
          {error && <p className="mt-1.5 text-[10.5px] text-err">{error}</p>}
          <button
            onClick={() => createMutation.mutate()}
            disabled={
              createMutation.isPending ||
              form.title.trim().length < 3 ||
              options.length < 2 ||
              options.length > 10
            }
            className="fv-tap mt-2 flex w-full items-center justify-center gap-1.5 rounded-full bg-lime py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-ink disabled:opacity-40"
          >
            {createMutation.isPending ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Plus className="h-3 w-3" />
            )}{" "}
            Publish poll
          </button>
        </section>

        <section className="rounded-2xl border border-line bg-surface">
          <div className="border-b border-line px-4 py-3">
            <p className="fv-kicker text-lime">All polls</p>
          </div>
          <div className="divide-y divide-line/70">
            {data.polls.map((poll) => (
              <div key={poll.id} className="flex items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-semibold text-chalk">{poll.title}</p>
                  <p className="text-[9.5px] uppercase tracking-[0.1em] text-muted-foreground">
                    {poll.poll_type} · {poll.total_votes} votes · {poll.participants} fans{" "}
                    {poll.end_date && "· closes " + formatDate(poll.end_date)}
                  </p>
                  <div className="mt-1.5 space-y-1">
                    {[...poll.options]
                      .sort((a, b) => b.votes - a.votes)
                      .slice(0, 3)
                      .map((option) => (
                        <div key={option.id} className="flex items-center gap-2">
                          <span className="w-24 shrink-0 truncate text-[10px] text-white/60">
                            {option.title}
                          </span>
                          <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-lime/60"
                              style={{
                                width: `${poll.total_votes ? Math.max(2, (option.votes / poll.total_votes) * 100) : 2}%`,
                              }}
                            />
                          </div>
                          <span className="w-6 text-right text-[9px] tabular-nums text-white/40">
                            {option.votes}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
                <button
                  onClick={() => closeMutation.mutate(poll.id)}
                  disabled={poll.status === "closed" || closeMutation.isPending}
                  className={cn(
                    "shrink-0 rounded-full border px-2.5 py-1 text-[8.5px] font-bold uppercase tracking-[0.1em]",
                    poll.status === "closed" ? "border-line text-white/30" : "border-lime/40 text-lime",
                  )}
                >
                  {poll.status === "closed" ? "Closed" : "Close"}
                </button>
              </div>
            ))}
            {data.polls.length === 0 && (
              <p className="px-4 py-6 text-[11px] text-muted-foreground">No polls yet.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
