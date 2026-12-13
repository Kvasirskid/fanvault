import { motion } from "framer-motion";
import Wordmark from "@/components/brand/Wordmark";

/** Sub-two-second vault-opening splash. Black background, lime mark, one glow beat. */
export default function Splash() {
  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-black"
    >
      <div className="relative">
        <div className="absolute inset-0 -z-10 animate-fv-glow rounded-full bg-lime/25 blur-[60px]" />
        <motion.div
          initial={{ scale: 0.7, opacity: 0, rotate: -12 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ duration: 0.85, ease: [0.2, 0.8, 0.2, 1] }}
        >
          <Wordmark size="lg" withText={false} />
        </motion.div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.35, duration: 0.5 }}
        className="mt-7 flex flex-col items-center"
      >
        <span className="fv-display text-[30px] tracking-[0.16em] text-chalk">
          FAN<span className="text-lime">VAULT</span>
        </span>
        <span className="fv-kicker mt-2 text-muted-foreground">Made by fans · Delivered to artists</span>
      </motion.div>

      <div className="absolute bottom-16 h-px w-40 overflow-hidden bg-white/10">
        <motion.div
          initial={{ x: "-100%" }}
          animate={{ x: "100%" }}
          transition={{ duration: 1.2, ease: "easeInOut" }}
          className="h-full w-full bg-lime"
        />
      </div>
    </motion.div>
  );
}