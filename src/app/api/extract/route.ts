import { NextResponse } from "next/server";
import { detectPlatform, type PlatformId } from "@/lib/platforms";
import type {
  MediaFormatOption,
  MediaResult,
  SteamScreenshotItem,
  SteamTrailerItem,
} from "@/lib/media";
import type { Locale } from "@/lib/i18n";

interface SteamMovieEntry {
  id: number;
  name?: string;
  thumbnail?: string;
  webm?: {
    "480"?: string;
    max?: string;
  };
  mp4?: {
    "480"?: string;
    max?: string;
  };
  hls_h264?: string;
  dash_h264?: string;
  dash_av1?: string;
}

interface SteamScreenshotEntry {
  id: number;
  path_thumbnail?: string;
  path_full?: string;
}

interface SteamAppDetailsResponse {
  [appId: string]: {
    success: boolean;
    data?: {
      name?: string;
      header_image?: string;
      developers?: string[];
      publishers?: string[];
      movies?: SteamMovieEntry[];
      screenshots?: SteamScreenshotEntry[];
    };
  };
}

export interface StandardizedSteamMovie {
  id: string;
  title: string;
  thumbnail: string;
  mp4_max: string | null;
  mp4_480: string | null;
  hls_h264: string | null;
  dash_h264: string | null;
  dash_av1: string | null;
}

const RATE_LIMIT_MAX = 15;
const RATE_LIMIT_WINDOW_MS = 60_000;

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();

function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

function checkRateLimit(ip: string): {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
} {
  const now = Date.now();

  if (rateLimitStore.size > 500) {
    for (const [key, entry] of rateLimitStore.entries()) {
      if (entry.resetAt <= now) {
        rateLimitStore.delete(key);
      }
    }
  }

  const existing = rateLimitStore.get(ip);
  if (!existing || existing.resetAt <= now) {
    rateLimitStore.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return {
      allowed: true,
      remaining: RATE_LIMIT_MAX - 1,
      retryAfterSeconds: Math.ceil(RATE_LIMIT_WINDOW_MS / 1000),
    };
  }

  if (existing.count >= RATE_LIMIT_MAX) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, RATE_LIMIT_MAX - existing.count),
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}

