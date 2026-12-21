import { NextResponse } from "next/server";
import {
  detectPlatform,
  isBlockedPlatform,
  type PlatformId,
} from "@/lib/platforms";
import {
  YOUTUBE_FORMATS,
  type MediaFormatOption,
  type MediaResult,
  type SteamScreenshotItem,
  type SteamTrailerItem,
  type YouTubeFormat,
} from "@/lib/media";
import type { Locale } from "@/lib/i18n";

const RAPIDAPI_DEFAULT_HOST = "all-in-one-downloader-api.p.rapidapi.com";
const RAPIDAPI_TIMEOUT_MS = 35_000;
const STEAM_TIMEOUT_MS = 12_000;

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

interface RapidApiFetchResponse {
  ok?: boolean;
  type?: string;
  title?: string;
  caption?: string;
  author?: string;
  username?: string;
  thumbnail?: string;
  thumb?: string;
  cover?: string;
  duration?: string | number;
  download_url?: string;
  music_url?: string;
  detail?: string;
  message?: string;
}

interface RapidApiYouTubeInfoResponse {
  ok?: boolean;
  title?: string;
  thumbnail?: string;
  thumb?: string;
  duration?: string | number;
  author?: string;
  channel?: string;
  uploader?: string;
  detail?: string;
  message?: string;
}

interface RapidApiYouTubeDownloadResponse {
  ok?: boolean;
  download_url?: string;
  detail?: string;
  message?: string;
}

