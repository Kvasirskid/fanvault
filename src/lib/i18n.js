import { useEffect, useState } from "react";

const DICT = {
  en: {
    "nav.home": "Home",
    "nav.artists": "Artists",
    "nav.create": "Create",
    "nav.gifts": "My gifts",
    "nav.profile": "Profile",
    "pass.title": "Festival Pass",
    "pass.subtitle": "Connect your festival ticket",
    "pass.add": "Add festival ticket",
    "pass.empty": "No festival pass connected",
    "pass.emptyBody": "Browse artists, the map and polls freely. Connect a ticket to enter the physical gift selection.",
    "pass.verified": "Verified",
    "pass.pending_manual": "Pending review",
    "pass.rejected": "Rejected",
    "pass.revoked": "Removed",
    "pass.duplicate": "Duplicate",
    "pass.eligible": "Eligible for the physical selection",
    "pass.notEligible": "Selection needs a verified pass",
    "pass.ticket": "Ticket",
    "pass.remove": "Remove association",
    "pass.request": "Request verification",
    "pass.support": "Contact support",
    "pass.details": "Ticket details",
    "pass.event": "Festival",
    "pass.type": "Ticket type",
    "pass.holder": "Holder",
    "pass.method": "Verification",
    "pass.connected": "Connected",
    "pass.demoNotice": "Demonstration tickets only — this is not a festival admission check.",
    "pass.step1": "Select festival",
    "pass.step2": "Scan or upload",
    "pass.step3": "Ticket identifier",
    "pass.step4": "Validate",
    "pass.step5": "Connected",
    "pass.scan": "Scan QR code",
    "pass.screenshot": "Upload screenshot",
    "pass.pdf": "Upload PDF ticket",
    "pass.manual": "Enter code manually",
    "pass.code": "Ticket identifier",
    "pass.continue": "Continue",
    "pass.back": "Back",
    "pass.requiresPass": "A verified festival pass for this festival is required to enter the physical selection.",
    "status.DRAFT": "Draft",
    "status.SUBMITTED": "Submitted",
    "status.AI_ANALYSIS": "Preliminary analysis",
    "status.MANUAL_REVIEW": "Manual review",
    "status.APPROVED": "Approved",
    "status.RAFFLE_PENDING": "Raffle pending",
    "status.SELECTED": "Selected",
    "status.WAITLISTED": "Waitlisted",
    "status.NOT_SELECTED": "Not selected",
    "status.PHYSICAL_INSPECTION_PENDING": "Physical inspection pending",
    "status.ACCESS_AUTHORIZED": "Access authorised",
    "status.DEPOSITED": "Deposited",
    "status.FINAL_SECURITY_REVIEW": "Final security review",
    "status.DELIVERED": "Delivered to artist",
    "status.REJECTED": "Rejected",
    "status.EXPIRED": "Expired",
    "next.DRAFT": "Finish and submit your creation",
    "next.SUBMITTED": "Wait for the preliminary image check",
    "next.AI_ANALYSIS": "Wait for the preliminary image check",
    "next.MANUAL_REVIEW": "A moderator is reviewing your photos",
    "next.APPROVED": "Wait for the selection to run",
    "next.RAFFLE_PENDING": "Selection runs after the deadline",
    "next.SELECTED": "Bring your gift for physical inspection",
    "next.WAITLISTED": "Stay ready — you may move up from the waiting list",
    "next.NOT_SELECTED": "No slot this time. You can create for another artist",
    "next.PHYSICAL_INSPECTION_PENDING": "Bring the object to the FANVAULT desk for inspection",
    "next.ACCESS_AUTHORIZED": "Scan your pass at the locker to deposit",
    "next.DEPOSITED": "Wait for final staff clearance",
    "next.FINAL_SECURITY_REVIEW": "Staff are checking the deposited object",
    "next.DELIVERED": "Nothing left to do — your creation reached the artist",
    "next.REJECTED": "Read the reason and resubmit if allowed",
    "next.EXPIRED": "This access pass expired",
  },
  ro: {
    "nav.home": "Acasă",
    "nav.artists": "Artiști",
    "nav.create": "Creează",
    "nav.gifts": "Cadourile mele",
    "nav.profile": "Profil",
    "pass.title": "Festival Pass",
    "pass.subtitle": "Conectează biletul tău de festival",
    "pass.add": "Adaugă bilet de festival",
    "pass.empty": "Niciun festival pass conectat",
    "pass.emptyBody": "Explorează liber artiștii, harta și voturile. Conectează un bilet pentru a intra în selecția fizică.",
    "pass.verified": "Verificat",
    "pass.pending_manual": "În verificare",
    "pass.rejected": "Respins",
    "pass.revoked": "Eliminat",
    "pass.duplicate": "Duplicat",
    "pass.eligible": "Eligibil pentru selecția fizică",
    "pass.notEligible": "Selecția necesită un pass verificat",
    "pass.ticket": "Bilet",
    "pass.remove": "Elimină asocierea",
    "pass.request": "Solicită verificare",
    "pass.support": "Contactează suportul",
    "pass.details": "Detalii bilet",
    "pass.event": "Festival",
    "pass.type": "Tip bilet",
    "pass.holder": "Deținător",
    "pass.method": "Verificare",
    "pass.connected": "Conectat",
    "pass.demoNotice": "Doar bilete demonstrative — aceasta nu este o verificare de acces la festival.",
    "pass.step1": "Alege festivalul",
    "pass.step2": "Scanează sau încarcă",
    "pass.step3": "Identificator bilet",
    "pass.step4": "Validare",
    "pass.step5": "Conectat",
    "pass.scan": "Scanează cod QR",
    "pass.screenshot": "Încarcă captură de ecran",
    "pass.pdf": "Încarcă bilet PDF",
    "pass.manual": "Introdu codul manual",
    "pass.code": "Identificator bilet",
    "pass.continue": "Continuă",
    "pass.back": "Înapoi",
    "pass.requiresPass": "Este nevoie de un festival pass verificat pentru a intra în selecția fizică.",
    "status.DRAFT": "Ciornă",
    "status.SUBMITTED": "Trimis",
    "status.AI_ANALYSIS": "Analiză preliminară",
    "status.MANUAL_REVIEW": "Verificare manuală",
    "status.APPROVED": "Aprobat",
    "status.RAFFLE_PENDING": "În așteptarea selecției",
    "status.SELECTED": "Selectat",
    "status.WAITLISTED": "Listă de așteptare",
    "status.NOT_SELECTED": "Neselectat",
    "status.PHYSICAL_INSPECTION_PENDING": "Inspecție fizică în așteptare",
    "status.ACCESS_AUTHORIZED": "Acces autorizat",
    "status.DEPOSITED": "Depus",
    "status.FINAL_SECURITY_REVIEW": "Verificare finală",
    "status.DELIVERED": "Livrat artistului",
    "status.REJECTED": "Respins",
    "status.EXPIRED": "Expirat",
    "next.DRAFT": "Finalizează și trimite creația",
    "next.SUBMITTED": "Așteaptă verificarea preliminară a imaginii",
    "next.AI_ANALYSIS": "Așteaptă verificarea preliminară a imaginii",
    "next.MANUAL_REVIEW": "Un moderator îți verifică fotografiile",
    "next.APPROVED": "Așteaptă rularea selecției",
    "next.RAFFLE_PENDING": "Selecția rulează după termenul limită",
    "next.SELECTED": "Prezintă cadoul la inspecția fizică",
    "next.WAITLISTED": "Fii pregătit — poți avansa de pe lista de așteptare",
    "next.NOT_SELECTED": "Nu ai prins un loc. Poți crea pentru alt artist",
    "next.PHYSICAL_INSPECTION_PENDING": "Adu obiectul la standul FANVAULT pentru inspecție",
    "next.ACCESS_AUTHORIZED": "Scanează permisul la locker pentru a depune",
    "next.DEPOSITED": "Așteaptă verificarea finală a staff-ului",
    "next.FINAL_SECURITY_REVIEW": "Staff-ul verifică obiectul depus",
    "next.DELIVERED": "Gata — creația ta a ajuns la artist",
    "next.REJECTED": "Citește motivul și retrimite dacă este permis",
    "next.EXPIRED": "Acest permis de acces a expirat",
  },
};

export function translate(lang, key, fallback) {
  return DICT[lang]?.[key] ?? DICT.en[key] ?? fallback ?? key;
}

function readLang() {
  if (typeof localStorage === "undefined") return "en";
  return localStorage.getItem("fv_lang") === "ro" ? "ro" : "en";
}

export function setLanguage(lang) {
  if (typeof localStorage !== "undefined") localStorage.setItem("fv_lang", lang);
  if (typeof window !== "undefined") window.dispatchEvent(new Event("fv-lang"));
}

/** Reads the stored language after mount so server and client first render match. */
export function useLang() {
  const [lang, setLangState] = useState("en");

  useEffect(() => {
    const sync = () => setLangState(readLang());
    sync();
    window.addEventListener("fv-lang", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("fv-lang", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return { lang, t: (key, fallback) => translate(lang, key, fallback) };
}