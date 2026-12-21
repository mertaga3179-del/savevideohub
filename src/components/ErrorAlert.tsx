"use client";

import { motion } from "framer-motion";
import { AlertCircle, X } from "lucide-react";

export interface ErrorNotice {
  id: number;
  message: string;
}

export function ErrorAlert({
  error,
  dismissAriaLabel,
  onDismiss,
}: {
  error: ErrorNotice;
  dismissAriaLabel: string;
  onDismiss: () => void;
}) {
  return (
    <motion.div
      key={error.id}
      role="alert"
      initial={{ opacity: 0, y: -8, x: 0 }}
      animate={{
        opacity: 1,
        y: 0,
        x: [0, -8, 8, -5, 5, -2, 2, 0],
      }}
      exit={{ opacity: 0, y: -8, scale: 0.98 }}
      transition={{
        opacity: { duration: 0.22 },
        y: { duration: 0.22 },
        x: { duration: 0.45, ease: "easeInOut" },
      }}
      className="mx-auto mt-4 flex w-full max-w-3xl items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/[0.09] px-4 py-3 text-left shadow-[0_12px_32px_-8px_rgba(244,63,94,0.35),inset_0_1px_0_0_rgba(255,255,255,0.08)] backdrop-blur-xl"
    >
      <div className="flex items-center gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-400/30 bg-rose-500/15 text-rose-300">
          <AlertCircle className="h-4 w-4" aria-hidden="true" />
        </span>
        <p className="text-xs font-medium leading-relaxed text-rose-100 sm:text-sm">
          {error.message}
        </p>
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label={dismissAriaLabel}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-rose-300/70 transition-colors hover:bg-rose-500/20 hover:text-rose-100"
      >
        <X className="h-4 w-4" />
      </button>
    </motion.div>
  );
}
