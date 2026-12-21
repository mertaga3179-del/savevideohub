"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import type { Dictionary } from "@/lib/i18n";

export interface FaqItem {
  question: string;
  answer: string;
}

export function FaqSection({
  dict,
  title,
  subtitle,
  faqs,
}: {
  dict: Dictionary["faq"];
  title?: string;
  subtitle?: string;
  faqs?: FaqItem[];
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const activeTitle = title ?? dict.title;
  const activeSubtitle = subtitle ?? dict.subtitle;
  const activeFaqs = faqs ?? dict.items;

  return (
    <section
      id="sss"
      aria-labelledby="sss-heading"
      className="mx-auto w-full max-w-3xl scroll-mt-24 px-5 py-16 sm:px-8 sm:py-24"
    >
      <div className="mb-10 text-center">
        <span className="inline-block rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] font-medium tracking-wider text-purple-300 uppercase">
          {dict.badge}
        </span>
        <h2
          id="sss-heading"
          className="mt-4 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl"
        >
          {activeTitle}
        </h2>
        <p className="mx-auto mt-3 max-w-lg text-sm text-zinc-400 sm:text-base">
          {activeSubtitle}
        </p>
      </div>

      <div className="space-y-3">
        {activeFaqs.map((item, idx) => {
          const isOpen = openIndex === idx;
          const panelId = `faq-panel-${idx}`;
          const buttonId = `faq-button-${idx}`;

          return (
            <div
              key={item.question}
              className={`overflow-hidden rounded-2xl border backdrop-blur-2xl transition-colors duration-300 ${
                isOpen
                  ? "border-purple-400/35 bg-white/[0.055] shadow-[0_12px_40px_-14px_rgba(168,85,247,0.3),inset_0_1px_0_0_rgba(255,255,255,0.1)]"
                  : "border-white/10 bg-white/[0.03] hover:border-white/20"
              }`}
            >
              <h3>
                <button
                  id={buttonId}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left focus:outline-none sm:px-6 sm:py-5"
                >
                  <span className="font-display text-sm font-semibold text-white sm:text-base">
                    {item.question}
                  </span>
                  <motion.span
                    animate={{ rotate: isOpen ? 180 : 0 }}
                    transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                      isOpen
                        ? "border-purple-400/35 bg-purple-500/20 text-purple-200"
                        : "border-white/10 bg-white/[0.04] text-zinc-400"
                    }`}
                  >
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  </motion.span>
                </button>
              </h3>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden"
                  >
                    <p className="border-t border-white/[0.06] px-5 pt-3.5 pb-5 text-sm leading-relaxed text-zinc-400 sm:px-6">
                      {item.answer}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </section>
  );
}
