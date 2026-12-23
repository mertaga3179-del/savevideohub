import { NextResponse, type NextRequest } from "next/server";
import {
  SUPPORTED_LOCALES,
  findLandingKeyAcrossLocales,
  findLegalKeyAcrossLocales,
  LANDING_SLUGS,
  LEGACY_LANDING_REDIRECTS,
  LEGAL_SLUGS,
  type Locale,
} from "@/lib/i18n";

function detectPreferredLocale(request: NextRequest): Locale {
  const acceptLanguage = request.headers.get("accept-language") ?? "";
  // Inspect top language tags ordered by client preference
  const preferred = acceptLanguage
    .split(",")
    .map((part) => part.split(";")[0]?.trim().toLowerCase())
    .filter(Boolean);

  for (const tag of preferred) {
    if (tag === "tr" || tag.startsWith("tr-")) {
      return "tr";
    }
    if (tag === "en" || tag.startsWith("en-")) {
      return "en";
    }
  }

  return "en";
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip Next.js internals, API routes, metadata endpoints, and static files
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname === "/sitemap.xml" ||
    pathname === "/robots.txt" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/llms.txt" ||
    pathname === "/icon" ||
    pathname.startsWith("/icon") ||
    pathname === "/favicon.ico" ||
    /\.[^/]+$/.test(pathname)
  ) {
    return NextResponse.next();
  }

  const hasSupportedPrefix = SUPPORTED_LOCALES.some(
    (locale) =>
      pathname === `/${locale}` || pathname.startsWith(`/${locale}/`)
  );

  if (hasSupportedPrefix) {
    const [, langPrefix, maybeSlug] = pathname.split("/");
    if (
      (langPrefix === "tr" || langPrefix === "en") &&
      maybeSlug &&
      LEGACY_LANDING_REDIRECTS[langPrefix][maybeSlug]
    ) {
      const targetKey = LEGACY_LANDING_REDIRECTS[langPrefix][maybeSlug];
      const canonicalUrl = request.nextUrl.clone();
      canonicalUrl.pathname = `/${langPrefix}/${LANDING_SLUGS[langPrefix][targetKey]}`;
      return NextResponse.redirect(canonicalUrl, 308);
    }
    return NextResponse.next();
  }

  const targetLocale = detectPreferredLocale(request);
  const cleanSlug = pathname.replace(/^\/+|\/+$/g, "");

  const redirectUrl = request.nextUrl.clone();

  if (!cleanSlug) {
    redirectUrl.pathname = `/${targetLocale}`;
    return NextResponse.redirect(redirectUrl);
  }

  // Redirect legacy unprefixed or deprecated SEO slugs cleanly
  const legacyKey =
    LEGACY_LANDING_REDIRECTS.tr[cleanSlug] ??
    LEGACY_LANDING_REDIRECTS.en[cleanSlug];
  if (legacyKey) {
    redirectUrl.pathname = `/${targetLocale}/${LANDING_SLUGS[targetLocale][legacyKey]}`;
    return NextResponse.redirect(redirectUrl, 308);
  }
  const matchedLandingKey = findLandingKeyAcrossLocales(cleanSlug);
  if (matchedLandingKey) {
    redirectUrl.pathname = `/${targetLocale}/${LANDING_SLUGS[targetLocale][matchedLandingKey]}`;
    return NextResponse.redirect(redirectUrl);
  }

  const matchedLegalKey = findLegalKeyAcrossLocales(cleanSlug);
  if (matchedLegalKey) {
    redirectUrl.pathname = `/${targetLocale}/${LEGAL_SLUGS[targetLocale][matchedLegalKey]}`;
    return NextResponse.redirect(redirectUrl);
  }

  redirectUrl.pathname = `/${targetLocale}${pathname}`;
  return NextResponse.redirect(redirectUrl);
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|icon|sitemap\\.xml|robots\\.txt|manifest\\.webmanifest|llms\\.txt).*)",
  ],
};
