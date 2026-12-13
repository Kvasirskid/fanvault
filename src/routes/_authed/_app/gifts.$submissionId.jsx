import { useEffect } from "react";
import { useRouter } from "@tanstack/react-router";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { AlertTriangle, ArrowLeft, CheckCircle2, ClipboardList, Info, RefreshCw, ScanLine } from "lucide-react";
import MediaImage from "@/components/app/MediaImage";
import StatusPill from "@/components/app/StatusPill";
import SubmissionTimeline from "@/components/gift/SubmissionTimeline";
import PublishToCommunity from "@/components/community/PublishToCommunity";
import AccessPass from "@/components/gift/AccessPass";
import ArtworkCode from "@/components/gift/ArtworkCode";
import { getMySubmission } from "@/lib/api/core";
import { formatDate, formatDateTime } from "@/lib/format";
import { NEXT_ACTION } from "@/lib/statuses";
import { useLang } from "@/lib/i18n";

export const Route = createFileRoute("/_authed/_app/gifts/$submissionId")({
  loader: ({ params }) => getMySubmission({ data: { id: params.submissionId } }),
  head: () => ({ meta: [{ title: "My creation — FANVAULT" }] }),
  component: GiftDetailPage,
});

function GiftDetailPage() {
  const { submissionId } = useParams({ from: "/_authed/_app/gifts/$submissionId" });
  const data = Route.useLoaderData();
  const { submission, pass, deposit, campaign, locker } = data;
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) router.invalidate({ filter: (m) => m.routeId.includes("/gifts") });
    };
    const timer = setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [router]);
  const analysis = submission.analysis_result;
  const { t } = useLang();

  return (
    <div className="pb-10">
      <div className="relative h-[280px]">
        <MediaImage
          src={submission.reference_images?.[0]}
          alt={submission.title}
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-ink/70 via-ink/20 to-ink" />
        <Link
          to="/gifts"
          className="fv-tap absolute left-4 top-4 grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-ink/60 text-chalk backdrop-blur"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div className="absolute inset-x-0 bottom-0 p-5">
          <StatusPill status={submission.status} />
          <h1 className="fv-display mt-2 text-[36px] leading-[0.85] text-chalk">{submission.title}</h1>
          <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-lime/80">for {submission.artist_name}</p>
        </div>
      </div>

      <div className="px-5 pt-4">
        <div className="mb-4 space-y-2 break-words text-xs text-white/75">
          <p className="text-lime">
            {campaign?.event_name || submission.event_id} · {formatDate(submission.created_date)}
          </p>
          <p>{submission.description}</p>
          {analysis && (
            <details>
              <summary>
                Preliminary check · {analysis.provider ?? analysis.mode} · {analysis.verdict?.replaceAll("_", " ")}
              </summary>
              {analysis.labels?.map((l) => (
                <div key={l.name}>
                  {l.name} · {(l.score * 100).toFixed(1)}%
                </div>
              ))}
              <p>{analysis.reasons?.join(" ")}</p>
              <p>Staff inspection is still required.</p>
            </details>
          )}
          {submission.reviewed_by && <p>Staff review · {submission.review_reason || "Approved"}</p>}
          {submission.raffle_rank != null && (
            <p>
              Selection · {submission.status === "WAITLISTED" ? "Waitlisted" : "Selected"} · #
              {submission.raffle_rank}
            </p>
          )}
          {submission.status === "SELECTED" && (
            <p>
              Bring your original gift and verified festival pass for physical inspection before{" "}
              {formatDateTime(submission.deposit_deadline)}. Wait for authorization before depositing.
            </p>
          )}
          {locker && (
            <p>
              {locker.name} · Compartment #{data.compartment?.compartment_number}
            </p>
          )}
          {submission.status === "DELIVERED" && (
            <p className="text-lime">Delivery confirmed · {formatDateTime(submission.updated_date)}</p>
          )}
          {(submission.status === "DRAFT" ||
            (submission.status === "MANUAL_REVIEW" && submission.resubmit_allowed)) && (
            <Link to="/create" search={{ resubmit: submission.id }} className="block text-lime">
              {submission.status === "DRAFT" ? "Continue editing" : "Upload requested photos"}
            </Link>
          )}
        </div>
        <PublishToCommunity submission={submission} />
        <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-surface p-3.5">
          <ClipboardList className="mt-0.5 h-4 w-4 shrink-0 text-lime" />
          <div>
            <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              Next required action
            </p>
            <p className="mt-1 text-[12px] leading-relaxed text-chalk">
              {t(`next.${submission.status}`, NEXT_ACTION[submission.status] ?? "—")}
            </p>
          </div>
        </div>

        {submission.status === "REJECTED" && (
          <div className="mt-3 rounded-2xl border border-err/40 bg-err/10 p-3.5">
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-err">
              <AlertTriangle className="h-4 w-4" /> Rejected
            </p>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-err/85">
              {submission.review_reason || "This submission did not meet the campaign rules."}
            </p>
            {submission.resubmit_allowed && campaign?.campaign_status === "open" && (
              <Link
                to="/create"
                search={{ resubmit: submission.id }}
                className="fv-tap mt-3 inline-flex items-center gap-2 rounded-full border border-err/40 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-err"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Resubmit with corrections
              </Link>
            )}
          </div>
        )}

        {submission.status!=="DRAFT" && <ArtworkCode id={submissionId}/>}
        {pass && (
          <div className="mt-4">
            <AccessPass submission={submission} pass={pass} locker={locker} />
          </div>
        )}

        <div className="mt-5 rounded-2xl border border-line bg-surface p-4">
          <p className="fv-kicker text-lime">Progress</p>
          <div className="mt-3">
            <SubmissionTimeline status={submission.status} camera={deposit?.similarity_method?.startsWith("ORB")} />
          </div>
        </div>

        {deposit && (
          <div className="mt-4 rounded-2xl border border-line bg-surface p-4">
            <p className="fv-kicker text-lime">Deposit verification</p>
            <dl className="mt-2.5 space-y-1.5 text-[11.5px]">
              <Row label="Compartment" value={`#${data.compartment?.compartment_number ?? "—"}`} />
              <Row label="Deposited" value={formatDateTime(deposit.deposited_at)} />
              {deposit.similarity_score != null && <Row label="Visual similarity" value={`${deposit.similarity_score}%`} />}
              <Row label="Method" value={deposit.similarity_method || "Average hash (aHash 8×8)"} />
              {deposit.deposited_weight != null && (
                <Row
                  label="Weight"
                  value={`${deposit.deposited_weight} g${deposit.reference_weight ? ` / ref ${deposit.reference_weight} g` : ""}`}
                />
              )}
              <Row label="Door closed" value={deposit.door_closed ? "Yes" : "Not confirmed"} />
              <Row
                label="Result"
                value={
                  deposit.verification_status === "consistent"
                    ? "Consistent with reference"
                    : deposit.verification_status === "failed"
                      ? "Verification failed"
                      : "Requires manual review"
                }
              />
            </dl>
            {deposit.verification_notes && (
              <p className="mt-2 text-[10.5px] leading-relaxed text-warn/80">{deposit.verification_notes}</p>
            )}
            <p className="mt-2.5 flex items-start gap-1.5 border-t border-line pt-2.5 text-[9.5px] leading-relaxed text-white/30">
              <Info className="mt-0.5 h-3 w-3 shrink-0" />
              Visual and weight consistency do not establish physical safety. Staff clearance is required before
              delivery.
            </p>
          </div>
        )}

        <div className="mt-4 rounded-2xl border border-line bg-surface p-4">
          <p className="fv-kicker text-lime">Creation details</p>
          <dl className="mt-2.5 space-y-1.5 text-[11.5px]">
            <Row label="Category" value={submission.category} />
            <Row label="Materials" value={submission.materials || "—"} />
            <Row label="Dimensions" value={submission.dimensions || "—"} />
            <Row label="Submitted" value={formatDate(submission.created_date)} />
            <Row label="Campaign closes" value={formatDate(campaign?.submission_deadline)} />
          </dl>
          {submission.description && (
            <p className="mt-2.5 border-t border-line pt-2.5 text-[11.5px] leading-relaxed text-white/55">
              {submission.description}
            </p>
          )}
        </div>

        {analysis && (
          <div className="mt-4 rounded-2xl border border-line bg-surface p-4">
            <p className="fv-kicker text-lime">Preliminary image check</p>
            <div className="mt-2 flex items-center gap-2">
              <ScanLine className="h-4 w-4 text-muted-foreground" />
              <p className="text-[11.5px] font-semibold uppercase tracking-[0.1em] text-chalk">
                {(analysis.verdict ?? "").replaceAll("_", " ")}
              </p>
            </div>
            <p className="mt-1.5 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              Method: {analysis.mode}
              {analysis.demo_mode ? " · demo mode" : ""}
            </p>
            {analysis.reasons?.length > 0 && (
              <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-white/45">
                {analysis.reasons.map((reason) => (
                  <li key={reason}>• {reason}</li>
                ))}
              </ul>
            )}
            <p className="mt-2.5 text-[9.5px] leading-relaxed text-white/30">
              This check is preliminary and never certifies physical safety.
            </p>
          </div>
        )}

        {submission.status === "DELIVERED" && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-ok/40 bg-ok/10 p-3.5">
            <CheckCircle2 className="h-4 w-4 text-ok" />
            <p className="text-[11.5px] leading-relaxed text-ok">
              Delivered to {submission.artist_name}. Thank you for making something real.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-semibold text-chalk">{value}</dd>
    </div>
  );
}
