import { useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import BottomNav from "./BottomNav";
import Splash from "./Splash";
import Onboarding from "./Onboarding";
import VaultBot from "@/components/vaultbot/VaultBot";

const SPLASH_MS = 1500;

/**
 * Mobile-first shell: centred column, safe-area aware bottom navigation.
 * Runs the splash → onboarding sequence once, then stays out of the way.
 */
export default function AppShell({ children, hideNav = false }) {
  const [phase, setPhase] = useState("splash");

  useEffect(() => {
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onboarded = typeof localStorage !== "undefined" && localStorage.getItem("fv_onboarded");
    if (typeof sessionStorage !== "undefined" && sessionStorage.getItem("fv_splash")) {
      setPhase(onboarded ? "app" : "onboard");
      return;
    }
    const timer = setTimeout(() => {
      try {
        sessionStorage.setItem("fv_splash", "1");
      } catch {
        /* private mode */
      }
      setPhase(onboarded ? "app" : "onboard");
    }, SPLASH_MS);
    return () => clearTimeout(timer);
  }, []);

  const finishOnboarding = () => {
    try {
      localStorage.setItem("fv_onboarded", "1");
    } catch {
      /* private mode */
    }
    setPhase("app");
  };

  return (
    <div className="min-h-[100dvh] bg-ink">
      <div className="mx-auto w-full max-w-[560px] pb-28 md:max-w-[720px]">{children}</div>
      {!hideNav && phase === "app" && <BottomNav />}
      {!hideNav && phase === "app" && <VaultBot />}
      <AnimatePresence>{phase === "splash" && <Splash key="splash" />}</AnimatePresence>
      {phase === "onboard" && <Onboarding onDone={finishOnboarding} />}
    </div>
  );
}