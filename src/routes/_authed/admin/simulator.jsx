import { useRef, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  DoorOpen,
  Loader2,
  ScanLine,
  ShieldQuestion,
  XCircle,
} from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminShell";
import { base44 } from "@/api/base44Client";
import { getLockerBoard, scanPass, submitDeposit } from "@/lib/api/locker";
import { compressImage, computeAHash } from "@/lib/phash";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/simulator")({
  loader: () => getLockerBoard(),
  head: () => ({ meta: [{ title: "Locker simulator — FANVAULT staff" }] }),
  component: SimulatorPage,
});

const VERDICT = {
  consistent: { icon: CheckCircle2, label: "Consistent with reference", tone: "text-ok border-ok/40 bg-ok/10" },
  manual_review: {
    icon: ShieldQuestion,
    label: "Requires manual review",
    tone: "text-warn border-warn/40 bg-warn/10",
  },
  failed: { icon: XCircle, label: "Verification failed", tone: "text-err border-err/40 bg-err/10" },
};

function SimulatorPage() {
  const board = Route.useLoaderData();
  const router = useRouter();

  const [token, setToken] = useState("");
  const assigned = board.ready.find((r) => r.pass.token === token.trim())?.pass.locker_id;
  const locker = board.lockers.find((l) => l.id === assigned) ?? board.lockers[0];
  const [opened, setOpened] = useState(null);
  const [depositPhoto, setDepositPhoto] = useState(null);
  const [weight, setWeight] = useState("");
  const [doorClosed, setDoorClosed] = useState(true);
  const [result, setResult] = useState(null);
  const fileRef = useRef(null);

  const scan = useServerFn(scanPass);
  const deposit = useServerFn(submitDeposit);

  const scanMutation = useMutation({
    mutationFn: () => scan({ data: { token: token.trim(), locker_id: assigned } }),
    onSuccess: (data) => {
      setOpened(data);
      setResult(null);
      router.invalidate();
    },
  });

  const depositMutation = useMutation({
    mutationFn: (payload) => deposit({ data: payload }),
    onSuccess: (data) => {
      setResult(data);
      router.invalidate();
    },
  });

  const handlePhoto = async (file) => {
    if (!file) return;
    const compressed = await compressImage(file);
    const phash = await computeAHash(compressed);
    const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file: compressed });
    setDepositPhoto({ uri: file_uri, phash, preview: URL.createObjectURL(compressed) });
  };

  const verdict = result ? (VERDICT[result.verdict] ?? VERDICT.manual_review) : null;

  return (
    <div>
      <AdminPageHeader
        kicker="Demo hardware"
        title="LOCKER SIMULATOR"
        description="Exercises the same backend path as the ESP32: token validation, compartment reservation, deposit capture and consistency comparison."
        actions={
          <span className="rounded-full border border-warn/40 bg-warn/10 px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-warn">
            Demo mode · not real hardware
          </span>
        }
      />

      <div className="mb-4 rounded-2xl border border-warn/25 bg-warn/[0.06] p-3.5">
        <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.12em] text-warn">
          <AlertTriangle className="h-3.5 w-3.5" /> Simulated hardware
        </p>
        <p className="mt-1.5 text-[11px] leading-relaxed text-warn/75">
          Compartments, door sensors and the internal camera are simulated in the browser. Real ESP32 devices use{" "}
          <span className="font-mono text-[10px]">POST /api/public-routes/locker/&lt;action&gt;</span> with a
          hashed device secret. No simulated event is ever recorded as real hardware.
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
        <section className="rounded-2xl border border-line bg-surface p-4">
          <p className="fv-kicker text-lime">Step 1 · scan the pass</p>

          <div className="mt-3 flex gap-2">
            <input
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="Paste or type the pass code"
              className="h-10 flex-1 rounded-lg border border-line bg-ink px-3 font-mono text-[11px] text-chalk placeholder:text-muted-foreground focus:border-lime/40 focus:outline-none"
            />
            <button
              onClick={() => scanMutation.mutate()}
              disabled={token.trim().length < 4 || scanMutation.isPending || !locker}
              className="fv-tap flex items-center gap-1.5 rounded-lg bg-lime px-4 text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink disabled:opacity-40"
            >
              {scanMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ScanLine className="h-3.5 w-3.5" />
              )}
              Scan
            </button>
          </div>

          {board?.ready?.length > 0 && (
            <div className="mt-3">
              <p className="text-[8.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                Active passes (tap to fill)
              </p>
              <div className="mt-1.5 max-h-28 space-y-1 overflow-y-auto pr-1">
                {board.ready.map(({ pass, submission }) => (
                  <button
                    key={pass.id}
                    onClick={() => setToken(pass.token)}
                    className="fv-tap flex w-full items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-left"
                  >
                    <span className="min-w-0 flex-1 truncate text-[10.5px] text-chalk">{submission.title}</span>
                    <span className="truncate font-mono text-[9px] text-white/35">{pass.token.slice(0, 10)}…</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {scanMutation.error && (
            <div className="mt-3 rounded-xl border border-err/40 bg-err/10 px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-err">
                <XCircle className="h-3.5 w-3.5" /> Access refused
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-err/85">{scanMutation.error.message}</p>
              <p className="mt-1 text-[10px] text-err/60">
                The locker stays closed. The attempt is written to the audit log.
              </p>
            </div>
          )}

          {locker && (
            <div className="mt-4">
              <div className="flex items-center justify-between">
                <p className="text-[8.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  {locker.name}
                </p>
                <span className="text-[9px] uppercase tracking-[0.1em] text-white/30">
                  {locker.connection_status}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {locker.compartments.map((compartment) => {
                  const isOpen = opened?.compartment?.id === compartment.id;
                  return (
                    <div
                      key={compartment.id}
                      className={cn(
                        "relative flex aspect-square flex-col items-center justify-center overflow-hidden rounded-xl border transition-all duration-500",
                        isOpen
                          ? "border-lime bg-lime/20 shadow-[0_0_36px_-8px_rgba(196,255,0,0.75)]"
                          : compartment.status === "available"
                            ? "border-ok/30 bg-ok/[0.07]"
                            : compartment.status === "manual_review"
                              ? "border-warn/40 bg-warn/10"
                              : "border-line bg-ink/60",
                      )}
                    >
                      <span
                        className={cn(
                          "fv-display text-[22px] leading-none",
                          isOpen ? "text-lime" : "text-chalk/70",
                        )}
                      >
                        {compartment.compartment_number}
                      </span>
                      <span className="mt-1 text-[7px] font-bold uppercase tracking-[0.1em] text-white/40">
                        {isOpen ? "open" : compartment.status.replaceAll("_", " ")}
                      </span>
                      {isOpen && <DoorOpen className="absolute right-1 top-1 h-3 w-3 text-lime" />}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {opened && (
            <p className="mt-3 rounded-lg border border-lime/30 bg-lime/[0.07] px-3 py-2 text-[10.5px] leading-relaxed text-lime">
              Compartment {opened.compartment?.compartment_number} authorised for {opened.submission?.title} →{" "}
              {opened.submission?.artist_name}. Door open for {opened.door_seconds}s. Pass marked as used.
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface p-4">
          <p className="fv-kicker text-lime">Step 2 · deposit capture</p>
          <p className="mt-1.5 text-[10.5px] leading-relaxed text-white/40">
            Internal camera photo + optional weight. For a consistent demo result, upload the same reference
            photograph the fan submitted.
          </p>

          <div className="mt-3 flex gap-2">
            <button
              onClick={() => fileRef.current?.click()}
              disabled={!opened}
              className="fv-tap flex h-24 flex-1 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line bg-ink/50 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground disabled:opacity-40"
            >
              <Cpu className="h-4 w-4" />
              {depositPhoto ? "Replace capture" : "Capture deposit photo"}
            </button>
            {depositPhoto && (
              <img
                src={depositPhoto.preview}
                alt="Deposit capture"
                className="h-24 w-24 rounded-xl border border-line object-cover"
              />
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => handlePhoto(event.target.files?.[0])}
          />

          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[8.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                Weight (g)
              </span>
              <input
                value={weight}
                onChange={(event) => setWeight(event.target.value)}
                inputMode="decimal"
                placeholder="optional"
                className="mt-1 h-10 w-full rounded-lg border border-line bg-ink px-2 text-[12px] text-chalk placeholder:text-muted-foreground"
              />
            </label>
            <label className="block">
              <span className="text-[8.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                Door sensor
              </span>
              <button
                onClick={() => setDoorClosed((value) => !value)}
                className={cn(
                  "mt-1 h-10 w-full rounded-lg border text-[10.5px] font-bold uppercase tracking-[0.12em]",
                  doorClosed ? "border-ok/40 bg-ok/10 text-ok" : "border-err/40 bg-err/10 text-err",
                )}
              >
                {doorClosed ? "Closed" : "Open"}
              </button>
            </label>
          </div>

          <button
            onClick={() =>
              depositMutation.mutate({
                token: token.trim(),
                deposited_image: depositPhoto?.uri,
                phash: depositPhoto?.phash,
                weight: weight ? Number(weight) : undefined,
                door_closed: doorClosed,
              })
            }
            disabled={!opened || !depositPhoto || depositMutation.isPending}
            className="fv-tap mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-lime text-[10.5px] font-bold uppercase tracking-[0.14em] text-ink disabled:opacity-40"
          >
            {depositMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            Confirm deposit
          </button>

          {depositMutation.error && (
            <p className="mt-2 rounded-lg border border-err/40 bg-err/10 px-3 py-2 text-[11px] text-err">
              {depositMutation.error.message}
            </p>
          )}

          {result && verdict && (
            <div className={cn("mt-3 rounded-xl border p-3", verdict.tone)}>
              <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.1em]">
                <verdict.icon className="h-3.5 w-3.5" /> {verdict.label}
              </p>
              <p className="mt-1 text-[11px] opacity-85">
                Similarity {result.similarity ?? "—"}% · compartment {result.compartment?.compartment_number}
              </p>
              {result.reasons?.length > 0 && (
                <ul className="mt-1.5 space-y-0.5 text-[10px] leading-relaxed opacity-75">
                  {result.reasons.map((reason) => (
                    <li key={reason}>• {reason}</li>
                  ))}
                </ul>
              )}
              <p className="mt-2 border-t border-current/20 pt-1.5 text-[9.5px] opacity-70">
                Visual and weight consistency do not establish physical safety. Final staff clearance is required
                before delivery.
              </p>
              <Link
                to="/admin/verify/$depositId"
                params={{ depositId: result.deposit.id }}
                className="mt-2 inline-block text-[9.5px] font-bold uppercase tracking-[0.12em] underline"
              >
                Open verification screen
              </Link>
            </div>
          )}

          <button
            onClick={() => scanMutation.mutate()}
            disabled={!token || scanMutation.isPending}
            className="fv-tap mt-3 w-full rounded-lg border border-line px-3 py-2 text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground disabled:opacity-40"
          >
            Try the same code again (reuse test)
          </button>
        </section>
      </div>
    </div>
  );
}
