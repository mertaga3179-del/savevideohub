import { NextResponse } from "next/server";

const UPSTREAM_CONNECT_TIMEOUT_MS = 15_000;
const MAX_REDIRECT_HOPS = 3;

const ALLOWED_STEAM_CDN_EXACT_HOSTS = new Set([
  "steamcdn-a.akamaihd.net",
  "steamvideo-a.akamaihd.net",
  "steamuserimages-a.akamaihd.net",
]);

const ALLOWED_STEAM_CDN_SUFFIXES = [".steamstatic.com", ".steampowered.com"];

function isAllowedSteamCdnHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (ALLOWED_STEAM_CDN_EXACT_HOSTS.has(lower)) {
    return true;
  }
  if (lower === "steamstatic.com" || lower === "steampowered.com") {
    return true;
  }
  return ALLOWED_STEAM_CDN_SUFFIXES.some((suffix) => lower.endsWith(suffix));
}

function parseAllowedTargetUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (!isAllowedSteamCdnHostname(parsed.hostname)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function inferExtensionFromUrl(targetUrl: URL): string {
  const match = targetUrl.pathname.match(/\.(mp4|webm|m3u8|mpd|jpe?g|png)$/i);
  if (!match) return "mp4";
  const ext = match[1].toLowerCase();
  return ext === "jpeg" ? "jpg" : ext;
}

function inferContentTypeFromExt(ext: string): string {
  switch (ext) {
    case "webm":
      return "video/webm";
    case "m3u8":
      return "application/vnd.apple.mpegurl";
    case "mpd":
      return "application/dash+xml";
    case "jpg":
      return "image/jpeg";
    case "png":
      return "image/png";
    default:
      return "video/mp4";
  }
}

function sanitizeFilename(rawName: string | null, fallbackExt: string): string {
  const cleaned = (rawName ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/["\\/\r\n\t]+/g, "-")
    .replace(/[^a-zA-Z0-9._ -]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 120);

  if (!cleaned) {
    return `steam-video.${fallbackExt}`;
  }

  if (/\.(mp4|webm|m3u8|mpd|jpg|jpeg|png)$/i.test(cleaned)) {
    return cleaned;
  }

  return `${cleaned}.${fallbackExt}`;
}

async function fetchWithSafeRedirects(initialUrl: URL): Promise<Response | null> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), UPSTREAM_CONNECT_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(currentUrl.toString(), {
        method: "GET",
        redirect: "manual",
        headers: {
          "User-Agent": "SaveVideoHub/1.0",
          Accept: "*/*",
        },
        signal: controller.signal,
        cache: "no-store",
      });
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => {});
      if (!location) return null;

      let nextUrl: URL;
      try {
        nextUrl = new URL(location, currentUrl);
      } catch {
        return null;
      }

      if (
        (nextUrl.protocol !== "https:" && nextUrl.protocol !== "http:") ||
        !isAllowedSteamCdnHostname(nextUrl.hostname)
      ) {
        return null;
      }

      currentUrl = nextUrl;
      continue;
    }

    return response;
  }

  return null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawUrl = searchParams.get("url")?.trim();
  const rawFilename = searchParams.get("filename");

  if (!rawUrl) {
    return NextResponse.json(
      { error: "Missing required 'url' query parameter." },
      { status: 400 }
    );
  }

  const targetUrl = parseAllowedTargetUrl(rawUrl);
  if (!targetUrl) {
    return NextResponse.json(
      { error: "The requested media host is not allowed." },
      { status: 403 }
    );
  }

  try {
    const upstream = await fetchWithSafeRedirects(targetUrl);
    if (!upstream) {
      return NextResponse.json(
        { error: "Upstream redirect target is not allowed or exceeded limit." },
        { status: 403 }
      );
    }

    if (!upstream.ok || !upstream.body) {
      await upstream.body?.cancel().catch(() => {});
      return NextResponse.json(
        { error: `Failed to fetch upstream media (${upstream.status}).` },
        { status: upstream.status === 404 ? 404 : 502 }
      );
    }

    const fallbackExt = inferExtensionFromUrl(targetUrl);
    const safeFilename = sanitizeFilename(rawFilename, fallbackExt);

    const upstreamContentType = upstream.headers.get("content-type")?.trim();
    const contentType =
      upstreamContentType &&
      !upstreamContentType.toLowerCase().startsWith("text/html")
        ? upstreamContentType
        : inferContentTypeFromExt(fallbackExt);

    const responseHeaders = new Headers();
    responseHeaders.set(
      "Content-Disposition",
      `attachment; filename="${safeFilename}"; filename*=UTF-8''${encodeURIComponent(safeFilename)}`
    );
    responseHeaders.set("Content-Type", contentType);
    responseHeaders.set("Cache-Control", "private, no-store");
    responseHeaders.set("X-Content-Type-Options", "nosniff");

    const contentLength = upstream.headers.get("content-length");
    if (contentLength) {
      responseHeaders.set("Content-Length", contentLength);
    }

    return new Response(upstream.body, {
      status: 200,
      headers: responseHeaders,
    });
  } catch (error) {
    const isAbort =
      error instanceof Error &&
      (error.name === "AbortError" || error.name === "TimeoutError");

    return NextResponse.json(
      { error: isAbort ? "Upstream request timed out." : "Download proxy failed." },
      { status: isAbort ? 504 : 502 }
    );
  }
}
