"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Sparkles } from "lucide-react";

export function LoadingSkeleton({ statuses }: { statuses: string[] }) {
  const [statusIndex, setStatusIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setStatusIndex((prev) => (prev + 1) % statuses.length);
    }, 1150);

    return () => clearInterval(interval);
  }, [statuses.length]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.985 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="mt-8 w-full max-w-3xl text-left"
      aria-live="polite"
      aria-busy="true"
    >
      {/* Glassmorphic Shimmer Card */}
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-2xl shadow-[0_24px_80px_-15px_rgba(0,0,0,0.85),inset_0_1px_0_0_rgba(255,255,255,0.09)] sm:p-5">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-stretch">
          {/* Left 16:9 Thumbnail Shimmer */}
          <div className="skeleton-shimmer aspect-video w-full shrink-0 rounded-xl border border-white/[0.07] bg-white/[0.05] sm:w-64 lg:w-72" />

          {/* Right Metadata & Quality Tabs Shimmer */}
          <div className="flex flex-1 flex-col justify-between gap-4 py-0.5">
            <div className="space-y-2.5">
              <div className="skeleton-shimmer h-5 w-4/5 rounded-lg bg-white/[0.07]" />
              <div className="skeleton-shimmer h-3.5 w-2/5 rounded-md bg-white/[0.05]" />
            </div>

            {/* Tab Switcher Shimmer */}
            <div className="skeleton-shimmer h-10 w-52 rounded-xl border border-white/[0.06] bg-white/[0.04]" />

            {/* Download Buttons Shimmer */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="skeleton-shimmer h-14 rounded-xl border border-white/[0.06] bg-white/[0.05]" />
              <div className="skeleton-shimmer h-14 rounded-xl border border-white/[0.06] bg-white/[0.05]" />
              <div className="skeleton-shimmer h-14 rounded-xl border border-white/[0.06] bg-white/[0.05]" />
            </div>
          </div>
        </div>
      </div>

      {/* Animated Status Text */}
      <div className="mt-4 flex items-center justify-center gap-2.5">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-purple-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-purple-400" />
        </span>
        <Sparkles className="h-3.5 w-3.5 text-purple-300/80" aria-hidden="true" />
        <div className="relative h-5 min-w-[220px] overflow-hidden text-left">
          <AnimatePresence mode="wait">
            <motion.span
              key={statusIndex}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="block text-xs font-medium tracking-wide text-purple-200/90 sm:text-sm"
            >
              {statuses[statusIndex]}
            </motion.span>
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}
