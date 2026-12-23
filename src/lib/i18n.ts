import type trDict from "@/dictionaries/tr.json";
import { findBlogKeyAcrossLocales, getBlogPostByKey } from "@/data/posts";

export const SUPPORTED_LOCALES = ["tr", "en"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export type Dictionary = typeof trDict;

const rawEnvSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();

export const SITE_URL = (
  rawEnvSiteUrl && !/(?:vercel\.app|localhost|example\.com)/i.test(rawEnvSiteUrl)
    ? rawEnvSiteUrl
    : "https://savevideohub.net"
).replace(/\/+$/, "");

export const LANDING_PAGE_KEYS = [
  "youtube",
  "steam",
  "tiktok",
  "instagram",
  "twitter",
  "dailymotion",
  "reddit",
  "facebook",
  "streamable",
  "vimeo",
  "youtubeThumbnail",
] as const;

export type LandingPageKey = (typeof LANDING_PAGE_KEYS)[number];
export type LandingPageConfig = Dictionary["landingPages"][LandingPageKey];

export const LANDING_SLUGS: Record<Locale, Record<LandingPageKey, string>> = {
  tr: {
    youtube: "youtube-video-indir",
    steam: "steam-video-indir",
    tiktok: "tiktok-video-indir",
    instagram: "instagram-video-indir",
    twitter: "twitter-x-video-indir",
    dailymotion: "dailymotion-video-indir",
    reddit: "reddit-video-indir",
    facebook: "facebook-video-indir",
    streamable: "streamable-video-indir",
    vimeo: "vimeo-video-indir",
    youtubeThumbnail: "youtube-thumbnail-indir",
  },
  en: {
    youtube: "youtube-video-downloader",
    steam: "steam-video-downloader",
    tiktok: "tiktok-video-downloader",
    instagram: "instagram-video-downloader",
    twitter: "twitter-x-video-downloader",
    dailymotion: "dailymotion-video-downloader",
    reddit: "reddit-video-downloader",
    facebook: "facebook-video-downloader",
    streamable: "streamable-video-downloader",
    vimeo: "vimeo-video-downloader",
    youtubeThumbnail: "youtube-thumbnail-downloader",
  },
};

export const LEGACY_LANDING_REDIRECTS: Record<Locale, Record<string, LandingPageKey>> = {
  tr: {
    "twitter-video-indir": "twitter",
  },
  en: {
    "twitter-video-downloader": "twitter",
    "steam-trailer-downloader": "steam",
  },
};

export const LEGAL_PAGE_KEYS = ["privacy", "terms", "dmca", "contact"] as const;
export type LegalPageKey = (typeof LEGAL_PAGE_KEYS)[number];

export const LEGAL_SLUGS: Record<Locale, Record<LegalPageKey, string>> = {
  tr: {
    privacy: "gizlilik-politikasi",
    terms: "kullanim-sartlari",
    dmca: "dmca",
    contact: "iletisim",
  },
  en: {
    privacy: "privacy-policy",
    terms: "terms-of-service",
    dmca: "dmca",
    contact: "contact",
  },
};

export function hasLocale(value: string): value is Locale {
  return value === "tr" || value === "en";
}

const dictionaryLoaders: Record<Locale, () => Promise<Dictionary>> = {
  tr: () => import("@/dictionaries/tr.json").then((mod) => mod.default),
  en: () => import("@/dictionaries/en.json").then((mod) => mod.default),
};

export async function getDictionary(locale: Locale): Promise<Dictionary> {
  return dictionaryLoaders[locale]();
}

export function findLandingKeyBySlug(
  locale: Locale,
  slug: string
): LandingPageKey | null {
  const entries = Object.entries(LANDING_SLUGS[locale]) as Array<
    [LandingPageKey, string]
  >;
  const match = entries.find(([, mappedSlug]) => mappedSlug === slug);
  return match?.[0] ?? null;
}

export function findLandingKeyAcrossLocales(
  slug: string
): LandingPageKey | null {
  return (
    findLandingKeyBySlug("tr", slug) ?? findLandingKeyBySlug("en", slug)
  );
}

export function findLegalKeyBySlug(
  locale: Locale,
  slug: string
): LegalPageKey | null {
  const entries = Object.entries(LEGAL_SLUGS[locale]) as Array<
    [LegalPageKey, string]
  >;
  const match = entries.find(([, mappedSlug]) => mappedSlug === slug);
  return match?.[0] ?? null;
}

export function findLegalKeyAcrossLocales(slug: string): LegalPageKey | null {
  return findLegalKeyBySlug("tr", slug) ?? findLegalKeyBySlug("en", slug);
}

/**
 * Resolves the equivalent URL in `targetLocale`, preserving platform landing pages,
 * legal pages, `/blog`, and `/blog/[slug]` articles.
 */
export function getSwitchedLocalePath(
  currentPathname: string,
  targetLocale: Locale
): string {
  const segments = currentPathname.split("/").filter(Boolean);
  const currentLang = segments[0];
  const second = segments[1];
  const third = segments[2];

  if (!second) {
    return `/${targetLocale}`;
  }

  if (second === "blog") {
    if (!third) {
      return `/${targetLocale}/blog`;
    }
    const blogKey = findBlogKeyAcrossLocales(third);
    if (blogKey) {
      return `/${targetLocale}/blog/${getBlogPostByKey(targetLocale, blogKey).slug}`;
    }
    return `/${targetLocale}/blog`;
  }

  const landingKey =
    (hasLocale(currentLang) && findLandingKeyBySlug(currentLang, second)) ||
    findLandingKeyAcrossLocales(second);

  if (landingKey) {
    return `/${targetLocale}/${LANDING_SLUGS[targetLocale][landingKey]}`;
  }

  const legalKey =
    (hasLocale(currentLang) && findLegalKeyBySlug(currentLang, second)) ||
    findLegalKeyAcrossLocales(second);

  if (legalKey) {
    return `/${targetLocale}/${LEGAL_SLUGS[targetLocale][legalKey]}`;
  }

  return `/${targetLocale}`;
}
