import type { MediaFormatOption, MediaResult } from "@/lib/media";

const TIKTOK_DIRECT_TIMEOUT_MS = 3_000;
const MAX_SHORTLINK_HOPS = 3;
const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const ALLOWED_TIKTOK_CDN_SUFFIXES = [
  "tiktokcdn.com",
  "tiktokcdn-us.com",
  "tiktokcdn-eu.com",
  "tiktokv.com",
  "musical.ly",
  "byteoversea.com",
  "ibytedtos.com",
];

function isAllowedTikTokHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === "tiktok.com" || lower.endsWith(".tiktok.com");
}

function isAllowedTikTokCdnHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return ALLOWED_TIKTOK_CDN_SUFFIXES.some(
    (suffix) => lower === suffix || lower.endsWith(`.${suffix}`)
  );
}

function formatDurationSeconds(raw?: number | string): string | undefined {
  const secs = Number(raw);
  if (!Number.isFinite(secs) || secs <= 0) return undefined;
  const mins = Math.floor(secs / 60);
  const rem = Math.floor(secs % 60);
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

async function resolveTikTokShortUrl(
  rawUrl: string,
  signal: AbortSignal
): Promise<{ url: string; reason?: string }> {
  let currentUrl = rawUrl;
  for (let hop = 0; hop < MAX_SHORTLINK_HOPS; hop++) {
    let parsed: URL;
    try {
      parsed = new URL(currentUrl);
    } catch {
      return { url: currentUrl, reason: "invalid_url" };
    }

    const host = parsed.hostname.toLowerCase();
    const isShortHost =
      host === "vm.tiktok.com" ||
      host === "vt.tiktok.com" ||
      /^\/t\/[a-z0-9]+/i.test(parsed.pathname);

    if (!isShortHost) {
      return { url: currentUrl };
    }

    const resp = await fetch(currentUrl, {
      method: "GET",
      redirect: "manual",
      headers: {
        "User-Agent": BROWSER_USER_AGENT,
        Accept: "text/html,application/xhtml+xml",
      },
      signal,
      cache: "no-store",
    });
    const location = resp.headers.get("location");
    await resp.body?.cancel().catch(() => {});

    if (resp.status >= 300 && resp.status < 400 && location) {
      let nextUrl: URL;
      try {
        nextUrl = new URL(location, currentUrl);
      } catch {
        return { url: currentUrl, reason: "shortlink_bad_redirect" };
      }
      if (!isAllowedTikTokHost(nextUrl.hostname)) {
        return { url: currentUrl, reason: "shortlink_disallowed_host" };
      }
      currentUrl = nextUrl.toString();
      continue;
    }

    return { url: currentUrl };
  }

  return { url: currentUrl };
}

interface TikTokBitrateEntry {
  PlayAddr?: {
    UrlList?: string[];
  };
}

interface TikTokItemStruct {
  id?: string;
  desc?: string;
  imagePost?: unknown;
  author?: {
    uniqueId?: string;
    nickname?: string;
  };
  video?: {
    duration?: number;
    cover?: string;
    originCover?: string;
    playAddr?: string;
    bitrateInfo?: TikTokBitrateEntry[];
  };
  music?: {
    playUrl?: string;
  };
}

function extractTikTokItemFromHtml(
  html: string
): { item: TikTokItemStruct | null; reason?: string } {
  // 1. __UNIVERSAL_DATA_FOR_REHYDRATION__
  const universalMatch = html.match(
    /<script[^>]+id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/i
  );
  if (universalMatch?.[1]) {
    try {
      const parsed = JSON.parse(universalMatch[1]) as {
        __DEFAULT_SCOPE__?: {
          "webapp.video-detail"?: {
            itemInfo?: {
              itemStruct?: TikTokItemStruct;
            };
          };
        };
      };
      const item =
        parsed?.__DEFAULT_SCOPE__?.["webapp.video-detail"]?.itemInfo?.itemStruct ??
        null;
      if (item) {
        return { item };
      }
    } catch {
      return { item: null, reason: "json_parse_error" };
    }
  }

  // 2. Fallback: SIGI_STATE
  const sigiMatch = html.match(
    /<script[^>]+id="SIGI_STATE"[^>]*>([\s\S]*?)<\/script>/i
  );
  if (sigiMatch?.[1]) {
    try {
      const parsed = JSON.parse(sigiMatch[1]) as {
        ItemModule?: Record<string, TikTokItemStruct>;
      };
      const firstItem = parsed?.ItemModule
        ? Object.values(parsed.ItemModule)[0] ?? null
        : null;
      if (firstItem) {
        return { item: firstItem };
      }
    } catch {
      return { item: null, reason: "json_parse_error" };
    }
  }

  if (/slardar|waf|captcha|verify_fp/i.test(html)) {
    return { item: null, reason: "captcha_or_waf" };
  }

  return { item: null, reason: "captcha_or_no_json" };
}

function pickPlayAddrUrl(item: TikTokItemStruct): string | null {
  const candidates: string[] = [];
  if (typeof item.video?.playAddr === "string" && item.video.playAddr.trim()) {
    candidates.push(item.video.playAddr.trim());
  }
  if (Array.isArray(item.video?.bitrateInfo)) {
    for (const entry of item.video.bitrateInfo) {
      if (Array.isArray(entry?.PlayAddr?.UrlList)) {
        for (const u of entry.PlayAddr.UrlList) {
          if (typeof u === "string" && u.trim()) {
            candidates.push(u.trim());
          }
        }
      }
    }
  }

  for (const candidate of candidates) {
    try {
      const parsed = new URL(candidate);
      if (
        (parsed.protocol === "https:" || parsed.protocol === "http:") &&
        isAllowedTikTokCdnHost(parsed.hostname) &&
        !/\.(m3u8|mpd)(?:\?|$)/i.test(parsed.pathname)
      ) {
        return candidate;
      }
    } catch {
      // Skip malformed candidate URL
    }
  }

  return null;
}

async function verifyCookielessMp4Url(
  videoUrl: string,
  signal: AbortSignal
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const resp = await fetch(videoUrl, {
    method: "GET",
    headers: {
      "User-Agent": BROWSER_USER_AGENT,
      Referer: "https://www.tiktok.com/",
      Range: "bytes=0-63",
    },
    signal,
    cache: "no-store",
  });

  if (resp.status !== 200 && resp.status !== 206) {
    await resp.body?.cancel().catch(() => {});
    return {
      ok: false,
      reason: resp.status === 403 ? "cdn_403_no_cookie" : `cdn_http_${resp.status}`,
    };
  }

  const ct = (resp.headers.get("content-type") || "").toLowerCase();
  if (ct.includes("text/html")) {
    await resp.body?.cancel().catch(() => {});
    return { ok: false, reason: "cdn_returned_html" };
  }

  const buf = Buffer.from(await resp.arrayBuffer());
  if (buf.length < 12 || !buf.includes(Buffer.from("ftyp"))) {
    return { ok: false, reason: "cdn_missing_ftyp" };
  }

  return { ok: true };
}

export interface TikTokDirectLabels {
  noWatermarkLabel: string;
  noWatermarkQuality: string;
  directLabel: string;
  bestBadge: string;
  audioTrackLabel: string;
  originalAudioLabel: string;
  originalBadge: string;
  mediaFallbackSuffix: string;
}

export type TikTokDirectOutcome =
  | { ok: true; result: MediaResult; durationMs: number }
  | { ok: false; reason: string; durationMs: number; isPhoto?: boolean };

/**
 * Tier 1 (Direct / Free) TikTok extractor with a strict 3000 ms budget.
 * Never returns an unverified or cookie-dependent direct URL.
 */
export async function tryTikTokDirectExtract(
  rawUrl: string,
  labels: TikTokDirectLabels
): Promise<TikTokDirectOutcome> {
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIKTOK_DIRECT_TIMEOUT_MS);

  try {
    const resolved = await resolveTikTokShortUrl(rawUrl, controller.signal);
    if (resolved.reason) {
      return {
        ok: false,
        reason: resolved.reason,
        durationMs: Date.now() - startedAt,
      };
    }

    if (/\/photo\//i.test(resolved.url)) {
      return {
        ok: false,
        reason: "photo_slideshow",
        durationMs: Date.now() - startedAt,
        isPhoto: true,
      };
    }

    const pageResp = await fetch(resolved.url, {
      method: "GET",
      headers: {
        "User-Agent": BROWSER_USER_AGENT,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: controller.signal,
      cache: "no-store",
    });

    if (!pageResp.ok) {
      await pageResp.body?.cancel().catch(() => {});
      return {
        ok: false,
        reason: `http_${pageResp.status}`,
        durationMs: Date.now() - startedAt,
      };
    }

    const html = await pageResp.text();
    if (!html) {
      return {
        ok: false,
        reason: "empty_html",
        durationMs: Date.now() - startedAt,
      };
    }

    const { item, reason: parseReason } = extractTikTokItemFromHtml(html);
    if (!item) {
      return {
        ok: false,
        reason: parseReason ?? "captcha_or_no_json",
        durationMs: Date.now() - startedAt,
      };
    }

    if (item.imagePost) {
      return {
        ok: false,
        reason: "photo_slideshow",
        durationMs: Date.now() - startedAt,
        isPhoto: true,
      };
    }

    const playAddr = pickPlayAddrUrl(item);
    if (!playAddr) {
      return {
        ok: false,
        reason: "no_play_addr",
        durationMs: Date.now() - startedAt,
      };
    }

    // Verify that /api/download can stream this MP4 without session cookies
    const cdnCheck = await verifyCookielessMp4Url(playAddr, controller.signal);
    if (!cdnCheck.ok) {
      return {
        ok: false,
        reason: cdnCheck.reason,
        durationMs: Date.now() - startedAt,
      };
    }

    const videoOptions: MediaFormatOption[] = [
      {
        id: "tiktok-direct-video",
        label: labels.noWatermarkLabel,
        quality: labels.noWatermarkQuality,
        size: labels.directLabel,
        format: "mp4",
        url: playAddr,
        badge: labels.bestBadge,
      },
    ];

    const audioOptions: MediaFormatOption[] = [];
    const musicUrl = item.music?.playUrl?.trim();
    if (musicUrl) {
      try {
        const parsedMusic = new URL(musicUrl);
        if (isAllowedTikTokCdnHost(parsedMusic.hostname)) {
          audioOptions.push({
            id: "tiktok-original-audio",
            label: labels.audioTrackLabel,
            quality: labels.originalAudioLabel,
            size: labels.directLabel,
            format: "mp3",
            url: musicUrl,
            badge: labels.originalBadge,
          });
        }
      } catch {
        // Ignore invalid music URL
      }
    }

    const author =
      item.author?.uniqueId
        ? `@${item.author.uniqueId}`
        : item.author?.nickname;

    const result: MediaResult = {
      id: `tiktok-${item.id || Date.now()}`,
      platform: "tiktok",
      platformName: "TikTok",
      sourceUrl: rawUrl,
      mediaType: "video",
      title: item.desc?.trim() || `TikTok ${labels.mediaFallbackSuffix}`,
      author,
      thumbnail: item.video?.originCover || item.video?.cover || "",
      duration: formatDurationSeconds(item.video?.duration),
      qualityLabel: labels.noWatermarkQuality,
      videoOptions,
      audioOptions,
    };

    return {
      ok: true,
      result,
      durationMs: Date.now() - startedAt,
    };
  } catch (err) {
    const isAbort =
      err instanceof Error &&
      (err.name === "AbortError" || err.name === "TimeoutError");
    return {
      ok: false,
      reason: isAbort ? "timeout" : "fetch_error",
      durationMs: Date.now() - startedAt,
    };
  } finally {
    clearTimeout(timer);
  }
}
