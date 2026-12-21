import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuroraBackground } from "@/components/AuroraBackground";
import { FaqSection } from "@/components/FaqSection";
import { Footer } from "@/components/Footer";
import { HeroSection } from "@/components/HeroSection";
import { HowItWorksSection } from "@/components/HowItWorksSection";
import { JsonLdSchema } from "@/components/JsonLdSchema";
import { Navbar } from "@/components/Navbar";
import { WhyUsSection } from "@/components/WhyUsSection";
import { SITE_URL, getDictionary, hasLocale } from "@/lib/i18n";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};

  const dict = await getDictionary(lang);
  const canonicalPath = `/${lang}`;

  return {
    title: {
      absolute: dict.metadata.homeTitle,
    },
    description: dict.metadata.homeDescription,
    keywords: dict.metadata.keywords,
    alternates: {
      canonical: canonicalPath,
      languages: {
        tr: "/tr",
        en: "/en",
        "x-default": "/en",
      },
    },
    openGraph: {
      title: dict.metadata.homeTitle,
      description: dict.metadata.homeDescription,
      type: "website",
      locale: lang === "tr" ? "tr_TR" : "en_US",
      alternateLocale: lang === "tr" ? "en_US" : "tr_TR",
      url: `${SITE_URL}${canonicalPath}`,
      siteName: "SaveVideoHub",
    },
    twitter: {
      card: "summary_large_image",
      title: dict.metadata.homeTitle,
      description: dict.metadata.homeDescription,
    },
  };
}

export default async function LocalizedHomePage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!hasLocale(lang)) {
    notFound();
  }

  const dict = await getDictionary(lang);

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden">
      <JsonLdSchema
        lang={lang}
        name="SaveVideoHub"
        description={dict.metadata.homeDescription}
        url={`${SITE_URL}/${lang}`}
        faqs={dict.faq.items}
      />
      <AuroraBackground />
      <Navbar lang={lang} dict={dict} />
      <main className="flex flex-1 flex-col items-center">
        <HeroSection lang={lang} dict={dict} />
        <HowItWorksSection dict={dict.howItWorks} />
        <WhyUsSection dict={dict.whyUs} />
        <FaqSection dict={dict.faq} />
      </main>
      <Footer lang={lang} dict={dict} />
    </div>
  );
}
