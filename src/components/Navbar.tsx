"use client";

import type { MouseEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { SaveVideoHubLogo } from "@/components/SaveVideoHubLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  getSwitchedLocalePath,
  type Dictionary,
  type Locale,
} from "@/lib/i18n";

export function Navbar({
  lang,
  dict,
}: {
  lang: Locale;
  dict: Dictionary;
}) {
  const pathname = usePathname() || `/${lang}`;
  const isBlogRoute = pathname.startsWith(`/${lang}/blog`);

  const anchorLinks = [
    { label: dict.navbar.howItWorks, id: "nasil-calisir" },
    { label: dict.navbar.features, id: "ozellikler" },
    { label: dict.navbar.faq, id: "sss" },
  ];

  const handleAnchorClick = (
    e: MouseEvent<HTMLAnchorElement>,
    id: string
  ) => {
    const target = document.getElementById(id);
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const trHref = getSwitchedLocalePath(pathname, "tr");
  const enHref = getSwitchedLocalePath(pathname, "en");

  return (
    <motion.header
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      className="sticky top-0 z-50 w-full border-b border-white/5 bg-[#07070D]/70 backdrop-blur-md"
    >
      {/* Top thin bright specular hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-purple-400/45 to-transparent"
      />

      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-3 sm:px-8">
        {/* Brand Logo + Wordmark */}
        <Link
          href={`/${lang}`}
          className="group flex shrink-0 items-center gap-2 focus:outline-none sm:gap-2.5"
          aria-label={dict.navbar.homeAriaLabel}
        >
          <SaveVideoHubLogo className="h-11 w-11 transition-transform duration-300 group-hover:scale-105 sm:h-12 sm:w-12" />
          <span className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
            SaveVideo
            <span className="bg-gradient-to-r from-[#8B5CF6] to-[#06B6D4] bg-clip-text text-transparent">
              Hub
            </span>
          </span>
        </Link>

        {/* Right Links + TR/EN Language Switcher */}
        <div className="flex items-center gap-1.5 sm:gap-3">
          <nav
            aria-label={dict.navbar.menuAriaLabel}
            className="flex items-center gap-0.5 sm:gap-1.5"
          >
            {anchorLinks.map((link) => (
              <Link
                key={link.id}
                href={`/${lang}#${link.id}`}
                onClick={(e) => handleAnchorClick(e, link.id)}
                className="hidden rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-400 transition-colors duration-200 hover:bg-white/[0.05] hover:text-white sm:inline-block sm:text-sm"
              >
                {link.label}
              </Link>
            ))}

            <Link
              href={`/${lang}/blog`}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors duration-200 sm:text-sm ${
                isBlogRoute
                  ? "bg-white/[0.08] text-white"
                  : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              {dict.navbar.blog}
            </Link>
          </nav>

          {/* Minimalist Dark / Light Theme Toggle */}
          <ThemeToggle
            toLightLabel={dict.navbar.themeToLight}
            toDarkLabel={dict.navbar.themeToDark}
          />

          {/* Glassmorphic TR | EN Language Switcher */}
          <div
            role="group"
            aria-label={dict.navbar.langSwitcherAria}
            className="inline-flex items-center rounded-xl border border-white/10 bg-white/[0.04] p-0.5 backdrop-blur-md shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]"
          >
            <Link
              href={trHref}
              hrefLang="tr"
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold tracking-wide transition-all duration-200 ${
                lang === "tr"
                  ? "bg-gradient-to-r from-[#8B5CF6]/85 to-[#06B6D4]/85 text-white shadow-[0_0_14px_-2px_rgba(139,92,246,0.6),inset_0_1px_0_0_rgba(255,255,255,0.2)]"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              TR
            </Link>
            <span className="px-0.5 text-[10px] text-zinc-600" aria-hidden="true">
              |
            </span>
            <Link
              href={enHref}
              hrefLang="en"
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold tracking-wide transition-all duration-200 ${
                lang === "en"
                  ? "bg-gradient-to-r from-[#8B5CF6]/85 to-[#06B6D4]/85 text-white shadow-[0_0_14px_-2px_rgba(139,92,246,0.6),inset_0_1px_0_0_rgba(255,255,255,0.2)]"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              EN
            </Link>
          </div>
        </div>
      </div>
    </motion.header>
  );
}
