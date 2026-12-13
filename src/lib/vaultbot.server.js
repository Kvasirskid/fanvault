import { secrets } from "base44:runtime";
import { allowed, clean, generate } from "./gemini.server";
import { eventRows } from "./events.ts";
import { isOpen } from "./catalog";
import { STATUS_META } from "./statuses";

const errors = {
  missing: ["Gemini is not configured.", "Gemini nu este configurat."],
  invalid: ["Gemini rejected the configuration.", "Gemini a respins configurația."],
  model: ["Model unavailable.", "Model indisponibil."],
  timeout: ["Request timed out.", "Timpul de așteptare a expirat."],
  empty: ["No answer received.", "Nu am primit un răspuns."],
  rate: ["Please wait a minute before retrying.", "Încearcă din nou peste un minut."],
  network: ["Could not connect to Gemini.", "Conexiunea cu Gemini a eșuat."],
};
const roStatus = {
  DRAFT: "Ciornă",
  SUBMITTED: "Înscris",
  MANUAL_REVIEW: "În verificare",
  APPROVED: "Aprobat pentru selecție",
  RAFFLE_PENDING: "În așteptarea extragerii",
  SELECTED: "Selectat pentru inspecție",
  WAITLISTED: "Pe lista de așteptare",
  NOT_SELECTED: "Neselectat",
  PHYSICAL_INSPECTION_PENDING: "Inspecție în așteptare",
  ACCESS_AUTHORIZED: "Acces autorizat",
  DEPOSITED: "Depus",
  FINAL_SECURITY_REVIEW: "Verificare finală",
  DELIVERED: "Livrat",
  REJECTED: "Respins",
  EXPIRED: "Expirat",
  AI_ANALYSIS: "Analiză preliminară",
};

