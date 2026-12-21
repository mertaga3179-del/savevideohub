import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Calendar, Clock } from "lucide-react";
import { AuroraBackground } from "@/components/AuroraBackground";
import { Footer } from "@/components/Footer";
import { HeroSection } from "@/components/HeroSection";
import { ArticleJsonLd } from "@/components/JsonLdSchema";
import { Navbar } from "@/components/Navbar";
import { PlatformIcon } from "@/components/icons/PlatformIcons";
import {
  getBlogPostByKey,
  getBlogPostBySlug,
  getBlogPosts,
} from "@/data/posts";
import {
  SITE_URL,
  SUPPORTED_LOCALES,
  getDictionary,
  hasLocale,
} from "@/lib/i18n";
import { SUPPORTED_PLATFORMS } from "@/lib/platforms";

export function generateStaticParams() {
  return SUPPORTED_LOCALES.flatMap((lang) =>
    getBlogPosts(lang).map((post) => ({
      lang,
      slug: post.slug,
    }))
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>;
}): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!hasLocale(lang)) return {};

  const post = getBlogPostBySlug(lang, slug);
  if (!post) return {};

  const trPost = getBlogPostByKey("tr", post.key);
  const enPost = getBlogPostByKey("en", post.key);

  const canonicalPath = `/${lang}/blog/${post.slug}`;
  const fullTitle = `${post.title} | SaveVideoHub`;

  return {
    title: post.title,
    description: post.description,
    keywords: [post.category, post.relatedTitle, post.platformId, "SaveVideoHub"],
    alternates: {
      canonical: canonicalPath,
      languages: {
        tr: `/tr/blog/${trPost.slug}`,
        en: `/en/blog/${enPost.slug}`,
        "x-default": `/en/blog/${enPost.slug}`,
      },
    },
    openGraph: {
      title: fullTitle,
      description: post.description,
      type: "article",
      publishedTime: post.date,
      authors: ["SaveVideoHub"],
      locale: lang === "tr" ? "tr_TR" : "en_US",
      alternateLocale: lang === "tr" ? "en_US" : "tr_TR",
      url: `${SITE_URL}${canonicalPath}`,
      siteName: "SaveVideoHub",
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description: post.description,
    },
  };
}

