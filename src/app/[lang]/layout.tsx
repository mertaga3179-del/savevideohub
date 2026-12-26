import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import Script from "next/script";
import { Analytics } from "@vercel/analytics/next";
import {
  SITE_URL,
  SUPPORTED_LOCALES,
  getDictionary,
  hasLocale,
} from "@/lib/i18n";
import "../globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((lang) => ({ lang }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  const resolvedLang = hasLocale(lang) ? lang : "en";
  const dict = await getDictionary(resolvedLang);

  const canonicalPath = `/${resolvedLang}`;

  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: dict.metadata.homeTitle,
      template: "%s | SaveVideoHub",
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
      locale: resolvedLang === "tr" ? "tr_TR" : "en_US",
      alternateLocale: resolvedLang === "tr" ? "en_US" : "tr_TR",
      url: `${SITE_URL}${canonicalPath}`,
      siteName: "SaveVideoHub",
    },
    twitter: {
      card: "summary_large_image",
      title: dict.metadata.homeTitle,
      description: dict.metadata.homeDescription,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
  };
}

export default async function LangLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;

  if (!hasLocale(lang)) {
    notFound();
  }

  const gaId = process.env.NEXT_PUBLIC_GA_ID?.trim();

  return (
    <html
      lang={lang}
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${inter.variable} dark h-full scroll-smooth antialiased`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(localStorage.getItem("savevideohub_theme")==="light"){var r=document.documentElement;r.classList.remove("dark");r.classList.add("light");r.style.colorScheme="light";}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-full bg-[#07070D] font-sans text-zinc-100 selection:bg-purple-500/30 selection:text-purple-100">
        {children}
        <Analytics />
        {gaId && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`}
              strategy="afterInteractive"
            />
            <Script id="google-analytics" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', ${JSON.stringify(gaId)});
              `}
            </Script>
          </>
        )}
      </body>
    </html>
  );
}
