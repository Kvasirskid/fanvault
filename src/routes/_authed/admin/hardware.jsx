import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { Camera } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminShell";
import MediaImage from "@/components/app/MediaImage";
import { hardware } from "@/lib/api/hardware";

export const Route = createFileRoute("/_authed/admin/hardware")({
  component: Station,
});
const date = (t) =>
  t
    ? new Date(t).toLocaleString("en-GB", { timeZone: "Europe/Bucharest" }) +
      " EET/EEST"
    : "—";
const panel = "rounded-2xl border border-line bg-white/[.025] p-5";
const button =
  "rounded-full border border-line px-4 py-3 text-xs font-bold hover:border-lime disabled:opacity-40";
function Station() {
  const request = useServerFn(hardware);
  const query = useQuery({
    queryKey: ["camera"],
    queryFn: () => request({ data: { action: "read" } }),
    refetchInterval: 1500,
    gcTime: 0,
  });
  const c = query.data?.station;
  const result = query.data?.result;
  const command = useMutation({
    mutationFn: (action) => request({ data: { action, id: c?.id || "" } }),
    onSuccess: () => query.refetch(),
  });
  const [count, setCount] = useState(0);
  const [countSession, setCountSession] = useState("");
  const [demo, setDemo] = useState(false);
  const { mutate } = command;
  useEffect(() => {
    if (!count) return;
    if (c?.phase !== "object" || c.id !== countSession) {
      setCount(0);
      return;
    }
    const timer = setTimeout(() => {
      if (count === 1) mutate("capture");
      setCount(count - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [count, countSession, c?.phase, c?.id, mutate]);
  const expired = c && Date.parse(c.expires_at) < Date.now();
  const busy =
    ["test", "photo", "scan", "object", "capture", "saving", "validating"].includes(
      c?.phase,
    ) && !expired;
  const status = query.isError
    ? "Backend unavailable"
    : c?.error === "Camera unavailable"
      ? "Offline"
      : c?.error === "Original unavailable" ? "Unconfirmed"
      : c?.seen && Date.now() - Date.parse(c.seen) < 9000
        ? "Recently connected"
        : "Unconfirmed";
  const preview = result?.capture || c?.preview;
  const metrics = result?.metrics;
  return (
    <main className="space-y-5 text-sm">
      <AdminPageHeader
        kicker={
          "ESP32-CAM · " + (query.data?.demo ? "LOCAL DEMO" : "Staff station")
        }
        title={demo ? "Hardware verification demo" : "Hardware Settings"}
        actions={
          <button className={button} onClick={() => setDemo(!demo)}>
            {demo ? "Hardware Settings" : "Open demonstration"}
          </button>
        }
      />
      {demo && (
        <div className={panel}>
          On the participant phone,{" "}
          <Link to="/create" className="text-lime">
            submit a drawing
          </Link>{" "}
          and choose demo authorization. On this console start scanning, show
          the QR, then present the drawing.{" "}
          {query.data?.demo
            ? "Demo checks cannot open a locker."
            : "Demo authorization is disabled."}
        </div>
      )}
      <div className="grid gap-3 text-xs sm:grid-cols-3">
        <div className={panel}>
          Camera · {status}
          <p className="mt-2 text-muted-foreground">
            {c?.address || "Test connection to read address"}
          </p>
        </div>
        <div className={panel}>
          Last capture<p className="mt-2">{date(c?.last_capture)}</p>
        </div>
        <div className={panel}>
          {c?.device} ·{" "}
          {expired && busy === false && !result
            ? "Expired"
            : c?.phase || "Idle"}
          <p className="mt-2 break-all text-muted-foreground">{c?.id}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {Object.entries({
          test: "Test connection",
          photo: "Capture photo",
          scan: "Start QR scanning",
        }).map(([action, label]) => (
          <button
            key={action}
            disabled={busy || command.isPending || !query.data}
            className={button}
            onClick={() => mutate(action)}
          >
            {label}
          </button>
        ))}
        <button
          className={button + " bg-lime text-ink"}
          disabled={
            !!count || expired || c?.phase !== "object" || command.isPending
          }
          onClick={() => {setCountSession(c.id);setCount(3);}}
        >
          Start object verification
        </button>
        <button
          className={button}
          disabled={!c || command.isPending || c.phase === "saving"}
          onClick={() => {
            setCount(0);
            mutate("stop");
          }}
        >
          Stop camera session
        </button>
      </div>
      {(command.error || query.error || c?.error) && (
        <p role="alert" className="text-orange-400">
          {command.error?.message || query.error?.message || c.error}
        </p>
      )}
      {c?.phase === "scan" && !expired && (
        <div role="status" className="space-y-2">
          <p className="fv-kicker text-lime">Scanning for an artwork QR</p>
          <p>Tap the artwork QR on the phone to enlarge it. Center one code in the frame and keep the white border visible.</p>
        </div>
      )}
      {c?.phase === "scan" && expired && (
        <p role="status" className="text-orange-400">
          Scan expired. Select Start QR scanning to try again.
        </p>
      )}
      {c?.original && (
        <h2 className="fv-display text-3xl">
          {c.title} · {c.artist}
        </h2>
      )}
      {c?.phase === "object" && !expired && (
        <p className="fv-kicker text-lime">
          PLACE YOUR CREATION IN THE VERIFICATION AREA
        </p>
      )}
      {(count > 0 ||
        c?.phase === "capture" ||
        (command.isPending && command.variables === "capture")) && (
        <p role="status" className="fv-display text-center text-6xl text-lime">
          {count || "CAPTURING"}
        </p>
      )}
      <div
        className={
          "grid gap-3 session-record-block " +
          (c?.original ? "grid-cols-2" : "")
        }
      >
        {c?.original && (
          <figure className={panel}>
            Original
            <MediaImage
              className="mt-3 aspect-[4/3] w-full object-contain"
              src={c.original}
              alt="Uploaded creation"
              fittingType="fit"
            />
          </figure>
        )}
        <figure className={panel}>
          ESP32-CAM · {result ? "Verification capture" : "Preview"}
          {preview ? (
            <div className="relative mt-3">
              <img
                className="aspect-[4/3] w-full object-contain"
                src={preview}
                alt="Camera frame"
              />
              {c?.phase === "scan" && !expired && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-[12%] left-1/2 aspect-square -translate-x-1/2 rounded-xl border-2 border-lime shadow-[0_0_0_1px_#0008]"
                />
              )}
            </div>
          ) : (
            <div className="grid h-52 place-items-center text-muted-foreground">
              <Camera />
              <span>Waiting for a frame</span>
            </div>
          )}
        </figure>
      </div>
      {result && (
        <section className={panel + " space-y-4"}>
          <h2
            className={
              "fv-display text-4xl " +
              (result.result === "VISUALLY CONSISTENT"
                ? "text-lime"
                : result.result === "OBJECT MISMATCH"
                  ? "text-red-400"
                  : "text-orange-400")
            }
          >
            {result.result}
          </h2>
          <p>
            {metrics.manual_review
              ? "Flagged for staff review"
              : "Awaiting final staff clearance"}{" "}
            · Physical safety requires inspection.
          </p>
          <p className="break-all text-xs text-muted-foreground">
            Submission {result.id} · {date(result.time)}
          </p>
          <Link
            to="/verification/$id"
            params={{ id: result.id }}
            className="block text-lime"
          >
            View comparison →
          </Link>
          <p>{metrics.method}</p>
          <p>
            Features {metrics.features_a} / {metrics.features_b} · Matches{" "}
            {metrics.matches} · Geometric inliers {metrics.inliers} · Hash
            distance {metrics.hash_distance} / 63
          </p>
          {result.visualization && (
            <img
              className="w-full rounded-xl"
              src={result.visualization}
              alt="Geometrically consistent matches"
            />
          )}
        </section>
      )}
    </main>
  );
}
