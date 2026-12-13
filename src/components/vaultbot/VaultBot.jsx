import { useEvent } from "@/lib/EventContext";
import { useAuth } from "@/lib/AuthContext";
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Bot, Loader2, Send, X } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { askVaultbot, createSupportRequest } from "@/lib/api/vaultbot";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const SUGGESTIONS = {
  en: [
    "How do I submit fan art?",
    "What objects are allowed?",
    "Where is my gift?",
    "How does the raffle work?",
    "Where is my locker?",
    "Which artists are participating?",
    "Check my gift status.",
  ],
  ro: [
    "Cum trimit o creație?",
    "Ce obiecte sunt permise?",
    "Unde este cadoul meu?",
    "Cum funcționează tragerea la sorți?",
    "Unde este lockerul meu?",
    "Ce artiști participă?",
  ],
};

export default function VaultBot() {
  const { lang } = useLang();
  const { eventId } = useEvent();
  const { user, navigateToLogin } = useAuth();
  const thread = useRef(0);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [supportMode, setSupportMode] = useState(false);
  const [supportText, setSupportText] = useState("");
  const [supportSent, setSupportSent] = useState(false);
  const [messages, setMessages] = useState([]);
  const scroller = useRef(null);
  const ask = useServerFn(askVaultbot);
  const sendSupport = useServerFn(createSupportRequest);

  const welcome = {
    role: "bot",
    text:
      lang === "en"
        ? "I'm VAULTBOT. Ask me about submissions, raffles, QR passes, lockers or Community Choice."
        : "Sunt VAULTBOT. Întreabă-mă despre trimiteri, trageri la sorți, pași QR, lockere sau Community Choice.",
    actions: [],
  };

  useEffect(() => {
    thread.current++;
    setBusy(false);
    setInput("");
    setSupportMode(false);
    setSupportText("");
    setSupportSent(false);
    setMessages([welcome]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, eventId, user?.id]);

  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [messages, busy]);

  const send = async (question) => {
    const text = (question ?? input).trim();
    if (!text || busy) return;
    if (!user) {
      navigateToLogin();
      return;
    }
    const turn = thread.current;
    setInput("");
    setSupportMode(false);
    setMessages((prev) => [...prev, { role: "user", text }]);
    setBusy(true);
    try {
      const reply = await ask({
        data: {
          question: text,
          lang,
          event: eventId,
          history: messages
            .filter((m) => m.role === "user")
            .slice(-4)
            .map((m) => m.text),
        },
      });
      if (turn !== thread.current) return;
      setMessages((prev) => [
        ...prev,
        {
          role: "bot",
          text: reply.answer,
          retry: reply.retry ? text : null,
          actions: reply.actions ?? [],
          offerSupport: reply.offerSupport,
        },
      ]);
    } catch {
      if (turn !== thread.current) return;
      setMessages((prev) => [
        ...prev,
        {
          role: "bot",
          text:
            lang === "en"
              ? `I couldn't reach the assistant. Please try again.`
              : `Nu am putut contacta asistentul. Încearcă din nou.`,
          retry: text,
          actions: [],
        },
      ]);
    } finally {
      if (turn === thread.current) setBusy(false);
    }
  };

  const submitSupport = async () => {
    if (supportText.trim().length < 3) return;
    setBusy(true);
    try {
      await sendSupport({ data: { message: supportText.trim() } });
      setSupportSent(true);
      setSupportText("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setOpen((value) => !value)}
        aria-label="VAULTBOT"
        className="fv-tap fixed bottom-[92px] right-4 z-40 grid h-12 w-12 place-items-center rounded-full border border-lime/40 bg-ink/95 text-lime shadow-[0_0_28px_-6px_rgba(196,255,0,0.6)] backdrop-blur"
      >
        {open ? <X className="h-5 w-5" /> : <Bot className="h-5 w-5" />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.22 }}
            className="fixed bottom-3 right-3 z-50 flex h-[min(85dvh,600px)] w-[min(94vw,380px)] flex-col overflow-hidden rounded-3xl border border-lime/20 bg-ink/97 shadow-2xl backdrop-blur-xl"
          >
            <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
              <div className="relative grid h-8 w-8 place-items-center rounded-lg bg-lime/12">
                <Bot className="h-4 w-4 text-lime" />
                <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-lime" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-chalk">VAULTBOT</p>
                <p className="text-[9px] uppercase tracking-[0.14em] text-lime/60">
                  {lang === "en" ? "Knowledge assistant" : "Asistent informativ"}
                </p>
              </div>
              <button
                disabled={busy}
                className="text-xs text-lime"
                onClick={() => {
                  setMessages([welcome]);
                  setSupportMode(false);
                  setSupportText("");
                  setSupportSent(false);
                }}
              >
                {lang === "en" ? "Clear" : "Șterge"}
              </button>
              <button aria-label="Close VAULTBOT" onClick={() => setOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <div
              aria-live="polite"
              ref={scroller}
              className="no-scrollbar flex-1 space-y-3 overflow-y-auto px-3.5 py-3.5"
            >
              {messages.map((message, index) => (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn("flex", message.role === "user" ? "justify-end" : "justify-start")}
                >
                  <div
                    className={cn(
                      "max-w-[86%] rounded-2xl px-3.5 py-2.5 text-[12px] leading-relaxed",
                      message.role === "user" ? "bg-lime text-ink" : "border border-line bg-surface text-white/80",
                    )}
                  >
                    <p className="whitespace-pre-line break-words">{message.text}</p>
                    {message.retry && (
                      <button className="mt-2 text-lime" disabled={busy} onClick={() => send(message.retry)}>
                        {lang === "en" ? "Retry" : "Reîncearcă"}
                      </button>
                    )}
                    {message.actions?.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {message.actions.map((action) => (
                          <Link
                            key={action.to + action.label}
                            to={action.to}
                            onClick={() => setOpen(false)}
                            className="fv-tap inline-flex items-center gap-1 rounded-full border border-lime/40 bg-lime/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-lime"
                          >
                            {action.label} <ArrowRight className="h-2.5 w-2.5" />
                          </Link>
                        ))}
                      </div>
                    )}
                    {message.offerSupport && (
                      <button
                        onClick={() => setSupportMode(true)}
                        className="mt-2 text-[10px] font-bold uppercase tracking-[0.12em] text-lime underline"
                      >
                        {lang === "en" ? "Send to staff" : "Trimite la staff"}
                      </button>
                    )}
                  </div>
                </motion.div>
              ))}

              {busy && (
                <div className="flex items-center gap-1.5 rounded-2xl border border-line bg-surface px-3 py-2.5">
                  {[0, 1, 2].map((dot) => (
                    <motion.span
                      key={dot}
                      animate={{ opacity: [0.25, 1, 0.25] }}
                      transition={{ duration: 1, repeat: Infinity, delay: dot * 0.18 }}
                      className="h-1.5 w-1.5 rounded-full bg-lime"
                    />
                  ))}
                </div>
              )}

              {supportMode && (
                <div className="rounded-2xl border border-lime/30 bg-surface p-3">
                  {supportSent ? (
                    <p className="text-[11.5px] text-lime">
                      {lang === "en"
                        ? "Sent — staff will see it in the console."
                        : "Trimis — staff-ul îl va vedea în consolă."}
                    </p>
                  ) : (
                    <>
                      <textarea
                        value={supportText}
                        onChange={(event) => setSupportText(event.target.value)}
                        rows={3}
                        placeholder={lang === "en" ? "Describe what you need…" : "Descrie ce ai nevoie…"}
                        className="w-full resize-none rounded-xl border border-line bg-ink px-2.5 py-2 text-[11.5px] text-chalk placeholder:text-muted-foreground focus:border-lime/50 focus:outline-none"
                      />
                      <button
                        onClick={submitSupport}
                        disabled={busy || supportText.trim().length < 3}
                        className="fv-tap mt-2 w-full rounded-full bg-lime py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-ink disabled:opacity-40"
                      >
                        {lang === "en" ? "Send request" : "Trimite solicitarea"}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {messages.length <= 1 && (
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-3.5 pb-2">
                {SUGGESTIONS[lang].map((suggestion) => (
                  <button
                    key={suggestion}
                    onClick={() => send(suggestion)}
                    className="fv-tap shrink-0 rounded-full border border-line bg-surface px-2.5 py-1 text-[10px] text-white/70"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={(event) => {
                event.preventDefault();
                send();
              }}
              className="flex items-center gap-2 border-t border-line px-3 py-2.5"
            >
              <textarea
                rows={2}
                maxLength={600}
                aria-label="VAULTBOT"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    send();
                  }
                }}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder={lang === "en" ? "Ask VAULTBOT…" : "Întreabă VAULTBOT…"}
                className="min-w-0 flex-1 resize-none rounded-2xl py-2 border border-line bg-surface px-3 text-[12px] text-chalk placeholder:text-muted-foreground focus:border-lime/50 focus:outline-none"
              />
              <button
                aria-label="Send"
                type="submit"
                disabled={busy || !input.trim()}
                className="fv-tap grid h-9 w-9 place-items-center rounded-full bg-lime text-ink disabled:opacity-40"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
