"use client";

import { motion } from "framer-motion";
import { AlertCircle, Info, X } from "lucide-react";

export interface ErrorNotice {
  id: number;
  message: string;
  variant?: "error" | "info";
  title?: string;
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
  const isInfo = error.variant === "info";

  return (
    <motion.div
      key={error.id}
      role={isInfo ? "status" : "alert"}
      initial={{ opacity: 0, y: -8, x: 0 }}
      animate={{
        opacity: 1,
        y: 0,
        x: isInfo ? 0 : [0, -8, 8, -5, 5, -2, 2, 0],
      }}
      exit={{ opacity: 0, y: -8, scale: 0.98 }}
      transition={{
        opacity: { duration: 0.22 },
        y: { duration: 0.22 },
        x: { duration: isInfo ? 0.2 : 0.45, ease: "easeInOut" },
      }}
      className={
        isInfo
          ? "mx-auto mt-4 flex w-full max-w-3xl items-start justify-between gap-3 rounded-xl border border-violet-400/35 bg-gradient-to-r from-violet-500/[0.12] via-purple-500/[0.09] to-cyan-500/[0.1] px-4 py-3.5 text-left shadow-[0_12px_36px_-10px_rgba(139,92,246,0.42),inset_0_1px_0_0_rgba(255,255,255,0.12)] backdrop-blur-xl"
          : "mx-auto mt-4 flex w-full max-w-3xl items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/[0.09] px-4 py-3 text-left shadow-[0_12px_32px_-8px_rgba(244,63,94,0.35),inset_0_1px_0_0_rgba(255,255,255,0.08)] backdrop-blur-xl"
      }
    >
      <div className="flex items-start gap-3">
        <span
          className={
            isInfo
              ? "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-400/35 bg-gradient-to-br from-violet-500/25 to-cyan-500/25 text-cyan-200"
              : "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-400/30 bg-rose-500/15 text-rose-300"
          }
        >
          {isInfo ? (
            <Info className="h-4 w-4" aria-hidden="true" />
          ) : (
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
          )}
        </span>
        <div className="space-y-0.5">
          {isInfo && error.title && (
            <p className="text-xs font-semibold tracking-wide text-cyan-200">
              {error.title}
            </p>
          )}
          <p
            className={`text-xs font-medium leading-relaxed sm:text-sm ${
              isInfo ? "text-zinc-100" : "text-rose-100"
            }`}
          >
            {error.message}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label={dismissAriaLabel}
        className={
          isInfo
            ? "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
            : "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-rose-300/70 transition-colors hover:bg-rose-500/20 hover:text-rose-100"
        }
      >
        <X className="h-4 w-4" />
      </button>
    </motion.div>
  );
}