const API_COPY = {
  tr: {
    rateLimitExceeded:
      "Çok fazla istek gönderdiniz. Lütfen bir dakika bekleyip tekrar deneyin.",
    invalidBody: "Lütfen geçerli bir video veya Steam fragman bağlantısı gönderin.",
    invalidUrl:
      "Geçersiz URL formatı. Lütfen http/https ile başlayan bir bağlantı girin.",
    blockedPlatform: "Bu platform desteklenmiyor.",
    unsupportedPlatform:
      "Bu platform henüz desteklenmiyor. YouTube, TikTok, Instagram, Facebook, X, Dailymotion veya Steam bağlantısı deneyin.",
    invalidYoutubeFormat:
      "Geçersiz YouTube kalite seçimi. Yalnızca 720p, 1080p, 1440p, 2160p ve MP3 desteklenir.",
    instagramVideoOnly:
      "Sadece Instagram video ve Reels bağlantıları desteklenmektedir.",
    tiktokVideoOnly:
      "TikTok fotoğraf albümleri desteklenmemektedir. Yalnızca filigransız video bağlantıları desteklenir.",
    facebookVideoOnly:
      "Sadece Facebook video ve Reels bağlantıları desteklenmektedir.",
    xVideoOrGifOnly:
      "Sadece X (Twitter) video ve GIF bağlantıları desteklenmektedir.",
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
      "Çoklu platform medya servisi henüz yapılandırılmamış. Lütfen .env.local dosyasında RAPIDAPI_KEY değişkenini tanımlayın. (Steam Fragman bağlantıları anahtar gerektirmeden çalışır.)",
    rapidUpstreamError:
      "Medya servisinden geçerli yanıt alınamadı. Bağlantının herkese açık olduğundan emin olun veya tekrar deneyin.",
    rapidNoMedia: "Bu bağlantı için indirilebilir bir medya akışı bulunamadı.",
    detailPrivate:
      "Bu içerik gizli bir hesaba ait veya erişime kapalı olduğu için indirilemiyor.",
    detailNotFound:
      "Video bulunamadı, silinmiş veya bağlantı geçersiz.",
    detailUnavailable:
      "Bu video şu anda ülkenizde veya medya sunucusunda erişilebilir değil.",
    detailRateLimited:
      "Medya sağlayıcısı geçici hız sınırına ulaştı. Lütfen birkaç saniye sonra tekrar deneyin.",
    detailLoginRequired:
      "Bu içeriği görüntülemek için platform girişi gerekiyor; yalnızca herkese açık videolar desteklenir.",
    detailAgeRestricted:
      "Yaş kısıtlamalı içerikler anonim olarak indirilemiyor.",
    bestBadge: "En İyi",
    originalBadge: "Orijinal",
    directLabel: "Doğrudan",
    streamLabel: "Akış",
    maxHdLabel: "Maksimum HD",
    maxLabel: "Maksimum",
    mp4HighQuality: "MP4 · Yüksek",
    mp4SdQuality: "MP4 · SD",
    noWatermarkLabel: "HD Video (MP4)",
    noWatermarkQuality: "Filigransız",
    originalAudioLabel: "Orijinal Ses",
    audioTrackLabel: "MP3 / Ses",
    mediaFallbackSuffix: "Videosu",
  },
  en: {
    rateLimitExceeded:
      "Too many requests from your IP. Please wait a minute and try again.",
    invalidBody: "Please submit a valid video or Steam trailer URL.",
    invalidUrl:
      "Invalid URL format. Please enter a link starting with http:// or https://.",
    blockedPlatform: "This platform is not supported.",
    unsupportedPlatform:
      "This platform is not supported yet. Try a YouTube, TikTok, Instagram, Facebook, X, Dailymotion, or Steam link.",
    invalidYoutubeFormat:
      "Invalid YouTube format. Only 720p, 1080p, 1440p, 2160p, and MP3 are supported.",
    instagramVideoOnly: "Only Instagram video and Reels links are supported.",
    tiktokVideoOnly:
      "TikTok photo slideshows are not supported. Only video links are supported.",
    facebookVideoOnly: "Only Facebook video and Reels links are supported.",
    xVideoOrGifOnly: "Only X (Twitter) video and GIF links are supported.",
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
      "Multi-platform media service is not configured yet. Please set RAPIDAPI_KEY in .env.local. (Steam Trailer links work without an API key.)",
    rapidUpstreamError:
      "Could not retrieve a valid response from the media provider. Make sure the link is public and try again.",
    rapidNoMedia: "No downloadable media stream was found for this URL.",
    detailPrivate:
      "This content belongs to a private account or is restricted from public access.",
    detailNotFound: "Video not found, deleted, or the URL is invalid.",
    detailUnavailable:
      "This video is currently unavailable in your region or on the source server.",
    detailRateLimited:
      "The upstream provider is temporarily rate limited. Please try again in a few seconds.",
    detailLoginRequired:
      "This content requires platform sign-in; only publicly accessible videos are supported.",
    detailAgeRestricted:
      "Age-restricted content cannot be downloaded anonymously.",
    bestBadge: "Best",
    originalBadge: "Original",
    directLabel: "Direct",
    streamLabel: "Stream",
    maxHdLabel: "Max HD",
    maxLabel: "Maximum",
    mp4HighQuality: "MP4 · High",
    mp4SdQuality: "MP4 · SD",
    noWatermarkLabel: "HD Video (MP4)",
    noWatermarkQuality: "No Watermark",
    originalAudioLabel: "Original Audio",
    audioTrackLabel: "MP3 / Audio",
    mediaFallbackSuffix: "Video",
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

function formatDuration(raw?: string | number): string | undefined {
  if (raw === undefined || raw === null || raw === "") return undefined;
  if (typeof raw === "string" && raw.includes(":")) return raw;
  const totalSeconds = Number(raw);
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return undefined;
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function translateRapidApiError(
  rawDetail: string | undefined,
  lang: Locale
): string {
  const t = API_COPY[lang];
  const detail = rawDetail?.trim() || "";
  if (!detail) return t.rapidUpstreamError;

  const lower = detail.toLowerCase();

  if (lower.includes("private") || lower.includes("protected")) {
    return t.detailPrivate;
  }
  if (
    lower.includes("not found") ||
    lower.includes("404") ||
    lower.includes("deleted") ||
    lower.includes("does not exist") ||
    lower.includes("invalid url")
  ) {
    return t.detailNotFound;
  }
  if (lower.includes("login") || lower.includes("sign in") || lower.includes("auth")) {
    return t.detailLoginRequired;
  }
  if (lower.includes("age") || lower.includes("mature")) {
    return t.detailAgeRestricted;
  }
  if (lower.includes("rate") || lower.includes("too many") || lower.includes("429")) {
    return t.detailRateLimited;
  }
  if (lower.includes("unavailable") || lower.includes("region") || lower.includes("geo")) {
    return t.detailUnavailable;
  }
  if (lower.includes("album") || lower.includes("image") || lower.includes("photo") || lower.includes("carousel")) {
    return t.rapidNoMedia;
  }

  return detail;
}

function getRapidApiConfig() {
  const apiKey = process.env.RAPIDAPI_KEY?.trim() || "";
  const apiHost = process.env.RAPIDAPI_HOST?.trim() || RAPIDAPI_DEFAULT_HOST;
  return { apiKey, apiHost };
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
    signal: AbortSignal.timeout(STEAM_TIMEOUT_MS),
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
    sourceUrl: url,
    title: entry.data.name || `${t.steamAppFallback} #${appId}`,
    author,
    thumbnail:
      headerImage || trailers[0]?.thumbnail || screenshots[0]?.thumbnail || "",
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

async function handleYouTubeInfo(url: string, lang: Locale) {
  const t = API_COPY[lang];
  const { apiKey, apiHost } = getRapidApiConfig();

  if (!apiKey) {
    return NextResponse.json({ error: t.rapidNotConfigured }, { status: 503 });
  }

  const encodedUrl = encodeURIComponent(url);
  const endpoint = `https://${apiHost}/youtube/info?url=${encodedUrl}`;

  const response = await fetch(endpoint, {
    method: "GET",
    headers: {
      "x-rapidapi-key": apiKey,
      "x-rapidapi-host": apiHost,
    },
    signal: AbortSignal.timeout(RAPIDAPI_TIMEOUT_MS),
    cache: "no-store",
  });

  const data = (await response.json().catch(() => null)) as RapidApiYouTubeInfoResponse | null;

  if (!data || data.ok === false) {
    return NextResponse.json(
      { error: translateRapidApiError(data?.detail || data?.message, lang) },
      { status: 422 }
    );
  }

  const result: MediaResult = {
    id: `youtube-${Date.now()}`,
    platform: "youtube",
    platformName: "YouTube",
    sourceUrl: url,
    mediaType: "youtube_info",
    title: data.title?.trim() || `YouTube ${t.mediaFallbackSuffix}`,
    author: data.author || data.channel || data.uploader,
    thumbnail: data.thumbnail || data.thumb || "",
    duration: formatDuration(data.duration),
    qualityLabel: "4K / HD",
    videoOptions: [],
    audioOptions: [],
  };

  return NextResponse.json({
    success: true,
    platform: "youtube",
    result,
  });
}

async function handleYouTubeDownload(
  url: string,
  format: YouTubeFormat,
  lang: Locale
) {
  const t = API_COPY[lang];
  const { apiKey, apiHost } = getRapidApiConfig();

  if (!apiKey) {
    return NextResponse.json({ error: t.rapidNotConfigured }, { status: 503 });
  }

  const endpoint = `https://${apiHost}/youtube/download`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-rapidapi-key": apiKey,
      "x-rapidapi-host": apiHost,
    },
    body: JSON.stringify({ url, format }),
    signal: AbortSignal.timeout(RAPIDAPI_TIMEOUT_MS),
    cache: "no-store",
  });

  const data = (await response.json().catch(() => null)) as RapidApiYouTubeDownloadResponse | null;

  if (!data || data.ok === false || !data.download_url?.trim()) {
    return NextResponse.json(
      { error: translateRapidApiError(data?.detail || data?.message, lang) },
      { status: 422 }
    );
  }

  return NextResponse.json({
    success: true,
    platform: "youtube",
    format,
    download_url: data.download_url.trim(),
  });
}

async function handleSocialFetch(
  url: string,
  platformId: PlatformId,
  platformName: string,
  lang: Locale
) {
  const t = API_COPY[lang];

  // Pre-URL checks to reject unsupported media types before spending API credits
  if (platformId === "instagram" && /\/stories\//i.test(url)) {
    return NextResponse.json({ error: t.instagramVideoOnly }, { status: 422 });
  }
  if (platformId === "tiktok" && /\/photo\//i.test(url)) {
    return NextResponse.json({ error: t.tiktokVideoOnly }, { status: 422 });
  }

  const { apiKey, apiHost } = getRapidApiConfig();
  if (!apiKey) {
    return NextResponse.json({ error: t.rapidNotConfigured }, { status: 503 });
  }

  const encodedUrl = encodeURIComponent(url);
  const endpoint = `https://${apiHost}/fetch?url=${encodedUrl}`;

  const response = await fetch(endpoint, {
    method: "GET",
    headers: {
      "x-rapidapi-key": apiKey,
      "x-rapidapi-host": apiHost,
    },
    signal: AbortSignal.timeout(RAPIDAPI_TIMEOUT_MS),
    cache: "no-store",
  });

  const data = (await response.json().catch(() => null)) as RapidApiFetchResponse | null;

  if (!data || data.ok === false) {
    return NextResponse.json(
      { error: translateRapidApiError(data?.detail || data?.message, lang) },
      { status: 422 }
    );
  }

  const mediaType =
    typeof data.type === "string" ? data.type.trim().toLowerCase() : "";

  // Strict per-platform media type filters
  if (platformId === "instagram" && mediaType !== "video") {
    return NextResponse.json({ error: t.instagramVideoOnly }, { status: 422 });
  }
  if (platformId === "tiktok" && mediaType !== "video") {
    return NextResponse.json({ error: t.tiktokVideoOnly }, { status: 422 });
  }
  if (platformId === "facebook" && mediaType !== "video") {
    return NextResponse.json({ error: t.facebookVideoOnly }, { status: 422 });
  }
  if (platformId === "x" && mediaType !== "video" && mediaType !== "gif") {
    return NextResponse.json({ error: t.xVideoOrGifOnly }, { status: 422 });
  }
  if (
    platformId === "dailymotion" &&
    mediaType &&
    mediaType !== "video"
  ) {
    return NextResponse.json({ error: t.rapidNoMedia }, { status: 422 });
  }

  const downloadUrl = data.download_url?.trim();
  if (!downloadUrl) {
    return NextResponse.json({ error: t.rapidNoMedia }, { status: 404 });
  }

  const isGif = platformId === "x" && mediaType === "gif";
  const videoOptions: MediaFormatOption[] = [
    {
      id: `${platformId}-direct-video`,
      label: isGif ? "GIF (MP4)" : t.noWatermarkLabel,
      quality: isGif
        ? "MP4 GIF"
        : platformId === "tiktok"
          ? t.noWatermarkQuality
          : "MP4",
      size: t.directLabel,
      format: "mp4",
      url: downloadUrl,
      badge: t.bestBadge,
    },
  ];

  const audioOptions: MediaFormatOption[] = [];
  if (platformId === "tiktok" && data.music_url?.trim()) {
    audioOptions.push({
      id: "tiktok-original-audio",
      label: t.audioTrackLabel,
      quality: t.originalAudioLabel,
      size: t.directLabel,
      format: "mp3",
      url: data.music_url.trim(),
      badge: t.originalBadge,
    });
  }

  const result: MediaResult = {
    id: `${platformId}-${Date.now()}`,
    platform: platformId,
    platformName,
    sourceUrl: url,
    mediaType: isGif ? "gif" : "video",
    title:
      data.title?.trim() ||
      data.caption?.trim() ||
      `${platformName} ${t.mediaFallbackSuffix}`,
    author: data.author || data.username,
    thumbnail: data.thumbnail || data.thumb || data.cover || "",
    duration: formatDuration(data.duration),
    qualityLabel: isGif
      ? "GIF MP4"
      : platformId === "tiktok"
        ? t.noWatermarkQuality
        : "HD MP4",
    videoOptions,
    audioOptions,
  };

  return NextResponse.json({
    success: true,
    platform: platformId,
    result,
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
      format?: unknown;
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

    const normalizedUrl = /^https?:\/\//i.test(rawUrl)
      ? rawUrl
      : `https://${rawUrl}`;

    // Explicitly blocked platforms (RuTube, Likee, Pinterest)
    if (isBlockedPlatform(normalizedUrl)) {
      return NextResponse.json({ error: t.blockedPlatform }, { status: 400 });
    }

    // Native free Steam API (unchanged, never sent to RapidAPI)
    if (/store\.steampowered\.com\/app\//i.test(normalizedUrl)) {
      return await handleSteamExtract(normalizedUrl, lang);
    }

    const platform = detectPlatform(normalizedUrl);
    if (!platform) {
      return NextResponse.json({ error: t.unsupportedPlatform }, { status: 400 });
    }

    // YouTube 2-step flow: info first, then on-demand download only for allowed formats
    if (platform.id === "youtube") {
      if (body.format !== undefined) {
        if (
          typeof body.format !== "string" ||
          !YOUTUBE_FORMATS.includes(body.format as YouTubeFormat)
        ) {
          return NextResponse.json(
            { error: t.invalidYoutubeFormat },
            { status: 400 }
          );
        }
        return await handleYouTubeDownload(
          normalizedUrl,
          body.format as YouTubeFormat,
          lang
        );
      }
      return await handleYouTubeInfo(normalizedUrl, lang);
    }

    return await handleSocialFetch(
      normalizedUrl,
      platform.id,
      platform.name,
      lang
    );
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
