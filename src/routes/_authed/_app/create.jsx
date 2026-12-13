import { CATEGORIES } from "@/lib/sample";
import ArtworkCode from "@/components/gift/ArtworkCode";
import { useEvent } from "@/lib/EventContext";
import { useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Loader2 } from "lucide-react";
import WizardHeader from "@/components/create/WizardHeader";
import StepArtist from "@/components/create/StepArtist";
import StepPhotos from "@/components/create/StepPhotos";
import StepDetails from "@/components/create/StepDetails";
import AnalysisPanel from "@/components/create/AnalysisPanel";
import StepConfirm from "@/components/create/StepConfirm";
import {
  analyzeCreation,
  saveDraft,
  createSubmission,
  getCatalog,
  getMySubmission,
  resubmitSubmission,
} from "@/lib/api/core";
import { campaignsForEvent } from "@/lib/catalog";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/_app/create")({
  validateSearch: (search) => ({
    artist: typeof search.artist === "string" ? search.artist : undefined,
    resubmit: typeof search.resubmit === "string" ? search.resubmit : undefined,
  }),
  loaderDeps: ({ search }) => ({ resubmit: search.resubmit }),
  loader: async ({ deps }) => ({
    catalog: await getCatalog(),
    existing: deps.resubmit ? await getMySubmission({ data: { id: deps.resubmit } }) : null,
  }),
  head: () => ({ meta: [{ title: "New submission — FANVAULT" }] }),
  component: CreatePage,
});

const EMPTY_DETAILS = {
  title: "",
  description: "",
  category: "",
  materials: "",
  dimensions: "",
  message: "",
};

