import type { Metadata } from "next";
import { AuroraBackground } from "@/components/AuroraBackground";
import { FaqSection } from "@/components/FaqSection";
import { Footer } from "@/components/Footer";
import { HeroSection } from "@/components/HeroSection";
import { HowItWorksSection } from "@/components/HowItWorksSection";
import { JsonLdSchema } from "@/components/JsonLdSchema";
import { Navbar } from "@/components/Navbar";
import { WhyUsSection } from "@/components/WhyUsSection";
import {
  LANDING_SLUGS,
  SITE_URL,
  type Dictionary,
  type LandingPageKey,
  type Locale,
} from "@/lib/i18n";
import type { PlatformId } from "@/lib/platforms";

export function buildPlatformPageMetadata(
  lang: Locale,
  dict: Dictionary,
  pageKey: LandingPageKey
): Metadata {
  const page = dict.landingPages[pageKey];
  const trPath = `/tr/${LANDING_SLUGS.tr[pageKey]}`;
  const enPath = `/en/${LANDING_SLUGS.en[pageKey]}`;
  const canonicalPath = lang === "tr" ? trPath : enPath;

  const fullTitle = `${page.metaTitle} | SaveVideoHub`;

  return {
    title: page.metaTitle,
    description: page.metaDescription,
    keywords: page.keywords,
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

export function PlatformLandingPage({
  lang,
  dict,
  pageKey,
}: {
  lang: Locale;
  dict: Dictionary;
  pageKey: LandingPageKey;
}) {
  const page = dict.landingPages[pageKey];
  const canonicalUrl = `${SITE_URL}/${lang}/${page.slug}`;

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden">
      <JsonLdSchema
        lang={lang}
        name="SaveVideoHub"
        description={page.metaDescription}
        url={canonicalUrl}
        faqs={page.faqs}
      />
      <AuroraBackground />
      <Navbar lang={lang} dict={dict} />
      <main className="flex flex-1 flex-col items-center">
        <HeroSection
          lang={lang}
          dict={dict}
          overrides={{
            badgeText: page.badgeText,
            headingPrefix: page.headingPrefix,
            headingHighlight: page.headingHighlight,
            description: page.heroDescription,
            inputPlaceholder: page.inputPlaceholder,
            featuredPlatformId: page.platformId as PlatformId,
            initialToolMode:
              pageKey === "youtubeThumbnail" ? "youtube_thumbnail" : "extract",
          }}
        />
        <HowItWorksSection
          dict={dict.howItWorks}
          title={page.stepsTitle}
          subtitle={page.stepsSubtitle}
          steps={page.steps}
        />
        <WhyUsSection dict={dict.whyUs} />
        <FaqSection
          dict={dict.faq}
          title={page.faqTitle}
          subtitle={page.faqSubtitle}
          faqs={page.faqs}
        />
      </main>
      <Footer lang={lang} dict={dict} />
    </div>
  );
}
