import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, FlaskConical, KeyRound, Loader2, ScanLine } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminShell";
import GcvResultPanel from "@/components/admin/GcvResultPanel";
import VisionServiceCard from "@/components/admin/VisionServiceCard";
import { base44 } from "@/api/base44Client";
import {
  getVisionEngine,
  runSimilarityTest,
  runVisionPlayground,
  saveService,
  testVisionConnection,
} from "@/lib/api/vision";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/vision")({
  loader: () => getVisionEngine(),
  head: () => ({ meta: [{ title: "Vision Engine — FANVAULT staff" }] }),
  component: VisionPage,
});

const SERVICES = [
  { type: "object_classification", label: "Object classification", description: "Predicts the object category from the submission photo." },
  { type: "ocr", label: "Optical character recognition", description: "Reads visible text and detects artist names." },
  { type: "similarity", label: "Image similarity", description: "Compares the approved reference with the deposited object." },
  { type: "moderation", label: "Content moderation", description: "Flags visible content that breaks the submission rules." },
];

function VisionPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const save = useServerFn(saveService);
  const test = useServerFn(testVisionConnection);
  const runAnalysis = useServerFn(runVisionPlayground);
  const runCompare = useServerFn(runSimilarityTest);

  const [savingType, setSavingType] = useState(null);
  const [testingType, setTestingType] = useState(null);

  const [imageUri, setImageUri] = useState(null);
  const [category, setCategory] = useState("Drawing");
  const [analysis, setAnalysis] = useState(null);
  const [running, setRunning] = useState(false);

  const [imageA, setImageA] = useState(null);
  const [imageB, setImageB] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [comparing, setComparing] = useState(false);

  const upload = async (file, setter) => {
    if (!file) return;
    const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
    setter(file_uri);
  };

  return (
    <div>
      <AdminPageHeader
        kicker="Integration centre"
        title="VISION ENGINE"
        description="Connect a real computer-vision service, or run clearly labelled demo responses. Nothing here certifies that an object is physically safe."
        actions={
          <span
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.14em]",
              data.keyConfigured ? "border-ok/40 bg-ok/10 text-ok" : "border-warn/40 bg-warn/10 text-warn",
            )}
          >
            <KeyRound className="h-3 w-3" />
            {data.keyConfigured ? "API key stored" : "No API key"}
          </span>
        }
      />

      <div className="mb-4 rounded-2xl border border-line bg-surface p-4">
        <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.12em] text-lime">
          <KeyRound className="h-3.5 w-3.5" /> Credentials
        </p>
        <p className="mt-1.5 text-[11px] leading-relaxed text-white/55">
          API keys are stored as app secrets (<span className="font-mono text-white/70">GCV_SERVICE_KEY</span>)
          and are never sent to the browser or shown again after saving. Set or rotate them in Settings →
          Secrets. Endpoints and models are saved per service below.
        </p>
        {!data.keyConfigured && (
          <p className="mt-2 flex items-start gap-1.5 text-[10.5px] text-warn">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
            Without a key, live mode will fail — the app never silently falls back to simulated results.
          </p>
        )}
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        {SERVICES.map((service) => (
          <VisionServiceCard
            key={service.type}
            type={service.type}
            label={service.label}
            description={service.description}
            data={data.services[service.type]}
            saving={savingType === service.type}
            testing={testingType === service.type}
            onSave={async (type, payload) => {
              setSavingType(type);
              try {
                await save({ data: { ...payload, service_type: type } });
                await router.invalidate();
              } finally {
                setSavingType(null);
              }
            }}
            onTest={async (type) => {
              setTestingType(type);
              try {
                const result = await test({ data: { service_type: type } });
                await router.invalidate();
                return result;
              } finally {
                setTestingType(null);
              }
            }}
          />
        ))}
      </div>

      <section
        className={`mt-3 rounded-2xl border p-4 ${
          data.gcv?.configured ? "border-ok/30 bg-ok/[0.06]" : "border-warn/30 bg-warn/[0.06]"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <p
            className={`flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] ${
              data.gcv?.configured ? "text-ok" : "text-warn"
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5" /> Google Cloud Vision
          </p>
          <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[8px] font-bold uppercase tracking-[0.1em] text-white/50">
            {data.gcv?.configured ? "live" : "not configured"}
          </span>
        </div>
        <p className="mt-1 text-[10.5px] leading-relaxed text-white/50">
          {data.gcv?.configured
            ? "Connected through the GCV_SERVICE_KEY secret. The key is read only inside the server worker and never reaches the browser."
            : "Add the GCV_SERVICE_KEY secret to enable live recognition. Until then the engine answers with clearly labelled demo results."}
        </p>
        <div className="mt-2 flex flex-wrap gap-1">
          {(data.gcv?.features ?? []).map((feature) => (
            <span
              key={feature}
              className="rounded-full border border-line bg-ink/60 px-2 py-0.5 font-mono text-[8.5px] text-white/55"
            >
              {feature}
            </span>
          ))}
        </div>
        <p className="mt-2 text-[9.5px] leading-relaxed text-white/35">
          Recognition is never proof of physical safety — staff clearance stays mandatory. Image-to-image
          similarity needs a separate comparison service; Google Cloud Vision cannot compare two images.
        </p>
      </section>

      <section className="mt-5 rounded-2xl border border-line bg-surface p-4">
        <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.12em] text-lime">
          <FlaskConical className="h-3.5 w-3.5" /> Testing playground
        </p>
        <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">
          Values below are exactly what the connected service returned (or a clearly labelled demo
          response when the service is in demo mode).
        </p>

        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <div className="rounded-xl border border-line bg-ink/40 p-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-chalk">Object recognition</p>
            <input
              type="file"
              accept="image/*"
              onChange={(event) => upload(event.target.files?.[0], setImageUri)}
              className="mt-2 w-full text-[10.5px] text-white/60 file:mr-2 file:rounded-full file:border-0 file:bg-lime file:px-3 file:py-1.5 file:text-[9.5px] file:font-bold file:uppercase file:tracking-[0.1em] file:text-ink"
            />
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="mt-2 h-8 w-full rounded-lg border border-line bg-ink px-2 text-[11px] text-chalk focus:outline-none"
            >
              {["Drawing", "Illustration", "Poster", "Letter", "Photograph", "Handmade card", "Paper artwork"].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <button
              onClick={async () => {
                if (!imageUri) return;
                setRunning(true);
                try {
                  setAnalysis(await runAnalysis({ data: { service_type: "object_classification", image: imageUri, declared_category: category } }));
                } finally {
                  setRunning(false);
                }
              }}
              disabled={!imageUri || running}
              className="fv-tap mt-2 flex w-full items-center justify-center gap-1.5 rounded-full bg-lime py-2 text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink disabled:opacity-40"
            >
              {running ? <Loader2 className="h-3 w-3 animate-spin" /> : <ScanLine className="h-3 w-3" />} Run recognition
            </button>

            {analysis && (
              <div className="mt-2.5 space-y-1.5">
                <span
                  className={cn(
                    "inline-block rounded-full border px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.1em]",
                    analysis.simulated
                      ? "border-warn/40 bg-warn/10 text-warn"
                      : analysis.ok
                        ? "border-ok/40 bg-ok/10 text-ok"
                        : "border-err/40 bg-err/10 text-err",
                  )}
                >
                  {analysis.simulated ? "Simulated (demo mode)" : analysis.ok ? "Live response" : "Failed"}
                </span>
                {analysis.analysis && <GcvResultPanel result={analysis.analysis} />}
                {analysis.normalized && (
                  <dl className="grid grid-cols-2 gap-1 text-[10px]">
                    {Object.entries(analysis.normalized).map(([key, value]) => (
                      <div key={key} className="rounded border border-line/70 px-1.5 py-1">
                        <dt className="text-[8px] uppercase tracking-[0.08em] text-muted-foreground">{key}</dt>
                        <dd className="truncate text-chalk">{String(value)}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {analysis.error && <p className="text-[10px] text-err">{analysis.error}</p>}
                <pre className="max-h-32 overflow-auto rounded-lg border border-line bg-ink p-2 text-[9px] leading-relaxed text-white/50">
                  {JSON.stringify(analysis.raw ?? analysis.normalized, null, 2)}
                </pre>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-line bg-ink/40 p-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-chalk">Similarity comparison</p>
            <input
              type="file"
              accept="image/*"
              onChange={(event) => upload(event.target.files?.[0], setImageA)}
              className="mt-2 w-full text-[10.5px] text-white/60 file:mr-2 file:rounded-full file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-[9.5px] file:font-bold file:uppercase file:tracking-[0.1em] file:text-chalk"
            />
            <input
              type="file"
              accept="image/*"
              onChange={(event) => upload(event.target.files?.[0], setImageB)}
              className="mt-1.5 w-full text-[10.5px] text-white/60 file:mr-2 file:rounded-full file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-[9.5px] file:font-bold file:uppercase file:tracking-[0.1em] file:text-chalk"
            />
            <button
              onClick={async () => {
                if (!imageA || !imageB) return;
                setComparing(true);
                try {
                  setComparison(await runCompare({ data: { image_a: imageA, image_b: imageB } }));
                } finally {
                  setComparing(false);
                }
              }}
              disabled={!imageA || !imageB || comparing}
              className="fv-tap mt-2 flex w-full items-center justify-center gap-1.5 rounded-full border border-lime/50 py-2 text-[9.5px] font-bold uppercase tracking-[0.12em] text-lime disabled:opacity-40"
            >
              {comparing ? <Loader2 className="h-3 w-3 animate-spin" /> : null} Compare images
            </button>

            {comparison && (
              <div className="mt-2.5">
                <span
                  className={cn(
                    "inline-block rounded-full border px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.1em]",
                    comparison.simulated
                      ? "border-warn/40 bg-warn/10 text-warn"
                      : comparison.ok
                        ? "border-ok/40 bg-ok/10 text-ok"
                        : "border-err/40 bg-err/10 text-err",
                  )}
                >
                  {comparison.simulated ? "Simulated (demo mode)" : comparison.ok ? "Live response" : "Failed"}
                </span>
                {comparison.normalized && (
                  <p className="mt-1 text-[10.5px] text-chalk">
                    Similarity {Math.round(comparison.normalized.visual_similarity_score * 100)}% ·{" "}
                    {comparison.normalized.verification_result} · staff clearance still required
                  </p>
                )}
                {comparison.error && <p className="mt-1 text-[10px] text-err">{comparison.error}</p>}
                <pre className="mt-1.5 max-h-32 overflow-auto rounded-lg border border-line bg-ink p-2 text-[9px] leading-relaxed text-white/50">
                  {JSON.stringify(comparison.raw ?? comparison.normalized, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-line bg-surface">
        <div className="border-b border-line px-4 py-3">
          <p className="fv-kicker text-lime">Request log</p>
        </div>
        <div className="divide-y divide-line/70">
          {data.logs.map((log) => (
            <div key={log.id} className="flex items-center gap-3 px-4 py-2">
              <span
                className={cn(
                  "h-1.5 w-1.5 shrink-0 rounded-full",
                  log.status === "success" && "bg-ok",
                  log.status === "error" && "bg-err",
                  log.status === "simulated" && "bg-warn",
                )}
              />
              <p className="min-w-0 flex-1 truncate text-[10.5px] text-white/60">
                <span className="font-semibold text-chalk">{log.service_type}</span> · {log.detail}
              </p>
              <span className="shrink-0 text-[9px] tabular-nums text-white/30">{log.response_time ?? 0} ms</span>
            </div>
          ))}
          {data.logs.length === 0 && (
            <p className="px-4 py-5 text-[11px] text-muted-foreground">No requests recorded yet.</p>
          )}
        </div>
      </section>
    </div>
  );
}