export default async function BlogDetailPage({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>;
}) {
  const { lang, slug } = await params;
  if (!hasLocale(lang)) {
    notFound();
  }

  const post = getBlogPostBySlug(lang, slug);
  if (!post) {
    notFound();
  }

  const dict = await getDictionary(lang);
  const platformMeta = SUPPORTED_PLATFORMS.find(
    (p) => p.id === post.platformId
  );
  const otherPosts = getBlogPosts(lang)
    .filter((p) => p.slug !== post.slug)
    .slice(0, 3);
  const canonicalUrl = `${SITE_URL}/${lang}/blog/${post.slug}`;

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden">
      <ArticleJsonLd
        lang={lang}
        headline={post.title}
        description={post.description}
        datePublished={post.date}
        url={canonicalUrl}
      />
      <AuroraBackground />
      <Navbar lang={lang} dict={dict} />

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center px-5 pt-8 pb-20 sm:px-8">
        {/* Back Link */}
        <div className="w-full max-w-3xl">
          <Link
            href={`/${lang}/blog`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{dict.blog.backToBlog}</span>
          </Link>
        </div>

        {/* Directly Working SaveVideoHub URL Box Above Article */}
        <HeroSection
          lang={lang}
          dict={dict}
          overrides={{
            compact: true,
            badgeText: dict.blog.quickToolBadge,
            description: dict.blog.quickToolTitle,
            featuredPlatformId: post.platformId,
          }}
        />

        {/* Article Body */}
        <article className="mt-4 w-full max-w-3xl rounded-2xl border border-white/10 bg-white/[0.035] p-6 backdrop-blur-2xl shadow-[0_24px_70px_-15px_rgba(0,0,0,0.85),inset_0_1px_0_0_rgba(255,255,255,0.08)] sm:p-9">
          <header className="border-b border-white/[0.07] pb-6">
            <div className="mb-4 flex flex-wrap items-center gap-3 text-xs text-zinc-400">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium ${
                  post.platformId === "steam"
                    ? "border-purple-400/40 bg-purple-500/15 text-purple-200"
                    : "border-white/10 bg-white/[0.05] text-zinc-200"
                }`}
              >
                <PlatformIcon
                  platform={post.platformId}
                  className={`h-3 w-3 ${platformMeta?.accentClass ?? "text-white"}`}
                />
                <span>{post.category}</span>
              </span>

              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                <span>{post.readTime}</span>
              </span>

              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                <time dateTime={post.date}>{post.formattedDate}</time>
              </span>
            </div>

            <h1 className="font-display text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
              {post.title}
            </h1>

            <p className="mt-3 text-sm leading-relaxed text-zinc-300 sm:text-base">
              {post.description}
            </p>
          </header>

          <div className="mt-7 space-y-8">
            {post.content.map((section) => (
              <section key={section.heading} className="space-y-3.5">
                <h2 className="font-display text-lg font-bold text-white sm:text-xl">
                  {section.heading}
                </h2>

                {section.paragraphs.map((paragraph, pIdx) => (
                  <p
                    key={pIdx}
                    className="text-sm leading-relaxed text-zinc-300 sm:text-[15px] sm:leading-7"
                  >
                    {paragraph}
                  </p>
                ))}

                {section.bullets && section.bullets.length > 0 && (
                  <ul className="space-y-2.5 pt-1">
                    {section.bullets.map((bullet, bIdx) => (
                      <li
                        key={bIdx}
                        className="flex items-start gap-2.5 text-sm leading-relaxed text-zinc-300 sm:text-[15px]"
                      >
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#06B6D4]" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {section.subsections &&
                  section.subsections.map((sub) => (
                    <div
                      key={sub.heading}
                      className="mt-4 space-y-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4"
                    >
                      <h3 className="font-display text-base font-semibold text-zinc-100">
                        {sub.heading}
                      </h3>
                      {sub.paragraphs.map((p, idx) => (
                        <p
                          key={idx}
                          className="text-sm leading-relaxed text-zinc-400"
                        >
                          {p}
                        </p>
                      ))}
                      {sub.bullets && sub.bullets.length > 0 && (
                        <ul className="space-y-1.5 pt-1">
                          {sub.bullets.map((b, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-2 text-xs leading-relaxed text-zinc-300 sm:text-sm"
                            >
                              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-cyan-400" />
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}

                {section.internalLink && (
                  <div className="pt-1">
                    <Link
                      href={section.internalLink.href}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 underline decoration-purple-400/40 underline-offset-4 transition-colors hover:text-purple-200 sm:text-sm"
                    >
                      <span>{section.internalLink.label}</span>
                    </Link>
                  </div>
                )}
              </section>
            ))}
          </div>

          {/* Dedicated Tool CTA */}
          <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-xl border border-purple-400/25 bg-purple-500/[0.08] p-5 sm:flex-row sm:items-center">
            <div>
              <p className="font-display text-sm font-semibold text-white">
                {post.relatedTitle}
              </p>
              <p className="mt-0.5 text-xs text-zinc-400">
                {post.relatedDescription ??
                  (post.relatedLandingKey
                    ? dict.landingPages[post.relatedLandingKey].metaDescription
                    : dict.metadata.homeDescription)}
              </p>
            </div>
            <Link
              href={post.relatedPath}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-purple-400/45 bg-gradient-to-r from-[#8B5CF6]/80 to-[#06B6D4]/80 px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-95"
            >
              <span>{dict.blog.relatedToolLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </article>

        {/* Other Guides */}
        <section className="mt-10 w-full max-w-3xl">
          <h2 className="mb-4 font-display text-sm font-semibold tracking-wider text-zinc-400 uppercase">
            {dict.blog.allGuidesCta}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {otherPosts.map((other) => (
              <Link
                key={other.slug}
                href={`/${lang}/blog/${other.slug}`}
                className="rounded-xl border border-white/10 bg-white/[0.03] p-4 transition-colors hover:border-purple-400/35 hover:bg-white/[0.055]"
              >
                <span className="text-[11px] font-medium text-purple-300">
                  {other.category}
                </span>
                <p className="mt-1 line-clamp-2 font-display text-xs font-semibold text-white">
                  {other.title}
                </p>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <Footer lang={lang} dict={dict} />
    </div>
  );
}
