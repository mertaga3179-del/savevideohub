import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Calendar, Clock } from "lucide-react";
import { AuroraBackground } from "@/components/AuroraBackground";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { PlatformIcon } from "@/components/icons/PlatformIcons";
import { getBlogPosts } from "@/data/posts";
import {
  SITE_URL,
  SUPPORTED_LOCALES,
  getDictionary,
  hasLocale,
} from "@/lib/i18n";
import { SUPPORTED_PLATFORMS } from "@/lib/platforms";

export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((lang) => ({ lang }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};

  const dict = await getDictionary(lang);
  const canonicalPath = `/${lang}/blog`;
  const fullTitle = `${dict.blog.metaTitle} | SaveVideoHub`;

  return {
    title: dict.blog.metaTitle,
    description: dict.blog.metaDescription,
    keywords: dict.metadata.keywords,
    alternates: {
      canonical: canonicalPath,
      languages: {
        tr: "/tr/blog",
        en: "/en/blog",
        "x-default": "/en/blog",
      },
    },
    openGraph: {
      title: fullTitle,
      description: dict.blog.metaDescription,
      type: "website",
      locale: lang === "tr" ? "tr_TR" : "en_US",
      alternateLocale: lang === "tr" ? "en_US" : "tr_TR",
      url: `${SITE_URL}${canonicalPath}`,
      siteName: "SaveVideoHub",
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description: dict.blog.metaDescription,
    },
  };
}

export default async function BlogIndexPage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!hasLocale(lang)) {
    notFound();
  }

  const dict = await getDictionary(lang);
  const posts = getBlogPosts(lang);

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden">
      <AuroraBackground />
      <Navbar lang={lang} dict={dict} />

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 pt-16 pb-20 sm:px-8 sm:pt-24">
        {/* Header */}
        <header className="mb-12 text-center">
          <span className="inline-block rounded-full border border-white/10 bg-white/[0.035] px-3.5 py-1 text-[11px] font-medium tracking-wider text-purple-300 uppercase">
            {dict.blog.badge}
          </span>
          <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            {dict.blog.title}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base">
            {dict.blog.subtitle}
          </p>
        </header>

        {/* Glassmorphic Blog Cards Grid */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {posts.map((post) => {
            const platformMeta = SUPPORTED_PLATFORMS.find(
              (p) => p.id === post.platformId
            );

            return (
              <article
                key={post.slug}
                className="group flex flex-col justify-between rounded-2xl border border-white/10 bg-white/[0.035] p-6 backdrop-blur-2xl shadow-[0_20px_60px_-15px_rgba(0,0,0,0.8),inset_0_1px_0_0_rgba(255,255,255,0.08)] transition-all duration-300 hover:border-purple-400/35 hover:bg-white/[0.055]"
              >
                <div>
                  {/* Meta Row */}
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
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

                    <div className="flex items-center gap-3 text-[11px] text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-zinc-500" aria-hidden="true" />
                        <span>{post.readTime}</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3 text-zinc-500" aria-hidden="true" />
                        <time dateTime={post.date}>{post.formattedDate}</time>
                      </span>
                    </div>
                  </div>

                  <h2 className="font-display text-lg font-bold leading-snug text-white transition-colors group-hover:text-purple-200 sm:text-xl">
                    <Link href={`/${lang}/blog/${post.slug}`}>{post.title}</Link>
                  </h2>

                  <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
                    {post.description}
                  </p>
                </div>

                <div className="mt-6 border-t border-white/[0.06] pt-4">
                  <Link
                    href={`/${lang}/blog/${post.slug}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-300 transition-colors hover:text-cyan-300"
                  >
                    <span>{dict.blog.readGuide}</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </main>

      <Footer lang={lang} dict={dict} />
    </div>
  );
}
