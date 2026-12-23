import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Clock, Mail, ShieldCheck } from "lucide-react";
import { AuroraBackground } from "@/components/AuroraBackground";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import {
  LEGAL_SLUGS,
  SITE_URL,
  type Dictionary,
  type LegalPageKey,
  type Locale,
} from "@/lib/i18n";

export function buildLegalPageMetadata(
  lang: Locale,
  dict: Dictionary,
  legalKey: LegalPageKey
): Metadata {
  const page = dict.legalPages[legalKey];
  const trPath = `/tr/${LEGAL_SLUGS.tr[legalKey]}`;
  const enPath = `/en/${LEGAL_SLUGS.en[legalKey]}`;
  const canonicalPath = lang === "tr" ? trPath : enPath;
  const fullTitle = `${page.metaTitle} | SaveVideoHub`;

  return {
    title: page.metaTitle,
    description: page.metaDescription,
    alternates: {
      canonical: canonicalPath,
      languages: {
        tr: trPath,
        en: enPath,
        "x-default": enPath,
      },
    },
    openGraph: {
      title: fullTitle,
      description: page.metaDescription,
      type: "website",
      locale: lang === "tr" ? "tr_TR" : "en_US",
      alternateLocale: lang === "tr" ? "en_US" : "tr_TR",
      url: `${SITE_URL}${canonicalPath}`,
      siteName: "SaveVideoHub",
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description: page.metaDescription,
    },
  };
}

export function LegalPageView({
  lang,
  dict,
  legalKey,
}: {
  lang: Locale;
  dict: Dictionary;
  legalKey: LegalPageKey;
}) {
  const page = dict.legalPages[legalKey];
  const common = dict.legalCommon;

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden">
      <AuroraBackground />
      <Navbar lang={lang} dict={dict} />

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-5 pt-12 pb-20 sm:px-8 sm:pt-16">
        <div className="mb-6">
          <Link
            href={`/${lang}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{common.backHome}</span>
          </Link>
        </div>

        <article className="rounded-2xl border border-white/10 bg-white/[0.035] p-6 backdrop-blur-2xl shadow-[0_24px_70px_-15px_rgba(0,0,0,0.85),inset_0_1px_0_0_rgba(255,255,255,0.08)] sm:p-10">
          <header className="border-b border-white/[0.07] pb-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-400/35 bg-purple-500/15 px-3 py-1 text-[11px] font-medium text-purple-200">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{page.badge}</span>
              </span>

              <span className="text-xs text-zinc-400">
                {common.lastUpdatedLabel}{" "}
                <strong className="font-medium text-zinc-200">
                  {page.lastUpdated}
                </strong>
              </span>
            </div>

            <h1 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
              {page.title}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400 sm:text-base">
              {page.subtitle}
            </p>
          </header>

          <div className="mt-8 space-y-7">
            {page.sections.map((section) => (
              <section key={section.heading} className="space-y-3">
                <h2 className="font-display text-lg font-bold text-white">
                  {section.heading}
                </h2>
                {section.paragraphs.map((paragraph, idx) => (
                  <p
                    key={idx}
                    className="text-sm leading-relaxed text-zinc-300 sm:text-[15px] sm:leading-7"
                  >
                    {paragraph}
                  </p>
                ))}
              </section>
            ))}

            {/* Dedicated Contact Card on /contact and /iletisim */}
            {legalKey === "contact" && (
              <div className="mt-6 flex flex-col justify-between gap-5 rounded-2xl border border-purple-400/30 bg-purple-500/[0.08] p-5 shadow-[0_0_32px_-12px_rgba(139,92,246,0.4),inset_0_1px_0_0_rgba(255,255,255,0.12)] sm:flex-row sm:items-center sm:p-6">
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-medium text-purple-200">
                    <Mail className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                    <span>{common.contactEmailLabel}</span>
                  </div>
                  <a
                    href={`mailto:${common.contactEmail}`}
                    className="inline-block font-display text-lg font-bold text-white transition-colors hover:text-cyan-300 sm:text-xl"
                  >
                    {common.contactEmail}
                  </a>
                  <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                    <Clock className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                    <span>
                      {common.responseTimeLabel}: {common.responseTimeValue}
                    </span>
                  </div>
                </div>

                <a
                  href={`mailto:${common.contactEmail}`}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-purple-400/45 bg-gradient-to-r from-[#8B5CF6]/85 to-[#06B6D4]/85 px-5 py-2.5 text-xs font-semibold text-white shadow-[0_0_20px_-4px_rgba(139,92,246,0.6)] transition-opacity hover:opacity-95 sm:text-sm"
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  <span>{common.mailButton}</span>
                </a>
              </div>
            )}
          </div>
        </article>
      </main>

      <Footer lang={lang} dict={dict} />
    </div>
  );
}
