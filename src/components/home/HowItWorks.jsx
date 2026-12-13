const STEPS = [
  { n: "01", title: "Create something", body: "Draw, write, print, photograph. Paper-based only in this MVP." },
  { n: "02", title: "Submit a photo", body: "One clear front photo, plus angles if the object needs them." },
  { n: "03", title: "Get approved", body: "Staff review the submission and confirm it matches the rules." },
  { n: "04", title: "Unlock your FANVAULT", body: "Selected fans get a single-use pass and a compartment." },
];

export default function HowItWorks() {
  return (
    <section className="px-5 pb-10">
      <div className="border-t border-line pt-6">
        {STEPS.map((step) => (
          <div
            key={step.n}
            className="group flex items-start gap-4 border-b border-line/70 py-4 last:border-b-0"
          >
            <span className="fv-display w-9 shrink-0 text-[22px] leading-none text-lime/40 transition-colors group-hover:text-lime">
              {step.n}
            </span>
            <div>
              <p className="fv-display text-[19px] leading-none text-chalk">{step.title}</p>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-white/45">{step.body}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}