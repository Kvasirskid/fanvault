import { ShieldCheck, ScanLine, Fingerprint, Lock } from "lucide-react";

const LAYERS = [
  {
    icon: ScanLine,
    title: "Digital image screening",
    body: "Every uploaded photo is checked for category, visible text and duplicate submissions.",
  },
  {
    icon: Fingerprint,
    title: "Mandatory physical inspection",
    body: "Authorised staff inspect the real object before any locker access is granted.",
  },
  {
    icon: Lock,
    title: "In-locker consistency check",
    body: "The deposited object is compared with the approved reference photograph and weight.",
  },
  {
    icon: ShieldCheck,
    title: "Final staff clearance",
    body: "Nothing reaches an artist without a person confirming it. The locker never delivers on its own.",
  },
];

export default function SecurityBand() {
  return (
    <section className="px-5 py-10">
      <div className="relative overflow-hidden rounded-3xl border border-lime/25 bg-[linear-gradient(160deg,rgba(196,255,0,0.09),rgba(113,60,255,0.10)_55%,rgba(8,9,12,0)_85%)] p-5">
        <div className="fv-grid-lines pointer-events-none absolute inset-0 opacity-40" />
        <div className="relative">
          <p className="fv-kicker text-lime">Four independent layers</p>
          <h2 className="fv-display mt-2 text-[30px] leading-[0.9] text-chalk">
            Every creation is checked.
            <br />
            <span className="text-lime">Every delivery is controlled.</span>
          </h2>

          <ul className="mt-6 space-y-4">
            {LAYERS.map((layer, i) => {
              const Icon = layer.icon;
              return (
                <li key={layer.title} className="flex gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-lime/25 bg-ink/60">
                    <Icon className="h-4 w-4 text-lime" strokeWidth={1.9} />
                  </div>
                  <div>
                    <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-chalk">
                      <span className="mr-1.5 text-lime/70">0{i + 1}</span>
                      {layer.title}
                    </p>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-white/50">{layer.body}</p>
                  </div>
                </li>
              );
            })}
          </ul>

          <p className="mt-5 border-t border-white/10 pt-4 text-[11px] leading-relaxed text-white/45">
            Visual image checks are preliminary only. Physical inspection by staff is mandatory, and
            no automated score can certify that an object is safe.
          </p>
        </div>
      </div>
    </section>
  );
}