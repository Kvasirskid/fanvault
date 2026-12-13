import { useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, ArrowUpRight, CalendarClock, Database, Loader2, Play, RotateCcw, Sparkles } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminShell";
import DemoTicketPanel from "@/components/admin/DemoTicketPanel";
import { advanceDemoDeadlines, resetDemoData, seedShowcase } from "@/lib/api/demo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/demo")({
  head: () => ({ meta: [{ title: "Demo Control Center — FANVAULT staff" }] }),
  component: DemoCenter,
});

const QUICK = [
  { label: "Fan application", to: "/", note: "Mobile fan experience" },
  { label: "Organiser dashboard", to: "/admin", note: "Live operations" },
  { label: "Artist manager portal", to: "/admin/portal", note: "Artist side" },
  { label: "Security dashboard", to: "/admin/security", note: "Audit + clearances" },
  { label: "Locker simulator", to: "/admin/simulator", note: "Scan, deposit, door" },
  { label: "Vision Engine", to: "/admin/vision", note: "AI service centre" },
  { label: "Community Choice", to: "/community", note: "Gallery + polls" },
  { label: "Vault Map", to: "/vaultmap", note: "Stations + compartments" },
];

const SCENARIOS = [
  { n: 1, title: "New fan submission", to: "/create", steps: "Open Create, pick an artist, upload a photo, submit." },
  { n: 2, title: "AI-assisted classification", to: "/admin/vision", steps: "Vision Engine → playground → run recognition (demo or live)." },
  { n: 3, title: "Submission needs manual review", to: "/admin/review", steps: "Submit without a vision service — it lands in the review queue." },
  { n: 4, title: "Below capacity — everyone accepted", to: "/artists", steps: "Open KAIRO (capacity 50, 23 approved) and close the campaign." },
  { n: 5, title: "Over capacity — random raffle", to: "/admin/raffle", steps: "SELENE NØIR has more approved entries than slots. Run the selection." },
  { n: 6, title: "Community Choice voting", to: "/community", steps: "Vote in an artist poll, change your vote, watch the bars move." },
  { n: 7, title: "QR access pass generated", to: "/admin/raffle", steps: "After selection, passes are issued with single-use tokens." },
  { n: 8, title: "Successful locker opening", to: "/admin/simulator", steps: "Scan the pass, inspect, confirm the door opens." },
  { n: 9, title: "Incorrect object deposited", to: "/admin/lockers", steps: "Submit a mismatched deposit — it is flagged for review." },
  { n: 10, title: "Repeated QR access denied", to: "/admin/simulator", steps: "Scan the same pass twice — the second attempt is refused." },
  { n: 11, title: "Successful final delivery", to: "/admin/deliveries", steps: "Clear the deposit, then confirm delivery to the artist." },
  { n: 12, title: "Hardware disconnected", to: "/admin/lockers", steps: "Station C is offline — marker turns grey and scans fail." },
];

