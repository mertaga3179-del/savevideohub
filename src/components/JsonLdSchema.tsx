import type { Locale } from "@/lib/i18n";

export interface SchemaFaqItem {
  question: string;
  answer: string;
}

export function JsonLdSchema({
  lang,
  name = "SaveVideoHub",
  description,
  url,
  faqs,
}: {
  lang: Locale;
  name?: string;
  description: string;
  url: string;
  faqs: SchemaFaqItem[];
}) {
  const webApplicationSchema = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name,
    description,
    url,
    applicationCategory: "MultimediaApplication",
    operatingSystem: "Any",
    inLanguage: lang,
    browserRequirements:
      lang === "tr"
        ? "Modern HTML5 tarayıcı gerektirir"
        : "Requires a modern HTML5 web browser",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: lang === "tr" ? "TRY" : "USD",
    },
  };

  const faqPageSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: lang,
    mainEntity: faqs.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webApplicationSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqPageSchema) }}
      />
    </>
  );
}

export function ArticleJsonLd({
  lang,
  headline,
  description,
  datePublished,
  url,
}: {
  lang: Locale;
  headline: string;
  description: string;
  datePublished: string;
  url: string;
}) {
  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline,
    description,
    datePublished,
    dateModified: datePublished,
    inLanguage: lang,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
    author: {
      "@type": "Organization",
      name: "SaveVideoHub",
    },
    publisher: {
      "@type": "Organization",
      name: "SaveVideoHub",
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }}
    />
  );
}
