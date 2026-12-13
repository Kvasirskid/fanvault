import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import QRCode from "qrcode";
import { Download, Loader2, QrCode, Ticket } from "lucide-react";
import { getDemoTickets, seedFestivalDemo } from "@/lib/api/demo";
import { cn } from "@/lib/utils";

const STATUS_TONE = {
  valid: "border-ok/40 bg-ok/10 text-ok",
  expired: "border-err/40 bg-err/10 text-err",
  cancelled: "border-warn/40 bg-warn/10 text-warn",
  invalid: "border-white/20 bg-white/5 text-white/50",
  duplicate: "border-cosmic/50 bg-cosmic/20 text-[#c9b8ff]",
};

export default function DemoTicketPanel() {
  const seed = useServerFn(seedFestivalDemo);
  const fetchTickets = useServerFn(getDemoTickets);
  const [images, setImages] = useState({});
  const [busy, setBusy] = useState(false);

  const { data: tickets = [], refetch } = useQuery({
    queryKey: ["demo-tickets"],
    queryFn: () => fetchTickets(),
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const next = {};
      for (const ticket of tickets) {
        next[ticket.id] = await QRCode.toDataURL(ticket.code, {
          width: 360,
          margin: 1,
          color: { dark: "#08090C", light: "#C4FF00" },
        });
      }
      if (!cancelled) setImages(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [tickets]);

  const generate = async () => {
    setBusy(true);
    try {
      await seed();
      await refetch();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-5 rounded-2xl border border-line bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div>
          <p className="fv-kicker text-lime">Demo tickets</p>
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            Fictional identifiers — scan them in the Festival Pass flow.
          </p>
        </div>
        <button
          onClick={generate}
          disabled={busy}
          className="fv-tap flex shrink-0 items-center gap-1.5 rounded-full border border-lime/40 px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-[0.12em] text-lime disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Ticket className="h-3 w-3" />}
          {tickets.length > 0 ? "Top up" : "Generate"}
        </button>
      </div>

      <div className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">
        {tickets.map((ticket) => (
          <div key={ticket.id} className="rounded-xl border border-line/80 bg-ink/50 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-[10px] font-bold uppercase tracking-[0.1em] text-chalk">
                {ticket.event_name}
              </p>
              <span
                className={cn(
                  "shrink-0 rounded-full border px-1.5 py-0.5 text-[7.5px] font-bold uppercase tracking-[0.1em]",
                  STATUS_TONE[ticket.status] ?? STATUS_TONE.invalid,
                )}
              >
                {ticket.status}
              </span>
            </div>
            <p className="mt-0.5 font-mono text-[10.5px] tracking-[0.12em] text-lime">{ticket.code}</p>
            <p className="text-[9px] uppercase tracking-[0.08em] text-white/35">{ticket.ticket_type}</p>

            <div className="mt-2 flex items-center gap-2">
              {images[ticket.id] ? (
                <img
                  src={images[ticket.id]}
                  alt={`Demo QR ${ticket.code}`}
                  className="h-16 w-16 rounded border border-line"
                />
              ) : (
                <div className="grid h-16 w-16 place-items-center rounded border border-line">
                  <QrCode className="h-4 w-4 text-white/25" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[8px] font-bold uppercase leading-tight tracking-[0.08em] text-warn">
                  Demo ticket — not valid for festival entry
                </p>
                {images[ticket.id] && (
                  <a
                    href={images[ticket.id]}
                    download={`DEMO-TICKET-${ticket.code}.png`}
                    className="fv-tap mt-1 inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[8px] font-bold uppercase tracking-[0.1em] text-white/60"
                  >
                    <Download className="h-2.5 w-2.5" /> PNG
                  </a>
                )}
              </div>
            </div>
          </div>
        ))}
        {tickets.length === 0 && (
          <p className="col-span-full px-1 py-4 text-[11px] text-muted-foreground">
            No demonstration tickets yet — generate the set to run the scanning scenario.
          </p>
        )}
      </div>
    </section>
  );
}