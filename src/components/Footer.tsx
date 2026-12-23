"use client";

import type { MouseEvent } from "react";
import Link from "next/link";
import { Mail, Sparkles } from "lucide-react";
import { SaveVideoHubLogo } from "@/components/SaveVideoHubLogo";
import {
  LANDING_PAGE_KEYS,
  LEGAL_PAGE_KEYS,
  type Dictionary,
  type Locale,
} from "@/lib/i18n";

export function Footer({
  lang,
  dict,
}: {
  lang: Locale;
  dict: Dictionary;
}) {
  const scrollToSection = (
    e: MouseEvent<HTMLAnchorElement>,
    id: string
  ) => {
    const target = document.getElementById(id);
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <footer className="mt-10 border-t border-white/[0.06] bg-[#07070D]/80 backdrop-blur-xl">
      <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        {/* Internal SEO Platform Links */}
        <div className="mb-6 flex flex-col gap-3 border-b border-white/[0.06] pb-6">
          <span className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
            {dict.footer.platformDownloadersLabel}
          </span>
          <nav
            aria-label={dict.footer.platformLinksAria}
            className="flex flex-wrap items-center gap-2"
          >
            <Link
              href={`/${lang}`}
              className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:bg-white/[0.06] hover:text-white"
            >
              {dict.footer.allPlatformsLabel}
            </Link>
            {LANDING_PAGE_KEYS.map((key) => {
              const page = dict.landingPages[key];
              const isFeatured = "featured" in page && Boolean(page.featured);

              return (
                <Link
                  key={page.slug}
                  href={`/${lang}/${page.slug}`}
                  className={
                    isFeatured
                      ? "inline-flex items-center gap-1.5 rounded-lg border border-purple-400/40 bg-purple-500/[0.14] px-3 py-1.5 text-xs font-medium text-purple-100 shadow-[0_0_20px_-6px_rgba(168,85,247,0.55)] transition-colors hover:border-purple-300/65 hover:bg-purple-500/[0.22]"
                      : "rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:bg-white/[0.06] hover:text-white"
                  }
                >
                  {isFeatured && (
                    <Sparkles className="h-3 w-3 text-purple-300" aria-hidden="true" />
                  )}
                  <span>{page.navLabel}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Legal & Trust Links */}
        <div className="mb-8 flex flex-col gap-3 border-b border-white/[0.06] pb-6 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
            {dict.footer.legalLinksLabel}
          </span>
          <nav
            aria-label={dict.footer.legalLinksAria}
            className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-zinc-400"
          >
            {LEGAL_PAGE_KEYS.map((key) => {
              const legal = dict.legalPages[key];
              return (
                <Link
                  key={key}
                  href={`/${lang}/${legal.slug}`}
                  className="transition-colors hover:text-white"
                >
                  {legal.navLabel}
                </Link>
              );
            })}
            <a
              href={`mailto:${dict.legalCommon.contactEmail}`}
              className="inline-flex items-center gap-1.5 text-zinc-300 transition-colors hover:text-cyan-300"
            >
              <Mail className="h-3.5 w-3.5 text-purple-300" aria-hidden="true" />
              <span>{dict.legalCommon.contactEmail}</span>
            </a>
          </nav>
        </div>

        {/* Bottom Copyright & Section Anchors */}
        <div className="flex flex-col items-center justify-between gap-4 text-xs text-zinc-500 sm:flex-row">
          <div className="flex items-center gap-2.5">
            <Link
              href={`/${lang}`}
              className="flex items-center gap-2 transition-opacity hover:opacity-90"
            >
              <SaveVideoHubLogo className="h-7 w-7" />
              <span className="font-display text-sm font-bold tracking-tight text-zinc-100">
                SaveVideo
                <span className="bg-gradient-to-r from-[#8B5CF6] to-[#06B6D4] bg-clip-text text-transparent">
                  Hub
                </span>
              </span>
            </Link>
            <span className="text-zinc-600">·</span>
            <span>{dict.footer.copyright}</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5">
            <Link
              href={`/${lang}/blog`}
              className="transition-colors hover:text-zinc-200"
            >
              {dict.navbar.blog}
            </Link>
            <Link
              href={`/${lang}#nasil-calisir`}
              onClick={(e) => scrollToSection(e, "nasil-calisir")}
              className="transition-colors hover:text-zinc-200"
            >
              {dict.navbar.howItWorks}
            </Link>
            <Link
              href={`/${lang}#ozellikler`}
              onClick={(e) => scrollToSection(e, "ozellikler")}
              className="transition-colors hover:text-zinc-200"
            >
              {dict.navbar.features}
            </Link>
            <Link
              href={`/${lang}#sss`}
              onClick={(e) => scrollToSection(e, "sss")}
              className="transition-colors hover:text-zinc-200"
            >
              {dict.navbar.faq}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
