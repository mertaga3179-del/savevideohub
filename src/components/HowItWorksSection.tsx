"use client";

import { motion } from "framer-motion";
import { Download, Link2, SlidersHorizontal } from "lucide-react";
import type { Dictionary } from "@/lib/i18n";

const STEP_STYLES = [
  {
    icon: Link2,
    accent: "from-purple-400/25 to-violet-500/10 text-purple-300 border-purple-400/25",
  },
  {
    icon: SlidersHorizontal,
    accent: "from-fuchsia-400/25 to-purple-500/10 text-fuchsia-300 border-fuchsia-400/25",
  },
  {
    icon: Download,
    accent: "from-sky-400/25 to-blue-500/10 text-sky-300 border-sky-400/25",
  },
];

export interface HowItWorksStep {
  number: string;
  title: string;
  description: string;
}

export function HowItWorksSection({
  dict,
  title,
  subtitle,
  steps,
}: {
  dict: Dictionary["howItWorks"];
  title?: string;
  subtitle?: string;
  steps?: HowItWorksStep[];
}) {
  const activeTitle = title ?? dict.title;
  const activeSubtitle = subtitle ?? dict.subtitle;
  const activeSteps = steps ?? dict.steps;

  return (
    <section
      id="nasil-calisir"
      className="mx-auto w-full max-w-6xl scroll-mt-24 px-5 py-16 sm:px-8 sm:py-24"
    >
      <div className="mb-12 text-center">
        <span className="inline-block rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] font-medium tracking-wider text-purple-300 uppercase">
          {dict.badge}
        </span>
        <h2 className="mt-4 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
          {activeTitle}
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-sm text-zinc-400 sm:text-base">
          {activeSubtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {activeSteps.map((step, idx) => {
          const style = STEP_STYLES[idx % STEP_STYLES.length];
          const Icon = style.icon;

          return (
            <motion.div
              key={step.number}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{
                duration: 0.55,
                delay: idx * 0.08,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035] p-6 backdrop-blur-2xl shadow-[0_20px_60px_-15px_rgba(0,0,0,0.75),inset_0_1px_0_0_rgba(255,255,255,0.08)] transition-colors duration-300 hover:border-white/20 hover:bg-white/[0.055]"
            >
              {/* Giant Background Step Number */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-3 right-4 font-display text-7xl font-extrabold tracking-tighter text-white/[0.04] transition-colors duration-300 group-hover:text-purple-400/[0.09]"
              >
                {step.number}
              </span>

              <div className="relative z-10 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border bg-gradient-to-br ${style.accent}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="font-display text-xs font-semibold tracking-widest text-zinc-500">
                    {dict.stepPrefix} {step.number}
                  </span>
                </div>

                <div>
                  <h3 className="font-display text-lg font-semibold text-white">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                    {step.description}
                  </p>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
