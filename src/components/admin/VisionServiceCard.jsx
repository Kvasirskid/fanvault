import { useState } from "react";
import { CheckCircle2, Loader2, PlugZap, Save, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const MODES = [
  { id: "live", label: "Live", tone: "border-ok/50 bg-ok/10 text-ok" },
  { id: "demo", label: "Demo", tone: "border-warn/50 bg-warn/10 text-warn" },
  { id: "manual", label: "Manual", tone: "border-line bg-white/5 text-white/60" },
];

export default function VisionServiceCard({ type, label, description, data, onSave, onTest, saving, testing }) {
  const service = data.service ?? {};
  const [form, setForm] = useState({
    provider_name: service.provider_name ?? "",
    endpoint: service.endpoint ?? "",
    model_identifier: service.model_identifier ?? "",
    auth_method: service.auth_method ?? "bearer",
    timeout_ms: service.timeout_ms ?? 20000,
    cost_per_call: service.cost_per_call ?? 0,
    enabled: Boolean(service.enabled),
    mode: service.mode ?? "demo",
  });
  const [result, setResult] = useState(null);

  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[12.5px] font-semibold text-chalk">{label}</p>
          <p className="mt-0.5 text-[10px] leading-relaxed text-muted-foreground">{description}</p>
        </div>
        <div className="flex shrink-0 gap-1">
          {MODES.map((mode) => (
            <button
              key={mode.id}
              onClick={() => set("mode", mode.id)}
              className={cn(
                "rounded-full border px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.1em]",
                form.mode === mode.id ? mode.tone : "border-line text-white/35",
              )}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
          Provider
          <input
            value={form.provider_name}
            onChange={(event) => set("provider_name", event.target.value)}
            placeholder="e.g. Custom YOLO service"
            className="mt-1 h-9 w-full rounded-lg border border-line bg-ink px-2.5 text-[11.5px] text-chalk placeholder:text-white/25 focus:border-lime/50 focus:outline-none"
          />
        </label>
        <label className="text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
          Model identifier
          <input
            value={form.model_identifier}
            onChange={(event) => set("model_identifier", event.target.value)}
            placeholder="e.g. fanvault-vision-v1"
            className="mt-1 h-9 w-full rounded-lg border border-line bg-ink px-2.5 text-[11.5px] text-chalk placeholder:text-white/25 focus:border-lime/50 focus:outline-none"
          />
        </label>
        <label className="text-[9px] uppercase tracking-[0.12em] text-muted-foreground sm:col-span-2">
          API endpoint
          <input
            value={form.endpoint}
            onChange={(event) => set("endpoint", event.target.value)}
            placeholder={data.effective_endpoint || "https://your-service.example.com"}
            className="mt-1 h-9 w-full rounded-lg border border-line bg-ink px-2.5 font-mono text-[11px] text-chalk placeholder:text-white/25 focus:border-lime/50 focus:outline-none"
          />
        </label>
        <label className="text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
          Auth method
          <select
            value={form.auth_method}
            onChange={(event) => set("auth_method", event.target.value)}
            className="mt-1 h-9 w-full rounded-lg border border-line bg-ink px-2.5 text-[11.5px] text-chalk focus:border-lime/50 focus:outline-none"
          >
            <option value="bearer">Bearer token</option>
            <option value="api_key_header">API key header</option>
            <option value="none">None</option>
          </select>
        </label>
        <label className="text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
          Timeout (ms)
          <input
            type="number"
            value={form.timeout_ms}
            onChange={(event) => set("timeout_ms", Number(event.target.value))}
            className="mt-1 h-9 w-full rounded-lg border border-line bg-ink px-2.5 text-[11.5px] text-chalk focus:border-lime/50 focus:outline-none"
          />
        </label>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg border border-line bg-ink/50 px-2 py-1.5">
          <p className="text-[8px] uppercase tracking-[0.1em] text-muted-foreground">Requests</p>
          <p className="text-[12px] font-semibold tabular-nums text-chalk">{data.total}</p>
        </div>
        <div className="rounded-lg border border-line bg-ink/50 px-2 py-1.5">
          <p className="text-[8px] uppercase tracking-[0.1em] text-muted-foreground">Avg</p>
          <p className="text-[12px] font-semibold tabular-nums text-chalk">{data.avg_response} ms</p>
        </div>
        <div className="rounded-lg border border-line bg-ink/50 px-2 py-1.5">
          <p className="text-[8px] uppercase tracking-[0.1em] text-muted-foreground">Est. cost</p>
          <p className="text-[12px] font-semibold tabular-nums text-chalk">{data.estimated_cost}</p>
        </div>
        <div className="rounded-lg border border-line bg-ink/50 px-2 py-1.5">
          <p className="text-[8px] uppercase tracking-[0.1em] text-muted-foreground">Last OK</p>
          <p className="truncate text-[10px] font-semibold text-chalk">
            {data.last_success_at ? new Date(data.last_success_at).toLocaleString("en-GB", { timeZone: "UTC" }) : "—"}
          </p>
        </div>
      </div>

      {data.last_error && (
        <p className="mt-2 rounded-lg border border-err/30 bg-err/10 px-2 py-1.5 text-[10px] text-err">
          Last error: {data.last_error}
        </p>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <button
          onClick={() => onSave(type, { id: service.id, ...form })}
          disabled={saving}
          className="fv-tap flex items-center gap-1.5 rounded-full bg-lime px-3 py-1.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink disabled:opacity-40"
        >
          {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />} Save
        </button>
        <button
          onClick={async () => {
            try {
              setResult(await onTest(type));
            } catch (error) {
              setResult({ ok: false, error: error.message });
            }
          }}
          disabled={testing}
          className="fv-tap flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-chalk disabled:opacity-40"
        >
          {testing ? <Loader2 className="h-3 w-3 animate-spin" /> : <PlugZap className="h-3 w-3 text-lime" />} Test connection
        </button>
        <label className="ml-auto flex items-center gap-1.5 text-[9.5px] uppercase tracking-[0.1em] text-muted-foreground">
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(event) => set("enabled", event.target.checked)}
            className="h-3.5 w-3.5 accent-[#C4FF00]"
          />
          Enabled
        </label>
      </div>

      {result && (
        <p
          className={cn(
            "mt-2 flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10px]",
            result.ok ? "border-ok/30 bg-ok/10 text-ok" : "border-err/30 bg-err/10 text-err",
          )}
        >
          {result.ok ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
          {result.ok
            ? `Connected — HTTP ${result.status ?? 200} in ${result.response_time ?? 0} ms`
            : result.error}
        </p>
      )}
    </section>
  );
}