const API_COPY = {
  tr: {
    rateLimitExceeded:
      "Çok fazla istek gönderdiniz. Lütfen bir dakika bekleyip tekrar deneyin.",
    invalidBody: "Lütfen geçerli bir video veya Steam fragman bağlantısı gönderin.",
    invalidUrl: "Geçersiz URL formatı. Lütfen http/https ile başlayan bir bağlantı girin.",
    unsupportedPlatform:
      "Bu platform henüz desteklenmiyor. YouTube, TikTok, Instagram, Facebook, X, Dailymotion veya Steam bağlantısı deneyin.",
    timeout: "İstek zaman aşımına uğradı. Lütfen bağlantıyı kontrol edip tekrar deneyin.",
    serverError: "Bağlantı işlenirken beklenmeyen bir sunucu hatası oluştu.",
    steamMissingId:
      "Steam uygulama kimliği (App ID) bulunamadı. Lütfen geçerli bir store.steampowered.com/app/... bağlantısı girin.",
    steamUnavailable:
      "Steam mağaza sunucusuna şu anda ulaşılamıyor. Lütfen biraz sonra tekrar deneyin.",
    steamNotFound:
      "Bu Steam uygulamasına ait bilgi alınamadı. Oyun bölgenizde kısıtlı veya kaldırılmış olabilir.",
    steamNoMovies: "Bu Steam oyunu için indirilebilir bir fragman videosu bulunamadı.",
    steamNoStreams:
      "Bu Steam oyunundaki fragmanlar için doğrudan MP4/WebM veya akış bağlantısı bulunamadı.",
    steamPlatformName: "Steam Fragman",
    steamTrailerFallback: "Fragman",
    steamAppFallback: "Steam Uygulama",
    rapidNotConfigured:
      "Çoklu platform medya servisi henüz yapılandırılmamış. Lütfen .env.local dosyasında RAPIDAPI_KEY, RAPIDAPI_HOST ve RAPIDAPI_ENDPOINT değerlerini tanımlayın. (Steam Fragman bağlantıları anahtar gerektirmeden çalışır.)",
    rapidUpstreamError:
      "Harici medya sağlayıcısından yanıt alınamadı. Bağlantının herkese açık olduğundan emin olun veya daha sonra tekrar deneyin.",
    rapidNoMedia: "Bu bağlantı için indirilebilir bir video veya ses akışı bulunamadı.",
    bestBadge: "En İyi",
    highBadge: "Yüksek",
    directLabel: "Doğrudan",
    streamLabel: "Akış",
    readyLabel: "Hazır",
    maxHdLabel: "Maksimum HD",
    maxLabel: "Maksimum",
    mp4HighQuality: "MP4 · Yüksek",
    mp4SdQuality: "MP4 · SD",
    mediaFallbackSuffix: "Medyası",
  },
  en: {
    rateLimitExceeded:
      "Too many requests from your IP. Please wait a minute and try again.",
    invalidBody: "Please submit a valid video or Steam trailer URL.",
    invalidUrl: "Invalid URL format. Please enter a link starting with http:// or https://.",
    unsupportedPlatform:
      "This platform is not supported yet. Try a YouTube, TikTok, Instagram, Facebook, X, Dailymotion, or Steam link.",
    timeout: "Request timed out. Please verify the link and try again.",
    serverError: "An unexpected server error occurred while processing the link.",
    steamMissingId:
      "Steam App ID could not be found. Please enter a valid store.steampowered.com/app/... link.",
    steamUnavailable:
      "Steam Store servers are currently unreachable. Please try again shortly.",
    steamNotFound:
      "Could not retrieve details for this Steam app. It may be region-locked or removed.",
    steamNoMovies: "No downloadable trailer videos were found for this Steam game.",
    steamNoStreams:
      "No direct MP4/WebM or streaming URLs were found for this Steam game's trailers.",
    steamPlatformName: "Steam Trailer",
    steamTrailerFallback: "Trailer",
    steamAppFallback: "Steam App",
    rapidNotConfigured:
      "Multi-platform media service is not configured yet. Please set RAPIDAPI_KEY, RAPIDAPI_HOST, and RAPIDAPI_ENDPOINT in .env.local. (Steam Trailer links work without an API key.)",
    rapidUpstreamError:
      "Could not retrieve a response from the media provider. Make sure the link is public or try again later.",
    rapidNoMedia: "No downloadable video or audio stream was found for this URL.",
    bestBadge: "Best",
    highBadge: "High",
    directLabel: "Direct",
    streamLabel: "Stream",
    readyLabel: "Ready",
    maxHdLabel: "Max HD",
    maxLabel: "Maximum",
    mp4HighQuality: "MP4 · High",
    mp4SdQuality: "MP4 · SD",
    mediaFallbackSuffix: "Media",
  },
} as const;

function isValidHttpUrl(rawUrl: string): boolean {
  try {
    const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    const parsed = new URL(normalized);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      parsed.hostname.includes(".")
    );
  } catch {
    return false;
  }
}

function extractSteamAppId(url: string): string | null {
  const match = url.match(/store\.steampowered\.com\/app\/(\d+)/i);
  return match?.[1] ?? null;
}