function CreatePage() {
  const { catalog, existing } = Route.useLoaderData();
  const { artist: artistParam, resubmit } = Route.useSearch();
  const navigate = useNavigate();
  const router = useRouter();
  const cache = useQueryClient();
  const { activeEventId, selectEvent } = useEvent(catalog.events);
  const eventId = existing?.submission.event_id ?? activeEventId;

  const openCampaigns = useMemo(
    () => campaignsForEvent(catalog, eventId).filter((c) => c.campaign_status === "open" && c.artist),
    [catalog, eventId],
  );

  const [step, setStep] = useState(0);
  const [campaignId, setCampaignId] = useState(
    () => existing?.submission?.campaign_id ?? openCampaigns.find((c) => c.artist_id === artistParam)?.id ?? null,
  );
  useEffect(() => {
    if (resubmit) return;
    setCampaignId(openCampaigns.find((c) => c.artist_id === artistParam)?.id ?? null);
    setStep(0);
  }, [artistParam, eventId, resubmit]);
  const [photos, setPhotos] = useState(() =>
    existing?.submission.status === "DRAFT"
      ? (existing.submission.reference_images ?? []).map((uri) => ({
          uri,
          phash: existing.submission.reference_phash,
        }))
      : [],
  );
  const [details, setDetails] = useState(() =>
    existing?.submission
      ? {
          title: existing.submission.title ?? "",
          description: existing.submission.description ?? "",
          category: existing.submission.category ?? "",
          materials: existing.submission.materials ?? "",
          dimensions: existing.submission.dimensions ?? "",
          message: existing.submission.message ?? "",
        }
      : EMPTY_DETAILS,
  );
  const [analysis, setAnalysis] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [submittedId, setSubmittedId] = useState(null);
  const ranFor = useRef(null);
  const analysisVersion = useRef(0);

  const campaign = openCampaigns.find((c) => c.id === campaignId) ?? null;
  const categories = campaign?.allowed_categories?.length ? campaign.allowed_categories : CATEGORIES;

  const analyze = useServerFn(analyzeCreation);
  const analyzeMutation = useMutation({
    mutationFn: ({ payload }) => analyze({ data: payload }),
    onSuccess: (result, { version }) => {
      if (version === analysisVersion.current) setAnalysis(result.analysis);
    },
  });

  const storeDraft = useServerFn(saveDraft);
  const draftMutation = useMutation({
    mutationFn: () =>
      storeDraft({
        data: {
          ...details,
          id: resubmit,
          campaign_id: campaign.id,
          images: photos.map((photo) => photo.uri),
          phash: photos[0]?.phash ?? undefined,
        },
      }),
    onSuccess: async () => {
      await cache.invalidateQueries();
      await router.invalidate({ filter: (m) => m.routeId.includes("/gifts") });
      navigate({ to: "/gifts" });
    },
  });
  const create = useServerFn(createSubmission);
  const resubmitFn = useServerFn(resubmitSubmission);
  const createMutation = useMutation({
    mutationFn: (payload) =>
      resubmit ? resubmitFn({ data: { ...payload, id: resubmit } }) : create({ data: payload }),
    onSuccess: (result) => {
      cache.invalidateQueries();
      router.invalidate({ filter: (match) => match.routeId.includes("/gifts") });
      setSubmittedId(result.id);
      setStep(5);
    },
  });

  const runAnalysis = () => {
    if (!campaign || photos.length === 0 || !details.category) return;
    analyzeMutation.mutate({
      version: ++analysisVersion.current,
      payload: {
        campaign_id: campaign.id,
        exclude_id: resubmit,
        category: details.category,
        title: details.title,
        images: photos.map((photo) => photo.uri),
        phash: photos[0]?.phash ?? undefined,
      },
    });
  };

  // Run the preliminary check as soon as the fan reaches the analysis step.
  useEffect(() => {
    if (step !== 3) return;
    const key = `${campaign?.id}:${photos.map((p) => p.uri).join(",")}:${details.category}`;
    if (!campaign || photos.length === 0 || !details.category) return;
    if (ranFor.current === key || analyzeMutation.isPending) return;
    ranFor.current = key;
    runAnalysis();
  }, [step, campaign, photos, details.category, analyzeMutation.isPending]);

  useEffect(() => {
    analysisVersion.current++;
    setAnalysis(null);
    ranFor.current = null;
  }, [campaignId, photos, details.category, details.title]);

  const canContinue = [
    Boolean(campaign) && !catalog.unavailable,
    photos.length > 0 && !uploading,
    Boolean(
      details.title.trim() && details.category && (!categories.length || categories.includes(details.category)),
    ),
    Boolean(analysis) && analysis.verdict !== "DOES_NOT_MEET_SUBMISSION_RULES",
    false,
    false,
  ][step];

  const next = () => setStep((current) => Math.min(current + 1, 4));
  const back = () =>
    !createMutation.isPending && !draftMutation.isPending && setStep((current) => Math.max(current - 1, 0));

  const submit = () => {
    if (!campaign || createMutation.isPending || !analysis) return;
    createMutation.mutate({
      campaign_id: campaign.id,
      category: details.category,
      title: details.title,
      description: details.description,
      materials: details.materials,
      dimensions: details.dimensions,
      message: details.message,
      images: photos.map((photo) => photo.uri),
      phash: photos[0]?.phash ?? undefined,
      confirmed: true,
    });
  };

  if (step === 5) {
    return (
      <div className="flex min-h-[80vh] flex-col items-center justify-center px-6 text-center">
        <div className="grid h-16 w-16 place-items-center rounded-full border border-lime/40 bg-lime/10">
          <CheckCircle2 className="h-8 w-8 text-lime" />
        </div>
        <h1 className="fv-display mt-6 text-[52px] leading-[0.85] text-chalk">
          YOU'RE
          <br />
          <span className="text-lime">IN!</span>
        </h1>
        <p className="mt-4 max-w-[280px] text-[12.5px] leading-relaxed text-white/55">
          Your creation has been submitted for review. You will get a notification when staff decide.
        </p>
        <ArtworkCode id={submittedId} />
        <div className="mt-7 w-full space-y-2.5">
          <Link
            to="/gifts/$submissionId"
            params={{ submissionId: submittedId }}
            className="fv-tap flex h-[52px] items-center justify-center rounded-xl bg-lime text-[12px] font-bold uppercase tracking-[0.16em] text-ink"
          >
            Track my submission
          </Link>
          <button
            onClick={() => navigate({ to: "/gifts" })}
            className="fv-tap flex h-[52px] w-full items-center justify-center rounded-xl border border-line text-[11px] font-bold uppercase tracking-[0.14em] text-chalk"
          >
            Go to my gifts
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <WizardHeader step={step} onBack={back} />

      {step === 0 && (
        <>
          <label className="block px-5 pt-4 text-xs text-lime">
            Festival
            <select
              className="mt-2 block w-full rounded-xl border border-line bg-surface p-3 text-chalk"
              value={eventId}
              disabled={!!resubmit}
              onChange={(e) => selectEvent(e.target.value)}
            >
              {catalog.events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          {catalog.unavailable ? (
            <p className="p-5 text-warn">
              Cannot reach the catalog. <button onClick={() => router.invalidate()}>Retry</button>
            </p>
          ) : (
            (!openCampaigns.length || ((resubmit || artistParam) && !campaign)) && (
              <p className="p-5 text-warn">No open campaign for this selection. Check the event and deadline.</p>
            )
          )}
          <StepArtist
            campaigns={resubmit ? openCampaigns.filter((c) => c.id === campaignId) : openCampaigns}
            selectedId={campaignId}
            onSelect={(id) => {
              setCampaignId(id);
              setDetails((d) => ({ ...d, category: "" }));
            }}
          />
        </>
      )}
      {step === 1 && <StepPhotos onBusy={setUploading} photos={photos} setPhotos={setPhotos} />}
      {step === 2 && <StepDetails details={details} setDetails={setDetails} categories={categories} />}
      {step === 3 && (
        <AnalysisPanel
          photo={photos[0]}
          pending={analyzeMutation.isPending}
          analysis={analysis}
          error={analyzeMutation.error?.message}
          onRetry={() => {
            ranFor.current = null;
            runAnalysis();
          }}
        />
      )}
      {step > 0 && !campaign && (
        <p role="alert" className="p-5 text-warn">
          This campaign is unavailable. Go back to select another.
        </p>
      )}
      {step === 4 && campaign && (
        <StepConfirm
          campaign={campaign}
          photos={photos}
          details={details}
          analysis={analysis}
          onBack={back}
          onSubmit={submit}
          submitting={createMutation.isPending}
          error={createMutation.error?.message}
        />
      )}

      {step < 4 && (
        <div className="sticky bottom-24 px-5 pb-4">
          <button
            onClick={next}
            disabled={!canContinue || !campaign || analyzeMutation.isPending || draftMutation.isPending}
            className={cn(
              "fv-tap flex h-[52px] w-full items-center justify-center gap-2 rounded-xl text-[12px] font-bold uppercase tracking-[0.16em]",
              canContinue ? "bg-lime text-ink" : "cursor-not-allowed bg-white/10 text-white/35",
            )}
          >
            {analyzeMutation.isPending && step === 3 ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Checking…
              </>
            ) : (
              "Continue"
            )}
          </button>
          {step === 2 && (!resubmit || existing?.submission.status === "DRAFT") && (
            <button
              type="button"
              className="mt-2 w-full rounded-xl bg-surface p-3 text-xs text-lime disabled:opacity-40"
              disabled={!campaign || !canContinue || draftMutation.isPending}
              onClick={() => draftMutation.mutate()}
            >
              {draftMutation.isPending ? "Saving…" : "Save draft"}
            </button>
          )}
          {draftMutation.error && (
            <p role="alert" className="text-sm text-err">
              {draftMutation.error.message}
            </p>
          )}
          {step === 3 && analysis?.verdict === "DOES_NOT_MEET_SUBMISSION_RULES" && (
            <p className="mt-2 text-center text-[10.5px] text-err">
              Fix the issue above, or go back and change your photos or category.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
