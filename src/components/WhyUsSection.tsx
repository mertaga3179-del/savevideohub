"use client";

import { motion } from "framer-motion";
import { Ban, Gamepad2, Infinity as InfinityIcon, Zap } from "lucide-react";
import type { Dictionary } from "@/lib/i18n";

const FEATURE_ICONS = {
  fast: {
    icon: Zap,
    style: "text-amber-300 border-amber-400/25 bg-amber-500/10",
  },
  adfree: {
    icon: Ban,
    style: "text-emerald-300 border-emerald-400/25 bg-emerald-500/10",
  },
  steam: {
    icon: Gamepad2,
    style:
      "text-purple-200 border-purple-400/40 bg-purple-500/20 shadow-[0_0_20px_-4px_rgba(168,85,247,0.55)]",
  },
  free: {
    icon: InfinityIcon,
    style: "text-sky-300 border-sky-400/25 bg-sky-500/10",
  },
} as const;

export function WhyUsSection({ dict }: { dict: Dictionary["whyUs"] }) {
  return (
    <section
      id="ozellikler"
      className="mx-auto w-full max-w-6xl scroll-mt-24 px-5 py-16 sm:px-8 sm:py-24"
    >
      <div className="mb-12 text-center">
        <span className="inline-block rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] font-medium tracking-wider text-zinc-300 uppercase">
          {dict.badge}
        </span>
        <h2 className="mt-4 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
          {dict.title}
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-sm text-zinc-400 sm:text-base">
          {dict.subtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {dict.features.map((feature, idx) => {
          const iconMeta =
            FEATURE_ICONS[feature.key as keyof typeof FEATURE_ICONS] ??
            FEATURE_ICONS.fast;
          const Icon = iconMeta.icon;

          return (
            <motion.div
              key={feature.key}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{
                duration: 0.5,
                delay: idx * 0.07,
                ease: [0.22, 1, 0.36, 1],
              }}
              className={`rounded-2xl border p-6 backdrop-blur-2xl transition-all duration-300 ${
                feature.featured
                  ? "border-purple-400/35 bg-purple-500/[0.08] shadow-[0_0_40px_-14px_rgba(168,85,247,0.45),inset_0_1px_0_0_rgba(255,255,255,0.14)] hover:border-purple-300/55"
                  : "border-white/10 bg-white/[0.035] shadow-[0_20px_50px_-15px_rgba(0,0,0,0.7),inset_0_1px_0_0_rgba(255,255,255,0.08)] hover:border-white/20 hover:bg-white/[0.055]"
              }`}
            >
              <span
                className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${iconMeta.style}`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>

              <h3 className="mt-5 font-display text-lg font-semibold text-white">
                {feature.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                {feature.description}
              </p>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