async function handleSteamExtract(url: string, lang: Locale) {
  const t = API_COPY[lang];
  const appId = extractSteamAppId(url);
  if (!appId) {
    return NextResponse.json({ error: t.steamMissingId }, { status: 400 });
  }

  const steamLang = lang === "en" ? "english" : "turkish";
  const steamCc = lang === "en" ? "us" : "tr";
  const apiUrl = `https://store.steampowered.com/api/appdetails?appids=${appId}&cc=${steamCc}&l=${steamLang}`;

  const response = await fetch(apiUrl, {
    headers: {
      Accept: "application/json",
      "User-Agent": "SaveVideoHub/1.0",
    },
    signal: AbortSignal.timeout(12000),
    cache: "no-store",
  });

  if (!response.ok) {
    return NextResponse.json({ error: t.steamUnavailable }, { status: 502 });
  }

  const json = (await response.json()) as SteamAppDetailsResponse;
  const entry = json?.[appId];

  if (!entry?.success || !entry.data) {
    return NextResponse.json({ error: t.steamNotFound }, { status: 404 });
  }

  const movies = Array.isArray(entry.data.movies) ? entry.data.movies : [];
  const rawScreenshots = Array.isArray(entry.data.screenshots)
    ? entry.data.screenshots
    : [];

  const headerImage = entry.data.header_image || undefined;
  const screenshots: SteamScreenshotItem[] = rawScreenshots
    .filter((s) => Boolean(s.path_full || s.path_thumbnail))
    .map((s, idx) => ({
      id: String(s.id ?? idx),
      thumbnail: s.path_thumbnail || s.path_full || "",
      full: s.path_full || s.path_thumbnail || "",
    }));

  const standardizedMovies: StandardizedSteamMovie[] = movies.map((movie, idx) => ({
    id: String(movie.id ?? idx + 1),
    title: movie.name?.trim() || `${t.steamTrailerFallback} ${idx + 1}`,
    thumbnail: movie.thumbnail || entry.data?.header_image || "",
    mp4_max: movie.mp4?.max ?? null,
    mp4_480: movie.mp4?.["480"] ?? null,
    hls_h264: movie.hls_h264 ?? null,
    dash_h264: movie.dash_h264 ?? null,
    dash_av1: movie.dash_av1 ?? null,
  }));

  const trailers: SteamTrailerItem[] = standardizedMovies
    .map((m, idx) => {
      const rawMovie = movies[idx];
      const videoOptions: MediaFormatOption[] = [];

      if (m.mp4_max) {
        videoOptions.push({
          id: `${m.id}-mp4-max`,
          label: t.maxHdLabel,
          quality: t.mp4HighQuality,
          size: t.directLabel,
          format: "mp4",
          url: m.mp4_max,
          badge: t.bestBadge,
        });
      }

      if (m.mp4_480) {
        videoOptions.push({
          id: `${m.id}-mp4-480`,
          label: "480p",
          quality: t.mp4SdQuality,
          size: t.directLabel,
          format: "mp4",
          url: m.mp4_480,
        });
      }

      if (m.hls_h264) {
        videoOptions.push({
          id: `${m.id}-hls-h264`,
          label: "HLS H.264",
          quality: "M3U8 · HD",
          size: t.streamLabel,
          format: "mp4",
          url: m.hls_h264,
          badge: videoOptions.length === 0 ? t.bestBadge : undefined,
        });
      }

      if (m.dash_h264) {
        videoOptions.push({
          id: `${m.id}-dash-h264`,
          label: "DASH H.264",
          quality: "MPD · HD",
          size: t.streamLabel,
          format: "mp4",
          url: m.dash_h264,
        });
      }

      if (m.dash_av1) {
        videoOptions.push({
          id: `${m.id}-dash-av1`,
          label: "DASH AV1",
          quality: "MPD · AV1",
          size: t.streamLabel,
          format: "mp4",
          url: m.dash_av1,
        });
      }

      if (videoOptions.length === 0 && rawMovie?.webm?.max) {
        videoOptions.push({
          id: `${m.id}-webm-max`,
          label: t.maxLabel,
          quality: "WebM · HD",
          size: t.directLabel,
          format: "mp4",
          url: rawMovie.webm.max,
          badge: t.bestBadge,
        });
      }

      if (videoOptions.length === 0 && rawMovie?.webm?.["480"]) {
        videoOptions.push({
          id: `${m.id}-webm-480`,
          label: "480p",
          quality: "WebM · SD",
          size: t.directLabel,
          format: "mp4",
          url: rawMovie.webm["480"],
        });
      }

      return {
        id: m.id,
        title: m.title,
        thumbnail: m.thumbnail,
        duration: "",
        qualityLabel: m.mp4_max ? "HD MP4" : m.hls_h264 ? "HLS HD" : t.streamLabel,
        videoOptions,
        audioOptions: [],
      };
    })
    .filter((tr) => tr.videoOptions.length > 0);

  if (trailers.length === 0 && screenshots.length === 0 && !headerImage) {
    return NextResponse.json(
      { error: movies.length === 0 ? t.steamNoMovies : t.steamNoStreams },
      { status: 404 }
    );
  }

  const author =
    entry.data.developers?.[0] || entry.data.publishers?.[0] || "Steam Store";

  const mediaResult: MediaResult = {
    id: `steam-${appId}`,
    platform: "steam",
    platformName: t.steamPlatformName,
    title: entry.data.name || `${t.steamAppFallback} #${appId}`,
    author,
    thumbnail: headerImage || trailers[0]?.thumbnail || screenshots[0]?.thumbnail || "",
    headerImage,
    screenshots,
    qualityLabel: trailers[0]?.qualityLabel ?? "HD",
    videoOptions: trailers[0]?.videoOptions ?? [],
    audioOptions: [],
    trailers,
  };

  return NextResponse.json({
    success: true,
    platform: "steam",
    appId,
    lang: steamLang,
    header_image: headerImage ?? null,
    screenshots,
    movies: standardizedMovies,
    result: mediaResult,
  });
}

