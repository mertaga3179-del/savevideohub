import { ImageResponse } from "next/og";
import { SAVEVH_EMBLEM_PATH } from "@/lib/brand";
import { getDictionary, hasLocale } from "@/lib/i18n";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default async function OpenGraphImage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  const resolvedLang = hasLocale(lang) ? lang : "en";
  const dict = await getDictionary(resolvedLang);

  const subtitle =
    resolvedLang === "tr"
      ? "Ücretsiz Video, MP3 & Steam Fragman İndirici"
      : "Free Video, MP3 & Steam Trailer Downloader";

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
          fontFamily: "sans-serif",
        }}
      >
        {/* Ambient obsidian aurora */}
        <div
          style={{
            position: "absolute",
            width: "760px",
            height: "420px",
            borderRadius: "9999px",
            background:
              "radial-gradient(circle, rgba(139,92,246,0.22) 0%, rgba(6,182,212,0.12) 48%, rgba(7,7,13,0) 75%)",
          }}
        />

        {/* Centered isolated minimalist emblem */}
        <svg
          width="172"
          height="172"
          viewBox="0 0 100 100"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient
              id="svh-og-grad"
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
          <path d={SAVEVH_EMBLEM_PATH} fill="url(#svh-og-grad)" />
        </svg>

        {/* Wordmark */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            marginTop: "24px",
            fontSize: "58px",
            fontWeight: 800,
            letterSpacing: "-0.03em",
            color: "#FFFFFF",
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

        {/* Subtitle */}
        <div
          style={{
            display: "flex",
            marginTop: "14px",
            fontSize: "24px",
            fontWeight: 500,
            color: "#A1A1AA",
          }}
        >
          {subtitle}
        </div>

        {/* Supported platforms pill */}
        <div
          style={{
            display: "flex",
            marginTop: "28px",
            padding: "10px 22px",
            borderRadius: "9999px",
            border: "1px solid rgba(255,255,255,0.12)",
            backgroundColor: "rgba(255,255,255,0.04)",
            fontSize: "16px",
            color: "#D4D4D8",
          }}
        >
          {`${dict.platforms.youtube} · ${dict.platforms.steam} · ${dict.platforms.tiktok} · ${dict.platforms.instagram} · X`}
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
