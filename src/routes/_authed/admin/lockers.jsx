import { useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, DoorOpen, Loader2, Radio, RefreshCw } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminShell";
import { listLockersAdmin } from "@/lib/api/ops";
import { releaseCompartment, reportLockerError, sendHeartbeat } from "@/lib/api/locker";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/lockers")({
  loader: () => listLockersAdmin(),
  head: () => ({ meta: [{ title: "Lockers — FANVAULT staff" }] }),
  component: LockersAdmin,
});

const STATUS_STYLE = {
  available: "border-ok/50 bg-ok/10 text-ok",
  reserved: "border-electric/50 bg-electric/15 text-[#8fa6ff]",
  occupied: "border-cosmic/50 bg-cosmic/15 text-[#b39dff]",
  manual_review: "border-warn/50 bg-warn/12 text-warn",
  out_of_service: "border-err/50 bg-err/12 text-err",
  offline: "border-line bg-white/5 text-muted-foreground",
};

function LockersAdmin() {
  const lockers = Route.useLoaderData() ?? [];
  const router = useRouter();
  const [selected, setSelected] = useState(null);
  const [message, setMessage] = useState("");

  const heartbeat = useServerFn(sendHeartbeat);
  const reportError = useServerFn(reportLockerError);
  const release = useServerFn(releaseCompartment);

  const heartbeatMutation = useMutation({
    mutationFn: (locker_id) => heartbeat({ data: { locker_id } }),
    onSuccess: () => router.invalidate(),
  });
  const errorMutation = useMutation({
    mutationFn: (payload) => reportError({ data: payload }),
    onSuccess: () => router.invalidate(),
  });
  const releaseMutation = useMutation({
    mutationFn: (compartment_id) => release({ data: { compartment_id } }),
    onSuccess: () => {
      setSelected(null);
      router.invalidate();
    },
  });

  return (
    <div>
      <AdminPageHeader
        kicker="Hardware"
        title="LOCKER GRID"
        description="Compartment state, reservations and sensor readings. A flagged compartment is never released automatically."
        actions={
          <Link
            to="/admin/simulator"
            className="fv-tap rounded-full bg-lime px-4 py-2 text-[10.5px] font-bold uppercase tracking-[0.14em] text-ink"
          >
            Open simulator
          </Link>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {Object.entries(STATUS_STYLE).map(([status, style]) => (
          <span
            key={status}
            className={cn("rounded-full border px-2.5 py-1 text-[8.5px] font-bold uppercase tracking-[0.12em]", style)}
          >
            {status.replaceAll("_", " ")}
          </span>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <div className="space-y-4">
          {lockers.map((locker) => (
            <section key={locker.id} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="fv-display text-[24px] leading-none text-chalk">{locker.name}</p>
                  <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                    {locker.location_label} · {locker.device_id} · {locker.mode} mode
                  </p>
                  <p className="mt-0.5 text-[10px] text-white/35">
                    Last heartbeat {locker.last_heartbeat ? formatDateTime(locker.last_heartbeat) : "never"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "flex items-center gap-1 rounded-full border px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.12em]",
                      locker.connection_status === "online"
                        ? "border-ok/40 bg-ok/10 text-ok"
                        : "border-err/40 bg-err/10 text-err",
                    )}
                  >
                    <Radio className="h-2.5 w-2.5" /> {locker.connection_status}
                  </span>
                  <button
                    onClick={() => heartbeatMutation.mutate(locker.id)}
                    className="fv-tap grid h-7 w-7 place-items-center rounded-full border border-line text-muted-foreground hover:text-lime"
                    aria-label="Send heartbeat"
                  >
                    {heartbeatMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {locker.last_error && (
                <p className="mt-2 flex items-center gap-2 rounded-lg border border-err/30 bg-err/10 px-2.5 py-1.5 text-[10px] text-err">
                  <AlertTriangle className="h-3 w-3" /> {locker.last_error}
                </p>
              )}

              <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
                {locker.compartments.map((compartment) => (
                  <button
                    key={compartment.id}
                    onClick={() => setSelected({ locker, compartment })}
                    className={cn(
                      "fv-tap relative flex aspect-square flex-col items-center justify-center rounded-xl border transition-colors",
                      STATUS_STYLE[compartment.status] ?? STATUS_STYLE.offline,
                      selected?.compartment?.id === compartment.id && "ring-2 ring-lime ring-offset-2 ring-offset-surface",
                    )}
                  >
                    <span className="fv-display text-[22px] leading-none">{compartment.compartment_number}</span>
                    <span className="mt-1 text-[7.5px] font-bold uppercase tracking-[0.1em] opacity-80">
                      {compartment.status.replaceAll("_", " ")}
                    </span>
                    {compartment.door_status === "open" && (
                      <DoorOpen className="absolute right-1 top-1 h-3 w-3" />
                    )}
                  </button>
                ))}
                {locker.compartments.length === 0 && (
                  <p className="col-span-6 py-4 text-center text-[11px] text-muted-foreground">
                    No compartments registered.
                  </p>
                )}
              </div>
            </section>
          ))}
          {lockers.length === 0 && (
            <p className="rounded-2xl border border-line bg-surface px-4 py-8 text-[11.5px] text-muted-foreground">
              No locker registered. Load demo data from the overview.
            </p>
          )}
        </div>

        <aside className="rounded-2xl border border-line bg-surface p-4">
          {selected ? (
            <>
              <div className="flex items-center justify-between">
                <p className="fv-display text-[26px] leading-none text-chalk">
                  Compartment {selected.compartment.compartment_number}
                </p>
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.12em]",
                    STATUS_STYLE[selected.compartment.status],
                  )}
                >
                  {selected.compartment.status.replaceAll("_", " ")}
                </span>
              </div>

              <dl className="mt-3 space-y-1.5 text-[11px]">
                <Row label="Door" value={selected.compartment.door_status} />
                <Row label="Locker" value={selected.locker.name} />
                <Row label="Hardware" value={selected.locker.connection_status} />
                <Row
                  label="Last event"
                  value={
                    selected.compartment.last_event_at
                      ? formatDateTime(selected.compartment.last_event_at)
                      : "—"
                  }
                />
              </dl>

              {selected.compartment.submission ? (
                <div className="mt-3 rounded-xl border border-line bg-ink/50 p-3">
                  <p className="text-[8.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                    Reservation
                  </p>
                  <p className="mt-1 text-[12px] font-semibold text-chalk">
                    {selected.compartment.submission.title}
                  </p>
                  <p className="text-[10.5px] text-lime/80">
                    for {selected.compartment.submission.artist_name}
                  </p>
                  <p className="mt-1 text-[10px] text-white/40">
                    {selected.compartment.submission.user_name} ·{" "}
                    {selected.compartment.submission.status}
                  </p>
                  {selected.compartment.deposit && (
                    <p className="mt-1.5 border-t border-line pt-1.5 text-[10px] text-white/50">
                      Deposit {formatDateTime(selected.compartment.deposit.deposited_at)} ·{" "}
                      {selected.compartment.deposit.verification_status} ·{" "}
                      {selected.compartment.deposit.similarity_score == null ? selected.compartment.deposit.verification_status : selected.compartment.deposit.similarity_score+"% match"}
                    </p>
                  )}
                  <Link
                    to="/admin/verify/$depositId"
                    params={{ depositId: selected.compartment.deposit?.id ?? "" }}
                    className={cn(
                      "mt-2 inline-block text-[9.5px] font-bold uppercase tracking-[0.12em] text-lime",
                      !selected.compartment.deposit && "pointer-events-none opacity-30",
                    )}
                  >
                    Open verification
                  </Link>
                </div>
              ) : (
                <p className="mt-3 rounded-xl border border-line bg-ink/50 px-3 py-3 text-[10.5px] text-muted-foreground">
                  No reservation in this compartment.
                </p>
              )}

              <div className="mt-3 space-y-2">
                <input
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Hardware fault description"
                  className="h-9 w-full rounded-lg border border-line bg-ink px-2 text-[11px] text-chalk placeholder:text-muted-foreground"
                />
                <button
                  onClick={() =>
                    errorMutation.mutate({
                      locker_id: selected.locker.id,
                      compartment_id: selected.compartment.id,
                      message: message || "Compartment marked out of service",
                    })
                  }
                  className="fv-tap flex w-full items-center justify-center gap-2 rounded-lg border border-err/40 bg-err/10 px-3 py-2 text-[9.5px] font-bold uppercase tracking-[0.12em] text-err"
                >
                  <AlertTriangle className="h-3 w-3" /> Mark out of service
                </button>
                <button
                  onClick={() => releaseMutation.mutate(selected.compartment.id)}
                  disabled={releaseMutation.isPending}
                  className="fv-tap flex w-full items-center justify-center gap-2 rounded-lg border border-line px-3 py-2 text-[9.5px] font-bold uppercase tracking-[0.12em] text-chalk disabled:opacity-40"
                >
                  {releaseMutation.isPending && <Loader2 className="h-3 w-3 animate-spin" />}
                  Release compartment
                </button>
                {releaseMutation.error && (
                  <p className="text-[10px] leading-relaxed text-err">{releaseMutation.error.message}</p>
                )}
              </div>
            </>
          ) : (
            <div className="flex h-full min-h-[220px] flex-col items-center justify-center text-center">
              <p className="fv-display text-[20px] text-chalk">Select a compartment</p>
              <p className="mt-1 max-w-[240px] text-[11px] leading-relaxed text-muted-foreground">
                Reservation, destination artist, door state and the latest sensor reading appear here.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold uppercase tracking-[0.06em] text-chalk">{value}</dd>
    </div>
  );
}