interface RapidApiRawMedia {
  url?: string;
  quality?: string;
  extension?: string;
  ext?: string;
  type?: string;
  formattedSize?: string;
  size?: string | number;
}

interface RapidApiGenericPayload {
  title?: string;
  author?: string;
  channel?: string;
  thumbnail?: string;
  thumb?: string;
  duration?: string | number;
  medias?: RapidApiRawMedia[];
  links?: RapidApiRawMedia[];
  formats?: RapidApiRawMedia[];
  url?: string;
  mp4?: string;
  mp3?: string;
  error?: string;
  message?: string;
}

function formatDuration(raw?: string | number): string | undefined {
  if (raw === undefined || raw === null || raw === "") return undefined;
  if (typeof raw === "string" && raw.includes(":")) return raw;
  const totalSeconds = Number(raw);
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return undefined;
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function normalizeRapidApiResponse(
  payload: RapidApiGenericPayload,
  platformId: PlatformId,
  platformName: string,
  lang: Locale
): MediaResult {
  const t = API_COPY[lang];
  const rawList = payload.medias ?? payload.links ?? payload.formats ?? [];

  const videoOptions: MediaFormatOption[] = [];
  const audioOptions: MediaFormatOption[] = [];

  rawList.forEach((item, idx) => {
    if (!item?.url) return;
    const ext = (item.extension || item.ext || "").toLowerCase();
    const type = (item.type || "").toLowerCase();
    const quality = item.quality?.trim() || "HD";
    const size =
      item.formattedSize ||
      (typeof item.size === "string" ? item.size : undefined) ||
      t.readyLabel;

    const isAudio =
      type === "audio" ||
      ext === "mp3" ||
      ext === "m4a" ||
      ext === "aac" ||
      /kbps|audio/i.test(quality);

    if (isAudio) {
      audioOptions.push({
        id: `rapid-audio-${idx}`,
        label: quality,
        quality: ext ? ext.toUpperCase() : "MP3",
        size,
        format: "mp3",
        url: item.url,
        badge: audioOptions.length === 0 ? t.highBadge : undefined,
      });
    } else {
      videoOptions.push({
        id: `rapid-video-${idx}`,
        label: quality,
        quality: ext ? ext.toUpperCase() : "MP4",
        size,
        format: "mp4",
        url: item.url,
        badge: videoOptions.length === 0 ? t.bestBadge : undefined,
      });
    }
  });

  if (videoOptions.length === 0 && payload.mp4) {
    videoOptions.push({
      id: "rapid-mp4-direct",
      label: "HD Video",
      quality: "MP4",
      size: t.directLabel,
      format: "mp4",
      url: payload.mp4,
      badge: t.bestBadge,
    });
  } else if (videoOptions.length === 0 && payload.url) {
    videoOptions.push({
      id: "rapid-url-direct",
      label: "Video",
      quality: "MP4",
      size: t.directLabel,
      format: "mp4",
      url: payload.url,
      badge: t.bestBadge,
    });
  }

  if (audioOptions.length === 0 && payload.mp3) {
    audioOptions.push({
      id: "rapid-mp3-direct",
      label: "320 kbps",
      quality: "MP3",
      size: t.directLabel,
      format: "mp3",
      url: payload.mp3,
      badge: t.highBadge,
    });
  }

  return {
    id: `${platformId}-${Date.now()}`,
    platform: platformId,
    platformName,
    title: payload.title?.trim() || `${platformName} ${t.mediaFallbackSuffix}`,
    author: payload.author || payload.channel,
    thumbnail: payload.thumbnail || payload.thumb || "",
    duration: formatDuration(payload.duration),
    qualityLabel: videoOptions[0]?.label,
    videoOptions,
    audioOptions,
  };
}

async function extractViaRapidApi(
  url: string,
  platformId: PlatformId,
  platformName: string,
  lang: Locale
) {
  const t = API_COPY[lang];
  const apiKey = process.env.RAPIDAPI_KEY?.trim();
  const apiHost = process.env.RAPIDAPI_HOST?.trim();
  const apiEndpoint = process.env.RAPIDAPI_ENDPOINT?.trim();

  if (!apiKey || !apiHost || !apiEndpoint) {
    return NextResponse.json({ error: t.rapidNotConfigured }, { status: 503 });
  }

  const endpointUrl = new URL(apiEndpoint);
  const usePost = process.env.RAPIDAPI_METHOD?.toUpperCase() === "POST";

  let response: Response;
  if (usePost) {
    response = await fetch(endpointUrl.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-rapidapi-key": apiKey,
        "x-rapidapi-host": apiHost,
      },
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
  } else {
    endpointUrl.searchParams.set("url", url);
    response = await fetch(endpointUrl.toString(), {
      method: "GET",
      headers: {
        "x-rapidapi-key": apiKey,
        "x-rapidapi-host": apiHost,
      },
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
  }

  if (!response.ok) {
    return NextResponse.json(
      { error: t.rapidUpstreamError },
      { status: response.status >= 500 ? 502 : response.status }
    );
  }

  const payload = (await response.json()) as RapidApiGenericPayload;

  if (payload.error) {
    return NextResponse.json(
      { error: payload.message || payload.error },
      { status: 422 }
    );
  }

  const mediaResult = normalizeRapidApiResponse(
    payload,
    platformId,
    platformName,
    lang
  );

  if (
    mediaResult.videoOptions.length === 0 &&
    mediaResult.audioOptions.length === 0
  ) {
    return NextResponse.json({ error: t.rapidNoMedia }, { status: 404 });
  }

  return NextResponse.json({
    success: true,
    platform: platformId,
    result: mediaResult,
  });
}

export async function POST(request: Request) {
  let lang: Locale = request.headers
    .get("accept-language")
    ?.toLowerCase()
    .startsWith("en")
    ? "en"
    : "tr";

  try {
    const body = (await request.json().catch(() => null)) as {
      url?: unknown;
      lang?: unknown;
    } | null;

    if (body?.lang === "en" || body?.lang === "tr") {
      lang = body.lang;
    }

    const t = API_COPY[lang];
    const clientIp = getClientIp(request);
    const rate = checkRateLimit(clientIp);

    if (!rate.allowed) {
      return NextResponse.json(
        { error: t.rateLimitExceeded },
        {
          status: 429,
          headers: {
            "Retry-After": String(rate.retryAfterSeconds),
            "X-RateLimit-Limit": String(RATE_LIMIT_MAX),
            "X-RateLimit-Remaining": "0",
          },
        }
      );
    }

    if (!body || typeof body.url !== "string" || !body.url.trim()) {
      return NextResponse.json({ error: t.invalidBody }, { status: 400 });
    }

    const rawUrl = body.url.trim();
    if (!isValidHttpUrl(rawUrl)) {
      return NextResponse.json({ error: t.invalidUrl }, { status: 400 });
    }

    const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;

    if (/store\.steampowered\.com\/app\//i.test(normalizedUrl)) {
      return await handleSteamExtract(normalizedUrl, lang);
    }

    const platform = detectPlatform(normalizedUrl);
    if (!platform) {
      return NextResponse.json({ error: t.unsupportedPlatform }, { status: 400 });
    }

    return await extractViaRapidApi(normalizedUrl, platform.id, platform.name, lang);
  } catch (error) {
    const t = API_COPY[lang];
    const isTimeout =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");

    return NextResponse.json(
      { error: isTimeout ? t.timeout : t.serverError },
      { status: isTimeout ? 504 : 500 }
    );
  }
}
