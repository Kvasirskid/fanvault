import { QRCodeSVG } from "qrcode.react";
import { Lock, MapPin, QrCode } from "lucide-react";
import MediaImage from "@/components/app/MediaImage";
import Wordmark from "@/components/brand/Wordmark";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

function passState(pass) {
  if (!pass) return { key: "none", label: "Not issued" };
  if (pass.revoked) return { key: "revoked", label: "Revoked" };
  if (pass.used_at) return { key: "used", label: "Used" };
  if (pass.expires_at && new Date(pass.expires_at).getTime() < Date.now())
    return { key: "expired", label: "Expired" };
  if (!pass.authorized) return { key: "locked", label: "Awaiting physical inspection" };
  return { key: "active", label: "Active · ready to deposit" };
}

const STATE_TONE = {
  active: "text-lime border-lime/40 bg-lime/10",
  locked: "text-warn border-warn/40 bg-warn/10",
  used: "text-muted-foreground border-line bg-white/5",
  revoked: "text-err border-err/40 bg-err/10",
  expired: "text-err border-err/40 bg-err/10",
  none: "text-muted-foreground border-line bg-white/5",
};

export default function AccessPass({ submission, pass, locker, sponsor }) {
  const state = passState(pass);
  const usable = state.key === "active" && submission.status === "ACCESS_AUTHORIZED" && Boolean(pass.token);

  return (
    <div className="relative overflow-hidden rounded-3xl border border-lime/30 bg-[linear-gradient(165deg,#101216,#08090C_60%)]">
      <div className="fv-ticket-shine pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="relative p-5">
        <div className="flex items-center justify-between">
          <Wordmark size="sm" />
          <span className="rounded-full border border-lime/40 bg-lime/10 px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.18em] text-lime">
            Access pass
          </span>
        </div>

        <h2 className="fv-display mt-5 text-[34px] leading-[0.85] text-chalk">
          YOU MADE IT
          <br />
          <span className="text-lime">THROUGH.</span>
        </h2>

        <div className="mt-4 flex gap-3">
          <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl border border-white/10">
            <MediaImage
              src={submission.reference_images?.[0]}
              alt={submission.title}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="fv-kicker text-muted-foreground">For</p>
            <p className="fv-display text-[24px] leading-none text-chalk">{submission.artist_name}</p>
            <p className="mt-1.5 truncate text-[11px] text-white/50">{submission.title}</p>
            <p className="mt-1 font-mono text-[9.5px] uppercase tracking-wider text-white/30">
              ID {submission.id.slice(0, 8).toUpperCase()}
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-start gap-4">
          <div className="relative shrink-0 rounded-xl bg-white p-2">
            {usable ? (
              <QRCodeSVG value={pass.token} size={120} title="Access pass QR code" />
            ) : (
              <div className="grid h-[120px] w-[120px] place-items-center bg-white/90">
                <QrCode className="h-8 w-8 text-ink/40" />
              </div>
            )}
            {!usable && (
              <div className="absolute inset-0 grid place-items-center rounded-xl bg-ink/40">
                <Lock className="h-6 w-6 text-chalk" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <div
              className={cn(
                "rounded-lg border px-2.5 py-1.5 text-[9.5px] font-bold uppercase tracking-[0.12em]",
                STATE_TONE[state.key],
              )}
            >
              {state.label}
            </div>
            <div>
              <p className="text-[8.5px] uppercase tracking-[0.14em] text-white/35">Deposit location</p>
              <p className="flex items-start gap-1 text-[10.5px] leading-snug text-white/70">
                <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-lime/70" />
                {locker?.location_label || "Awaiting assignment"}
              </p>
            </div>
            <div>
              <p className="text-[8.5px] uppercase tracking-[0.14em] text-white/35">Deposit before</p>
              <p className="text-[10.5px] font-semibold text-white/70">
                {formatDate(pass?.expires_at || submission.deposit_deadline)}
              </p>
            </div>
          </div>
        </div>

        {pass && (
          <div className="mt-4 rounded-lg border border-line bg-ink/60 px-2.5 py-2">
            <p className="text-[8.5px] uppercase tracking-[0.14em] text-white/35">Manual code · demo entry</p>
            <p className="mt-0.5 break-all font-mono text-[9.5px] text-white/55">{pass.token}</p>
          </div>
        )}

        <div className="mt-4 flex items-start gap-2 border-t border-white/10 pt-3">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" />
          <p className="text-[10px] leading-relaxed text-white/45">
            Physical inspection required before access. This pass opens one compartment once, after staff approval,
            and cannot be reused.
          </p>
        </div>

        {pass?.used_at && <p className="mt-2 text-[9.5px] text-white/30">Used {formatDateTime(pass.used_at)}</p>}

        {sponsor && (
          <p className="mt-3 text-[8.5px] uppercase tracking-[0.16em] text-white/25">Powered by {sponsor.name}</p>
        )}
      </div>
    </div>
  );
}