export async function reply(context, data) {
  const { question, history } = data;
  const q = question
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const ro =
    /\b(unde|este|mea|meu|cum|care|artistii|am|pot|cadoul|biletul|cand|ce|salut|buna|sunt|vreau|lockerul|castigat)\b/.test(
      q,
    ) ||
    (!/\b(i|the|my|how|where|what|which|did|can|hello|check|are|is)\b/.test(q) && data.lang === "ro");
  const tr = (en, romanian) => (ro ? romanian : en);

  const db = context.getUserDb();
  const event = eventRows(await db.entities.Event.list()).find(
    (e) => e.stable_id === data.event || e.id === data.event,
  );
  if (!event) return { answer: tr("Choose a festival first.", "Alege un festival."), source: "app" };
  const facts = { event: clean(event.name), language: ro ? "ro" : "en" };
  if (/location|where are|harta|map|statii/.test(q))
    facts.conceptStations = event.stations?.map((s) => clean(s.name));
  const mine = { user_id: context.user.id, event_id: event.id };
  const lines = [];
  const locker = /locker|station|dulap|compartiment|stati[ae]/.test(q) && !facts.conceptStations;
  const ticket = /ticket|bilet|festival pass/.test(q);
  const personal =
    locker ||
    /status|where is|unde e|my (gift|submission|creation)|cadoul|lucrarea|selectat|castig|did i|have i|won|i win|rezultat|approved|aprobat|delivered|livrat/.test(
      q,
    );
  const actions = [];
  const action = (to, en, romanian) => actions.push({ to, label: tr(en, romanian) });
  if (personal) {
    const rows = await db.entities.Submission.filter(mine, "-created_date", 10);
    facts.gifts = rows
      .filter((s) => s.user_id === mine.user_id && s.event_id === event.id)
      .map((s) => ({
        artist: clean(s.artist_name, 55),
        status: STATUS_META[s.status] ? s.status : "UNKNOWN",
        deadline: Number.isFinite(Date.parse(s.deposit_deadline))
          ? new Date(s.deposit_deadline).toISOString()
          : null,
      }));
    if (!facts.gifts.length)
      lines.push(tr("No gifts found for this event.", "Nu există cadouri pentru acest eveniment."));
    for (const g of facts.gifts)
      lines.push(
        g.artist +
          " · " +
          (ro ? (roStatus[g.status] ?? "Necunoscut") : (STATUS_META[g.status]?.label ?? "Unknown")) +
          (g.deadline && ["SELECTED", "ACCESS_AUTHORIZED"].includes(g.status)
            ? " · " + tr("Deposit by ", "Depune până la ") + g.deadline.slice(0, 16) + " UTC"
            : ""),
      );
    if (locker) {
      const ids = new Set(
        rows
          .filter((r) => ["ACCESS_AUTHORIZED", "DEPOSITED", "FINAL_SECURITY_REVIEW"].includes(r.status))
          .map((r) => r.id),
      );
      const passes = await db.entities.AccessPass.filter({ user_id: mine.user_id });
      const pass = passes.find((p) => ids.has(p.submission_id) && p.authorized && !p.revoked && p.locker_id);
      const station = pass && (await db.entities.Locker.get(pass.locker_id));
      if (station?.event_id === event.id) {
        facts.station = clean(station.name);
        lines.push(tr("Station: ", "Stație: ") + facts.station);
      } else lines.push(tr("No station assigned yet.", "Nu ai încă o stație alocată."));
      action("/vaultmap", "Open map", "Deschide harta");
    }
    action("/gifts", "My gifts", "Cadourile mele");
  }
  if (ticket) {
    facts.verified = (await db.entities.FestivalPass.filter({ ...mine, status: "verified" })).length > 0;
    lines.push(
      facts.verified
        ? tr("Festival pass verified.", "Bilet verificat.")
        : tr("No verified ticket for this event.", "Nu există bilet verificat pentru acest eveniment."),
    );
    action("/festival-pass", "Festival Pass", "Bilete");
  }
  if (/artist|campaign|campani|lineup|particip|categor|allowed|permis/.test(q)) {
    const campaigns = await db.entities.ArtistCampaign.filter({ event_id: event.id });
    facts.campaigns = campaigns
      .filter((c) => isOpen(c))
      .slice(0, 16)
      .map((c) => ({
        artist: clean(c.artist_name),
        demo: !!c.demo,
        categories: c.allowed_categories?.slice(0, 10).map((v) => clean(v, 32)),
        capacity: Number(c.capacity),
      }));
    action("/artists", "Artists", "Artiști");
  }
  if (/poll|vot|community|sondaj/.test(q)) {
    facts.polls = (await db.entities.CommunityPoll.filter({ event_id: event.id, status: "published" }))
      .slice(0, 8)
      .map((p) => clean(p.title));
    action("/community", "Community Choice", "Votează");
  }
  const faq = /raffle|odds|tragere|sor[tț]i|vot/.test(q)
    ? tr(
        "All eligible fans are selected up to capacity. Above capacity a free random draw decides. Votes never affect the odds.",
        "Toți participanții eligibili sunt selectați în limita locurilor. Peste limită are loc o tragere gratuită la sorți. Voturile nu schimbă șansele.",
      )
    : /allowed|permis|obiect|food/.test(q)
      ? tr(
          "Check campaign categories. Flat paper gifts are typical. Food, electronics and liquids are prohibited.",
          "Verifică regulile campaniei. Sunt preferate creațiile plate din hârtie. Alimentele, electronicele și lichidele sunt interzise.",
        )
      : facts.campaigns?.length
        ? tr("Open campaigns (includes demos)", "Campanii deschise (inclusiv demo)") +
          " · " +
          facts.campaigns.map((c) => c.artist).join(", ")
        : tr(
            "Choose an open artist campaign, upload clear photos, add details and confirm. Staff review every gift.",
            "Alege o campanie deschisă, încarcă fotografii clare, adaugă detalii și confirmă. Echipa verifică fiecare cadou.",
          );
  if (facts.conceptStations) action("/vaultmap", "Open map", "Deschide harta");
  if (!actions.length) action("/create", "Submit a gift", "Trimite un cadou");
  // Personal outcomes are rendered only from server records, never generated.
  if (lines.length && !/how|cum|rules|reguli|explain/.test(q))
    return { source: "app", answer: [facts.event, ...lines].join("\n"), actions };
  if (!allowed(context.user.id)) return { answer: errors.rate[Number(ro)], source: "rate", retry: true };
  const result = await generate({
    key: secrets.get("GEMINI_API_KEY"),
    model: secrets.get("GEMINI_MODEL"),
    question,
    history,
    lang: facts.language,
    facts,
  });
  const unsafe =
    /(you (won|were selected|have won|are selected|have been selected)|ai (câștigat|fost selectat)|ești selectat)/i.test(
      result.answer ?? "",
    );
  const error = unsafe ? "empty" : result.error;
  const text = error
    ? tr("FAQ fallback · ", "Răspuns FAQ · ") + errors[error][Number(ro)] + "\n" + faq
    : result.answer;
  return {
    answer: [...lines, text].join("\n"),
    actions,
    source: error ? "faq" : "gemini",
    retry: !!error,
    offerSupport: !!error,
  };
}
