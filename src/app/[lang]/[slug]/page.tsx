import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  LegalPageView,
  buildLegalPageMetadata,
} from "@/components/LegalPageView";
import {
  PlatformLandingPage,
  buildPlatformPageMetadata,
} from "@/components/PlatformLandingPage";
import {
  LANDING_PAGE_KEYS,
  LANDING_SLUGS,
  LEGAL_PAGE_KEYS,
  LEGAL_SLUGS,
  SUPPORTED_LOCALES,
  findLandingKeyBySlug,
  findLegalKeyBySlug,
  getDictionary,
  hasLocale,
} from "@/lib/i18n";

export function generateStaticParams() {
  return SUPPORTED_LOCALES.flatMap((lang) => [
    ...LANDING_PAGE_KEYS.map((key) => ({
      lang,
      slug: LANDING_SLUGS[lang][key],
    })),
    ...LEGAL_PAGE_KEYS.map((key) => ({
      lang,
      slug: LEGAL_SLUGS[lang][key],
    })),
  ]);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>;
}): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!hasLocale(lang)) return {};

  const dict = await getDictionary(lang);

  const pageKey = findLandingKeyBySlug(lang, slug);
  if (pageKey) {
    return buildPlatformPageMetadata(lang, dict, pageKey);
  }

  const legalKey = findLegalKeyBySlug(lang, slug);
  if (legalKey) {
    return buildLegalPageMetadata(lang, dict, legalKey);
  }

  return {};
}

export default async function LocalizedSlugPage({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>;
}) {
  const { lang, slug } = await params;
  if (!hasLocale(lang)) {
    notFound();
  }

  const dict = await getDictionary(lang);

  const pageKey = findLandingKeyBySlug(lang, slug);
  if (pageKey) {
    return <PlatformLandingPage lang={lang} dict={dict} pageKey={pageKey} />;
  }

  const legalKey = findLegalKeyBySlug(lang, slug);
  if (legalKey) {
    return <LegalPageView lang={lang} dict={dict} legalKey={legalKey} />;
  }

  notFound();
}