function DemoCenter() {
  const router = useRouter();
  const seed = useServerFn(seedShowcase);
  const reset = useServerFn(resetDemoData);
  const advance = useServerFn(advanceDemoDeadlines);
  const [message, setMessage] = useState(null);

  const seedMutation = useMutation({
    mutationFn: () => seed(),
    onSuccess: (result) => {
      setMessage(`Showcase loaded — ${result.artists} artists, ${result.campaigns} campaigns.`);
      router.invalidate();
    },
  });
  const resetMutation = useMutation({
    mutationFn: () => reset(),
    onSuccess: (result) => {
      setMessage(`Demo data reset — ${result.removed} demo submissions removed and re-seeded.`);
      router.invalidate();
    },
  });
  const advanceMutation = useMutation({
    mutationFn: () => advance(),
    onSuccess: (result) => {
      setMessage(`${result.advanced} campaigns moved past their deadline and closed.`);
      router.invalidate();
    },
  });

  const busy = seedMutation.isPending || resetMutation.isPending || advanceMutation.isPending;

  return (
    <div>
      <AdminPageHeader
        kicker="Hackathon"
        title="DEMO CONTROL CENTER"
        description="Everything the judges need, without waiting for real deadlines or hardware."
        actions={
          <span className="flex items-center gap-1.5 rounded-full border border-warn/40 bg-warn/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.14em] text-warn">
            <AlertTriangle className="h-3 w-3" /> Demo environment
          </span>
        }
      />

      <div className="grid gap-2.5 sm:grid-cols-3">
        <button
          onClick={() => seedMutation.mutate()}
          disabled={busy}
          className="fv-tap flex items-center gap-2.5 rounded-2xl border border-lime/30 bg-lime/[0.06] px-4 py-3 text-left disabled:opacity-50"
        >
          {seedMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin text-lime" /> : <Database className="h-4 w-4 text-lime" />}
          <span>
            <span className="block text-[11.5px] font-semibold text-chalk">Load showcase data</span>
            <span className="block text-[9.5px] uppercase tracking-[0.1em] text-muted-foreground">30 artists · campaigns · map · polls</span>
          </span>
        </button>
        <button
          onClick={() => advanceMutation.mutate()}
          disabled={busy}
          className="fv-tap flex items-center gap-2.5 rounded-2xl border border-line bg-surface px-4 py-3 text-left disabled:opacity-50"
        >
          {advanceMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin text-lime" /> : <CalendarClock className="h-4 w-4 text-lime" />}
          <span>
            <span className="block text-[11.5px] font-semibold text-chalk">Advance deadlines</span>
            <span className="block text-[9.5px] uppercase tracking-[0.1em] text-muted-foreground">Close every open campaign</span>
          </span>
        </button>
        <button
          onClick={() => {
            if (window.confirm("Reset demo data? This removes only records marked as demo and re-seeds them.")) {
              resetMutation.mutate();
            }
          }}
          disabled={busy}
          className="fv-tap flex items-center gap-2.5 rounded-2xl border border-err/30 bg-err/[0.06] px-4 py-3 text-left disabled:opacity-50"
        >
          {resetMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin text-err" /> : <RotateCcw className="h-4 w-4 text-err" />}
          <span>
            <span className="block text-[11.5px] font-semibold text-chalk">Reset demo data</span>
            <span className="block text-[9.5px] uppercase tracking-[0.1em] text-muted-foreground">Demo records only</span>
          </span>
        </button>
      </div>

      {message && (
        <p className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-ok/30 bg-ok/10 px-3 py-2 text-[11px] text-ok">
          <Sparkles className="h-3 w-3" /> {message}
        </p>
      )}
      {(seedMutation.error || resetMutation.error || advanceMutation.error) && (
        <p className="mt-2.5 rounded-xl border border-err/30 bg-err/10 px-3 py-2 text-[11px] text-err">
          {(seedMutation.error || resetMutation.error || advanceMutation.error).message}
        </p>
      )}

      <DemoTicketPanel />

      <section className="mt-5">
        <p className="fv-kicker text-lime">Jump to</p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {QUICK.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="fv-tap group rounded-xl border border-line bg-surface px-3 py-2.5 hover:border-lime/40"
            >
              <span className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-chalk">{item.label}</span>
                <ArrowUpRight className="h-3 w-3 text-lime opacity-0 transition-opacity group-hover:opacity-100" />
              </span>
              <span className="mt-0.5 block text-[9px] uppercase tracking-[0.1em] text-muted-foreground">{item.note}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-5">
        <p className="fv-kicker text-lime">Twelve demo scenarios</p>
        <div className="mt-2 grid gap-2 lg:grid-cols-2 xl:grid-cols-3">
          {SCENARIOS.map((scenario) => (
            <Link
              key={scenario.n}
              to={scenario.to}
              className={cn(
                "fv-tap group flex gap-3 rounded-xl border border-line bg-surface p-3 hover:border-lime/40",
              )}
            >
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-lime/30 bg-lime/10 text-[10px] font-bold text-lime">
                {String(scenario.n).padStart(2, "0")}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-1">
                  <span className="text-[11.5px] font-semibold text-chalk">{scenario.title}</span>
                  <Play className="h-3 w-3 shrink-0 text-lime opacity-0 transition-opacity group-hover:opacity-100" />
                </span>
                <span className="mt-0.5 block text-[10px] leading-relaxed text-white/45">{scenario.steps}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <p className="mt-5 rounded-xl border border-line bg-surface/60 px-3 py-2.5 text-[10px] leading-relaxed text-white/40">
        Demo actions only touch records created by the demo loader. They never bypass production
        authorisation, never unlock a locker and never modify a real guest's data.
      </p>
    </div>
  );
}