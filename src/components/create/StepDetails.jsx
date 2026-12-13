import { cn } from "@/lib/utils";

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
        {label}
      </span>
      <div className="mt-1.5">{children}</div>
      {hint && <span className="mt-1 block text-[10px] text-white/30">{hint}</span>}
    </label>
  );
}

const inputClass =
  "w-full rounded-xl border border-line bg-surface px-3 py-3 text-[13px] text-chalk placeholder:text-muted-foreground focus:border-lime/50 focus:outline-none focus:ring-1 focus:ring-lime/30";

export default function StepDetails({ details, setDetails, categories }) {
  const set = (key) => (event) => setDetails({ ...details, [key]: event.target.value });

  return (
    <div className="px-5 pb-8 pt-5">
      <h1 className="fv-display text-[38px] leading-[0.85] text-chalk">
        TELL US
        <br />
        <span className="text-lime">WHAT IT IS</span>
      </h1>

      <div className="mt-5 space-y-4">
        <Field label="Creation title">
          <input
            value={details.title}
            onChange={set("title")}
            maxLength={120}
            placeholder="Hand-drawn poster for KAIRO"
            className={inputClass}
          />
        </Field>

        <Field label="Short description">
          <textarea
            value={details.description}
            onChange={set("description")}
            rows={3}
            maxLength={1200}
            placeholder="What did you make, and what is it about?"
            className={cn(inputClass, "resize-none")}
          />
        </Field>

        <Field label="Object category">
          <div className="flex flex-wrap gap-1.5">
            {categories.map((category) => (
              <button
                key={category}
                onClick={() => setDetails({ ...details, category })}
                className={cn(
                  "fv-tap rounded-full border px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.1em]",
                  details.category === category
                    ? "border-lime bg-lime text-ink"
                    : "border-line bg-surface text-muted-foreground",
                )}
              >
                {category}
              </button>
            ))}
          </div>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Materials">
            <input
              value={details.materials}
              onChange={set("materials")}
              maxLength={200}
              placeholder="Ink, marker, paper"
              className={inputClass}
            />
          </Field>
          <Field label="Dimensions">
            <input
              value={details.dimensions}
              onChange={set("dimensions")}
              maxLength={80}
              placeholder="21 × 29.7 cm"
              className={inputClass}
            />
          </Field>
        </div>

        <Field label="Private message to the artist" hint="Never published. Only staff handling delivery can read it.">
          <textarea
            value={details.message}
            onChange={set("message")}
            rows={3}
            maxLength={1500}
            placeholder="Optional"
            className={cn(inputClass, "resize-none")}
          />
        </Field>
      </div>
    </div>
  );
}