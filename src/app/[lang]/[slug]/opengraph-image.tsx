import { ImageResponse } from "next/og";
import { SAVEVH_EMBLEM_PATH } from "@/lib/brand";
import {
  findLandingKeyBySlug,
  findLegalKeyBySlug,
  getDictionary,
  hasLocale,
} from "@/lib/i18n";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default async function PlatformOpenGraphImage({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>;
}) {
  const { lang, slug } = await params;
  const resolvedLang = hasLocale(lang) ? lang : "en";
  const dict = await getDictionary(resolvedLang);
  const pageKey = findLandingKeyBySlug(resolvedLang, slug);
  const page = pageKey ? dict.landingPages[pageKey] : null;
  const legalKey = findLegalKeyBySlug(resolvedLang, slug);
  const legalPage = legalKey ? dict.legalPages[legalKey] : null;

  const heading = page
    ? `${page.headingPrefix} ${page.headingHighlight}`
    : legalPage
      ? legalPage.title
      : dict.metadata.homeTitle;
  const badge = page
    ? page.badgeText
    : legalPage
      ? legalPage.badge
      : dict.hero.badgeText;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#07070D",
          position: "relative",
          padding: "0 72px",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            position: "absolute",
            width: "780px",
            height: "440px",
            borderRadius: "9999px",
            background:
              "radial-gradient(circle, rgba(139,92,246,0.25) 0%, rgba(6,182,212,0.14) 50%, rgba(7,7,13,0) 75%)",
          }}
        />

        <svg
          width="156"
          height="156"
          viewBox="0 0 100 100"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient
              id="svh-slug-og-grad"
              x1="20"
              y1="20"
              x2="82"
              y2="78"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#8B5CF6" />
              <stop offset="100%" stopColor="#06B6D4" />
            </linearGradient>
          </defs>
          <path d={SAVEVH_EMBLEM_PATH} fill="url(#svh-slug-og-grad)" />
        </svg>

        <div
          style={{
            display: "flex",
            marginTop: "22px",
            fontSize: "44px",
            fontWeight: 800,
            letterSpacing: "-0.03em",
            color: "#FFFFFF",
            textAlign: "center",
          }}
        >
          {heading}
        </div>

        <div
          style={{
            display: "flex",
            marginTop: "16px",
            padding: "8px 20px",
            borderRadius: "9999px",
            border: "1px solid rgba(139,92,246,0.45)",
            backgroundColor: "rgba(139,92,246,0.14)",
            fontSize: "18px",
            fontWeight: 600,
            color: "#E4E4E7",
          }}
        >
          {badge}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            marginTop: "28px",
            fontSize: "24px",
            fontWeight: 700,
            color: "#A1A1AA",
          }}
        >
          <span>SaveVideo</span>
          <span
            style={{
              backgroundImage: "linear-gradient(90deg, #8B5CF6, #06B6D4)",
              backgroundClip: "text",
              color: "transparent",
            }}
          >
            Hub
          </span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
