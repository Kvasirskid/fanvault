import { createFileRoute, useRouter } from "@tanstack/react-router";
import MediaImage from "@/components/app/MediaImage";
import { verificationResult } from "@/lib/api/hardware";

export const Route = createFileRoute("/_authed/_app/verification/$id")({
  loader: ({ params }) => verificationResult({ data: { id: params.id } }),
  component: Comparison,
});
function Comparison() {
  const q = Route.useLoaderData();
  const router = useRouter();
  const color =
    q.result === "VISUALLY CONSISTENT"
      ? "text-lime"
      : q.result === "OBJECT MISMATCH"
        ? "text-red-400"
        : "text-orange-400";
  const m = q.metrics;
  return (
    <main className="session-record-block mx-auto max-w-3xl space-y-5 px-5 py-8 text-xs">
      <button className="text-lime" onClick={() => router.history.back()}>
        ← Back
      </button>
      <p className="fv-kicker">
        {q.demo ? "Local demo · " : ""}Verification report
      </p>
      <h1 className={"fv-display text-4xl " + color}>{q.result}</h1>
      <p>
        {m.manual_review
          ? "Flagged for manual review."
          : "Visual consistency recorded."}{" "}
        Physical safety requires separate staff clearance.
      </p>
      <div className="grid grid-cols-2 gap-3">
        {[
          ["Original", q.original],
          ["ESP32-CAM", q.capture],
        ].map(([label, src]) => (
          <figure key={label}>
            <MediaImage
              className="aspect-square w-full rounded-xl bg-surface object-contain"
              src={src}
              fittingType="fit"
              alt={label}
            />
            <figcaption className="mt-2 text-muted-foreground">
              {label}
            </figcaption>
          </figure>
        ))}
      </div>
      <section className="space-y-3 rounded-xl border border-line bg-surface p-4">
        <h2 className="font-bold">{m.method}</h2>
        <p>
          Features {m.features_a} / {m.features_b} · Matches {m.matches} ·
          Inliers {m.inliers} · Hash distance {m.hash_distance} / 63
        </p>
        {q.visualization && (
          <img
            className="w-full rounded-lg"
            src={q.visualization}
            alt="Geometrically consistent feature pairs"
          />
        )}
      </section>
      <div className="space-y-1 break-all text-muted-foreground">
        <p>
          {q.device} · Capture received · {new Date(q.time).toISOString()}
        </p>
        <p>Submission {q.id}</p>
        <p>Session {q.session}</p>
      </div>
    </main>
  );
}
