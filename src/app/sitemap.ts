import type { MetadataRoute } from "next";
import { getBlogPostByKey, getBlogPosts } from "@/data/posts";
import {
  LANDING_PAGE_KEYS,
  LANDING_SLUGS,
  LEGAL_PAGE_KEYS,
  LEGAL_SLUGS,
  SITE_URL,
  SUPPORTED_LOCALES,
} from "@/lib/i18n";

const LAST_MODIFIED = new Date("2026-12-23T00:00:00.000Z");

export default function sitemap(): MetadataRoute.Sitemap {
  const homeAlternates = {
    languages: {
      tr: `${SITE_URL}/tr`,
      en: `${SITE_URL}/en`,
      "x-default": `${SITE_URL}/en`,
    },
  };

  const homeEntries: MetadataRoute.Sitemap = SUPPORTED_LOCALES.map((lang) => ({
    url: `${SITE_URL}/${lang}`,
    lastModified: LAST_MODIFIED,
    changeFrequency: "daily",
    priority: 1,
    alternates: homeAlternates,
  }));

  const platformEntries: MetadataRoute.Sitemap = SUPPORTED_LOCALES.flatMap(
    (lang) =>
      LANDING_PAGE_KEYS.map((key) => ({
        url: `${SITE_URL}/${lang}/${LANDING_SLUGS[lang][key]}`,
        lastModified: LAST_MODIFIED,
        changeFrequency: "weekly" as const,
        priority: key === "steam" ? 0.95 : 0.9,
        alternates: {
          languages: {
            tr: `${SITE_URL}/tr/${LANDING_SLUGS.tr[key]}`,
            en: `${SITE_URL}/en/${LANDING_SLUGS.en[key]}`,
            "x-default": `${SITE_URL}/en/${LANDING_SLUGS.en[key]}`,
          },
        },
      }))
  );

  const blogIndexEntries: MetadataRoute.Sitemap = SUPPORTED_LOCALES.map(
    (lang) => ({
      url: `${SITE_URL}/${lang}/blog`,
      lastModified: LAST_MODIFIED,
      changeFrequency: "weekly",
      priority: 0.85,
      alternates: {
        languages: {
          tr: `${SITE_URL}/tr/blog`,
          en: `${SITE_URL}/en/blog`,
          "x-default": `${SITE_URL}/en/blog`,
        },
      },
    })
  );

  const blogPostEntries: MetadataRoute.Sitemap = SUPPORTED_LOCALES.flatMap(
    (lang) =>
      getBlogPosts(lang).map((post) => {
        const trPost = getBlogPostByKey("tr", post.key);
        const enPost = getBlogPostByKey("en", post.key);

        return {
          url: `${SITE_URL}/${lang}/blog/${post.slug}`,
          lastModified: new Date(`${post.date}T00:00:00.000Z`),
          changeFrequency: "monthly" as const,
          priority: 0.8,
          alternates: {
            languages: {
              tr: `${SITE_URL}/tr/blog/${trPost.slug}`,
              en: `${SITE_URL}/en/blog/${enPost.slug}`,
              "x-default": `${SITE_URL}/en/blog/${enPost.slug}`,
            },
          },
        };
      })
  );

  const legalEntries: MetadataRoute.Sitemap = SUPPORTED_LOCALES.flatMap(
    (lang) =>
      LEGAL_PAGE_KEYS.map((key) => ({
        url: `${SITE_URL}/${lang}/${LEGAL_SLUGS[lang][key]}`,
        lastModified: LAST_MODIFIED,
        changeFrequency: "yearly" as const,
        priority: 0.5,
        alternates: {
          languages: {
            tr: `${SITE_URL}/tr/${LEGAL_SLUGS.tr[key]}`,
            en: `${SITE_URL}/en/${LEGAL_SLUGS.en[key]}`,
            "x-default": `${SITE_URL}/en/${LEGAL_SLUGS.en[key]}`,
          },
        },
      }))
  );

  return [
    ...homeEntries,
    ...platformEntries,
    ...blogIndexEntries,
    ...blogPostEntries,
    ...legalEntries,
  ];
}
