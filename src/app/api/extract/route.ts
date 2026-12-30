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
const STEAM_HEAD_PROBE_TIMEOUT_MS = 2_500;
const DAILYMOTION_TIMEOUT_MS = 15_000;
const REDDIT_TIMEOUT_MS = 15_000;
const REDDIT_AUDIO_HEAD_TIMEOUT_MS = 4_500;
const REDDIT_USER_AGENT = "web:savevideohub:v1.0 (by /u/savevideohub)";
const REDDIT_ALT_USER_AGENT = "web:savevideohub:v1.0";

interface RedditOAuthTokenCache {
  accessToken: string;
  expiresAt: number;
}

let redditOAuthTokenCache: RedditOAuthTokenCache | null = null;

function getRedditOAuthConfig() {
  const clientId = process.env.REDDIT_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.REDDIT_CLIENT_SECRET?.trim() || "";
  const userAgent = process.env.REDDIT_USER_AGENT?.trim() || REDDIT_USER_AGENT;
  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    userAgent,
  };
}

async function getRedditOAuthAccessToken(
  clientId: string,
  clientSecret: string,
  userAgent: string
): Promise<string | null> {
  const now = Date.now();
  if (redditOAuthTokenCache && redditOAuthTokenCache.expiresAt > now) {
    return redditOAuthTokenCache.accessToken;
  }

  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");

  try {
    const tokenResp = await fetch("https://www.reddit.com/api/v1/access_token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": userAgent,
        Accept: "application/json",
      },
      body: "grant_type=client_credentials",
      signal: AbortSignal.timeout(REDDIT_TIMEOUT_MS),
      cache: "no-store",
    });

    console.log("[Reddit Debug][OAuth2 Token]", {
      status: tokenResp.status,
      contentType: tokenResp.headers.get("content-type") ?? null,
    });

    if (!tokenResp.ok) {
      await tokenResp.body?.cancel().catch(() => {});
      return null;
    }

    const tokenData = (await tokenResp.json().catch(() => null)) as {
      access_token?: string;
      expires_in?: number;
    } | null;

    const accessToken = tokenData?.access_token?.trim();
    if (!accessToken) {
      return null;
    }

    const expiresInSec =
      typeof tokenData?.expires_in === "number" && tokenData.expires_in > 120
        ? tokenData.expires_in
        : 3600;

    redditOAuthTokenCache = {
      accessToken,
      expiresAt: now + (expiresInSec - 60) * 1000,
    };

    return accessToken;
  } catch (err) {
    console.error("[Reddit Debug][OAuth2 Token] Error", {
      name: err instanceof Error ? err.name : "UnknownError",
    });
    return null;
  }
}
const STREAMABLE_TIMEOUT_MS = 15_000;
const VIMEO_TIMEOUT_MS = 15_000;
const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const RATE_LIMIT_WINDOW_MS = 60_000;
const NATIVE_RATE_LIMIT_MAX = 10;
const RAPIDAPI_RPM_MAX = 2;
const YOUTUBE_DAILY_INFO_MAX = 5;
const YOUTUBE_DAILY_DOWNLOAD_MAX = 2;
const SOCIAL_DAILY_MAX = 3;

interface MinuteLimitEntry {
  count: number;
  resetAt: number;
}

interface DailyQuotaEntry {
  dayKey: string;
  resetAt: number;
  youtubeInfoCount: number;
  youtubeDownloadCount: number;
  socialCount: number;
}

type RapidQuotaOperation = "youtube_info" | "youtube_download" | "social";

interface RateLimitDecision {
  allowed: boolean;
  limitMax: number;
  remaining: number;
  retryAfterSeconds: number;
  scope?: "native_minute" | "rapid_minute" | "daily";
}

const nativeMinuteStore = new Map<string, MinuteLimitEntry>();
const rapidMinuteStore = new Map<string, MinuteLimitEntry>();
const rapidDailyStore = new Map<string, DailyQuotaEntry>();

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

function getUtcDayWindow(now = Date.now()): {
  dayKey: string;
  resetAt: number;
} {
  const date = new Date(now);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const dayKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const resetAt = Date.UTC(year, month, day + 1, 0, 0, 0, 0);
  return { dayKey, resetAt };
}

function pruneMinuteStore(store: Map<string, MinuteLimitEntry>, now: number) {
  if (store.size <= 500) return;
  for (const [key, entry] of store.entries()) {
    if (entry.resetAt <= now) {
      store.delete(key);
    }
  }
}

function checkMinuteWindow(
  store: Map<string, MinuteLimitEntry>,
  ip: string,
  maxLimit: number,
  now: number,
  consume: boolean
): {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
} {
  pruneMinuteStore(store, now);

  const existing = store.get(ip);
  if (!existing || existing.resetAt <= now) {
    if (consume) {
      store.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    }
    return {
      allowed: true,
      remaining: consume ? maxLimit - 1 : maxLimit,
      retryAfterSeconds: Math.ceil(RATE_LIMIT_WINDOW_MS / 1000),
    };
  }

  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((existing.resetAt - now) / 1000)
  );

  if (existing.count >= maxLimit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  if (consume) {
    existing.count += 1;
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxLimit - existing.count),
    retryAfterSeconds,
  };
}

function checkNativeRateLimit(ip: string): RateLimitDecision {
  const now = Date.now();
  const result = checkMinuteWindow(
    nativeMinuteStore,
    ip,
    NATIVE_RATE_LIMIT_MAX,
    now,
    true
  );

  return {
    allowed: result.allowed,
    limitMax: NATIVE_RATE_LIMIT_MAX,
    remaining: result.remaining,
    retryAfterSeconds: result.retryAfterSeconds,
    scope: result.allowed ? undefined : "native_minute",
  };
}

function getOrResetDailyEntry(ip: string, now: number): DailyQuotaEntry {
  const { dayKey, resetAt } = getUtcDayWindow(now);

  if (rapidDailyStore.size > 500) {
    for (const [key, entry] of rapidDailyStore.entries()) {
      if (entry.dayKey !== dayKey) {
        rapidDailyStore.delete(key);
      }
    }
  }

  const existing = rapidDailyStore.get(ip);
  if (!existing || existing.dayKey !== dayKey) {
    const fresh: DailyQuotaEntry = {
      dayKey,
      resetAt,
      youtubeInfoCount: 0,
      youtubeDownloadCount: 0,
      socialCount: 0,
    };
    rapidDailyStore.set(ip, fresh);
    return fresh;
  }

  return existing;
}

function checkAndConsumeRapidApiQuota(
  ip: string,
  operation: RapidQuotaOperation
): RateLimitDecision {
  const now = Date.now();
  const daily = getOrResetDailyEntry(ip, now);
  const dailyRetryAfter = Math.max(1, Math.ceil((daily.resetAt - now) / 1000));

  // 1. Daily limits & YouTube download-info lock rule
  if (operation === "youtube_info") {
    if (daily.youtubeDownloadCount >= YOUTUBE_DAILY_DOWNLOAD_MAX) {
      return {
        allowed: false,
        limitMax: YOUTUBE_DAILY_DOWNLOAD_MAX,
        remaining: 0,
        retryAfterSeconds: dailyRetryAfter,
        scope: "daily",
      };
    }
    if (daily.youtubeInfoCount >= YOUTUBE_DAILY_INFO_MAX) {
      return {
        allowed: false,
        limitMax: YOUTUBE_DAILY_INFO_MAX,
        remaining: 0,
        retryAfterSeconds: dailyRetryAfter,
        scope: "daily",
      };
    }
  } else if (operation === "youtube_download") {
    if (daily.youtubeDownloadCount >= YOUTUBE_DAILY_DOWNLOAD_MAX) {
      return {
        allowed: false,
        limitMax: YOUTUBE_DAILY_DOWNLOAD_MAX,
        remaining: 0,
        retryAfterSeconds: dailyRetryAfter,
        scope: "daily",
      };
    }
  } else if (operation === "social") {
    if (daily.socialCount >= SOCIAL_DAILY_MAX) {
      return {
        allowed: false,
        limitMax: SOCIAL_DAILY_MAX,
        remaining: 0,
        retryAfterSeconds: dailyRetryAfter,
        scope: "daily",
      };
    }
  }

  // 2. RapidAPI global per-minute spam guard (max 2 requests/minute per IP)
  const minuteCheck = checkMinuteWindow(
    rapidMinuteStore,
    ip,
    RAPIDAPI_RPM_MAX,
    now,
    false
  );
  if (!minuteCheck.allowed) {
    return {
      allowed: false,
      limitMax: RAPIDAPI_RPM_MAX,
      remaining: 0,
      retryAfterSeconds: minuteCheck.retryAfterSeconds,
      scope: "rapid_minute",
    };
  }

  // Both daily and per-minute checks passed -> consume 1 unit in each
  checkMinuteWindow(rapidMinuteStore, ip, RAPIDAPI_RPM_MAX, now, true);

  if (operation === "youtube_info") {
    daily.youtubeInfoCount += 1;
    return {
      allowed: true,
      limitMax: YOUTUBE_DAILY_INFO_MAX,
      remaining: Math.max(0, YOUTUBE_DAILY_INFO_MAX - daily.youtubeInfoCount),
      retryAfterSeconds: dailyRetryAfter,
    };
  }

  if (operation === "youtube_download") {
    daily.youtubeDownloadCount += 1;
    return {
      allowed: true,
      limitMax: YOUTUBE_DAILY_DOWNLOAD_MAX,
      remaining: Math.max(
        0,
        YOUTUBE_DAILY_DOWNLOAD_MAX - daily.youtubeDownloadCount
      ),
      retryAfterSeconds: dailyRetryAfter,
    };
  }

  // For social media, only consume daily quota after a successful 200 extraction
  return {
    allowed: true,
    limitMax: SOCIAL_DAILY_MAX,
    remaining: Math.max(0, SOCIAL_DAILY_MAX - daily.socialCount),
    retryAfterSeconds: dailyRetryAfter,
  };
}

function consumeSocialDailyQuota(ip: string) {
  const daily = getOrResetDailyEntry(ip, Date.now());
  daily.socialCount += 1;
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

interface StreamableFileEntry {
  url?: string;
  width?: number;
  height?: number;
  bitrate?: number;
  size?: number;
  duration?: number;
  status?: number;
}

interface StreamableVideoResponse {
  status?: number;
  title?: string;
  thumbnail_url?: string;
  message?: string;
  files?: Record<string, StreamableFileEntry>;
}

interface VimeoProgressiveStream {
  url?: string;
  quality?: string;
  width?: number;
  height?: number;
  fps?: number;
}

interface VimeoHlsCdnEntry {
  url?: string;
  avc_url?: string;
  fallback_url?: string;
}

interface VimeoConfigResponse {
  view?: number;
  request?: {
    password_required?: boolean;
    files?: {
      progressive?: VimeoProgressiveStream[];
      hls?: {
        default_cdn?: string;
        cdns?: Record<string, VimeoHlsCdnEntry>;
      };
    };
  };
  video?: {
    id?: number | string;
    title?: string;
    duration?: number;
    privacy?: string;
    thumbnail_url?: string;
    thumbs?: Record<string, string>;
    owner?: {
      name?: string;
    };
  };
}

interface DailymotionQualityStream {
  type?: string;
  url?: string;
}

interface DailymotionMetadataResponse {
  id?: string;
  title?: string;
  duration?: number;
  owner?: {
    screenname?: string;
    username?: string;
  };
  thumbnails?: Record<string, string>;
  qualities?: Record<string, DailymotionQualityStream[]>;
  error?: {
    type?: string;
    title?: string;
    message?: string;
  };
}

interface RedditVideoData {
  fallback_url?: string;
  hls_url?: string;
  dash_url?: string;
  duration?: number;
  width?: number;
  height?: number;
  has_audio?: boolean;
}

interface RedditMediaContainer {
  reddit_video?: RedditVideoData;
}

interface RedditPreviewContainer {
  images?: Array<{
    source?: {
      url?: string;
    };
  }>;
}

interface RedditPostData {
  id?: string;
  title?: string;
  author?: string;
  subreddit_name_prefixed?: string;
  thumbnail?: string;
  is_video?: boolean;
  removed_by_category?: string | null;
  preview?: RedditPreviewContainer;
  secure_media?: RedditMediaContainer | null;
  media?: RedditMediaContainer | null;
  crosspost_parent_list?: Array<{
    secure_media?: RedditMediaContainer | null;
    media?: RedditMediaContainer | null;
    preview?: RedditPreviewContainer;
    thumbnail?: string;
  }>;
}

interface RedditListingResponse {
  error?: number | string;
  message?: string;
  data?: {
    children?: Array<{
      data?: RedditPostData;
    }>;
  };
}

const API_COPY = {
  tr: {
    rateLimitExceeded:
      "Çok fazla istek gönderdiniz. Lütfen bir dakika bekleyip tekrar deneyin.",
    rapidMinuteLimitExceeded:
      "Çok hızlı işlem yapıyorsunuz. Dakikada en fazla 2 istek yapılabilir; lütfen bir dakika bekleyin veya Steam, Dailymotion ve Reddit'ten sınırsız indirmeye devam edin.",
    dailyLimitExceeded:
      "Günlük ücretsiz indirme limitinize ulaştınız. Yarın tekrar deneyebilir veya Steam, Dailymotion ve Reddit'ten sınırsız indirmeye devam edebilirsiniz.",
    invalidBody: "Lütfen geçerli bir video veya Steam fragman bağlantısı gönderin.",
    invalidUrl:
      "Geçersiz URL formatı. Lütfen http/https ile başlayan bir bağlantı girin.",
    blockedPlatform: "Bu platform desteklenmiyor.",
    unsupportedPlatform:
      "Bu platform henüz desteklenmiyor. YouTube, TikTok, Instagram, Facebook, X, Dailymotion, Reddit veya Steam bağlantısı deneyin.",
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
    steamHlsOnly:
      "Bu Steam videosu yalnızca HLS akışı olarak sunuluyor, doğrudan indirilemiyor.",
    steamNoStreams:
      "Bu Steam oyunundaki fragmanlar için doğrudan MP4 veya WebM bağlantısı bulunamadı.",
    steamPlatformName: "Steam Fragman",
    steamTrailerFallback: "Fragman",
    steamAppFallback: "Steam Uygulama",
    dailymotionInvalidId:
      "Geçerli bir Dailymotion video kimliği bulunamadı. Lütfen dailymotion.com/video/... veya dai.ly/... bağlantısı girin.",
    dailymotionNotFound:
      "Dailymotion videosu bulunamadı, silinmiş veya gizli olabilir.",
    dailymotionPrivate:
      "Bu Dailymotion videosu gizli, parola korumalı veya bölgenizde kısıtlı olduğu için indirilemiyor.",
    dailymotionUnavailable:
      "Dailymotion sunucusuna şu anda ulaşılamıyor. Lütfen biraz sonra tekrar deneyin.",
    autoHdLabel: "Otomatik HD",
    redditInvalidUrl:
      "Geçerli bir Reddit gönderi bağlantısı bulunamadı. Lütfen reddit.com/r/.../comments/..., reddit.com/r/.../s/... veya redd.it/... bağlantısı girin.",
    redditVideoOnly: "Sadece Reddit video bağlantıları desteklenmektedir.",
    redditNotFound:
      "Reddit gönderisi bulunamadı, silinmiş veya kaldırılmış olabilir.",
    redditPrivateOrBlocked:
      "Reddit bu bağlantıya şu an erişimi kısıtlıyor.",
    redditNetworkBlocked:
      "Reddit bu bağlantıya şu an erişimi kısıtlıyor.",
    hlsOnlyUnsupported:
      "Bu video yalnızca korumalı/HLS akışı olarak sunuluyor, doğrudan MP4 olarak indirilemiyor.",
    detailFetchFailed:
      "Bu bağlantıdan video alınamadı. Linkin herkese açık olduğundan veya geçerli olduğundan emin olup tekrar deneyin.",
    redditRateLimited:
      "Reddit istek sınırına ulaşıldı. Lütfen kısa süre sonra tekrar deneyin.",
    redditUnavailable:
      "Reddit sunucularına şu anda ulaşılamıyor. Lütfen biraz sonra tekrar deneyin.",
    redditAudioLabel: "Ses / Audio",
    redditAudioAsset: "MP4 Ses",
    streamableInvalidUrl:
      "Geçerli bir Streamable video kodu bulunamadı. Lütfen streamable.com/... bağlantısı girin.",
    streamableNotFound:
      "Streamable videosu bulunamadı veya silinmiş olabilir.",
    streamableUnavailable:
      "Streamable sunucusuna şu anda ulaşılamıyor veya video henüz işleniyor.",
    vimeoInvalidId:
      "Geçerli bir Vimeo video kimliği bulunamadı. Lütfen vimeo.com/... veya player.vimeo.com/video/... bağlantısı girin.",
    vimeoNotFound: "Vimeo videosu bulunamadı veya silinmiş olabilir.",
    vimeoPrivate:
      "Bu Vimeo videosu gizli, parola korumalı veya dışa aktarmaya kapalı olduğu için indirilemiyor.",
    vimeoUnavailable:
      "Vimeo sunucularına şu anda ulaşılamıyor. Lütfen biraz sonra tekrar deneyin.",
    vimeoNoStreams: "Bu Vimeo videosu için indirilebilir akış bağlantısı bulunamadı.",
    rapidNotConfigured:
      "Çoklu platform medya servisi henüz yapılandırılmamış. Lütfen .env.local dosyasında RAPIDAPI_KEY değişkenini tanımlayın. (Steam, Dailymotion, Reddit, Streamable ve Vimeo bağlantıları anahtar gerektirmeden çalışır.)",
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
    rapidMinuteLimitExceeded:
      "You are sending requests too fast. Up to 2 requests per minute are allowed; please wait a minute or continue downloading unlimitedly from Steam, Dailymotion, and Reddit.",
    dailyLimitExceeded:
      "You have reached your daily free download limit. Please try again tomorrow or continue downloading unlimitedly from Steam, Dailymotion, and Reddit.",
    invalidBody: "Please submit a valid video or Steam trailer URL.",
    invalidUrl:
      "Invalid URL format. Please enter a link starting with http:// or https://.",
    blockedPlatform: "This platform is not supported.",
    unsupportedPlatform:
      "This platform is not supported yet. Try a YouTube, TikTok, Instagram, Facebook, X, Dailymotion, Reddit, Streamable, Vimeo, or Steam link.",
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
    steamHlsOnly:
      "This Steam video is only available as an HLS stream and cannot be downloaded directly.",
    steamNoStreams:
      "No direct MP4 or WebM video files were found for this Steam game's trailers.",
    steamPlatformName: "Steam Trailer",
    steamTrailerFallback: "Trailer",
    steamAppFallback: "Steam App",
    dailymotionInvalidId:
      "Could not extract a valid Dailymotion video ID. Please enter a dailymotion.com/video/... or dai.ly/... link.",
    dailymotionNotFound:
      "Dailymotion video was not found, or it may have been deleted or set to private.",
    dailymotionPrivate:
      "This Dailymotion video is private, password-protected, or restricted in your region.",
    dailymotionUnavailable:
      "Dailymotion servers are currently unreachable. Please try again shortly.",
    autoHdLabel: "Auto HD",
    redditInvalidUrl:
      "Could not find a valid Reddit post URL. Please enter a reddit.com/r/.../comments/..., reddit.com/r/.../s/..., or redd.it/... link.",
    redditVideoOnly: "Only Reddit video links are supported.",
    redditNotFound:
      "Reddit post was not found, or it may have been deleted or removed.",
    redditPrivateOrBlocked:
      "Reddit is currently restricting access to this link.",
    redditNetworkBlocked:
      "Reddit is currently restricting access to this link.",
    hlsOnlyUnsupported:
      "This video is only available as a protected/HLS stream and cannot be downloaded directly as MP4.",
    detailFetchFailed:
      "Could not fetch video from this link. Make sure the link is public and valid, then try again.",
    redditRateLimited:
      "Reddit rate limit was reached. Please wait a moment and try again.",
    redditUnavailable:
      "Reddit servers are currently unreachable. Please try again shortly.",
    redditAudioLabel: "Audio / Track",
    redditAudioAsset: "MP4 Audio",
    streamableInvalidUrl:
      "Could not extract a valid Streamable shortcode. Please enter a streamable.com/... link.",
    streamableNotFound:
      "Streamable video was not found or may have been removed.",
    streamableUnavailable:
      "Streamable servers are currently unreachable or the video is still processing.",
    vimeoInvalidId:
      "Could not extract a valid Vimeo video ID. Please enter a vimeo.com/... or player.vimeo.com/video/... link.",
    vimeoNotFound: "Vimeo video was not found or may have been removed.",
    vimeoPrivate:
      "This Vimeo video is private, password-protected, or restricted from embedding.",
    vimeoUnavailable:
      "Vimeo servers are currently unreachable. Please try again shortly.",
    vimeoNoStreams: "No downloadable stream URLs were found for this Vimeo video.",
    rapidNotConfigured:
      "Multi-platform media service is not configured yet. Please set RAPIDAPI_KEY in .env.local. (Steam, Dailymotion, Reddit, Streamable, and Vimeo links work without an API key.)",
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

function extractDailymotionVideoId(url: string): string | null {
  const match = url.match(
    /(?:dailymotion\.com\/(?:embed\/)?video\/|dai\.ly\/)([a-z0-9]+)/i
  );
  return match?.[1] ?? null;
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function isAllowedRedditHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === "reddit.com" ||
    lower.endsWith(".reddit.com") ||
    lower === "redd.it" ||
    lower.endsWith(".redd.it")
  );
}

async function resolveRedditPostUrl(rawUrl: string): Promise<string | null> {
  let currentUrl = rawUrl;
  let parsed: URL;
  try {
    parsed = new URL(currentUrl);
  } catch {
    return null;
  }

  if (!isAllowedRedditHostname(parsed.hostname)) {
    return null;
  }

  const needsRedirectFollow =
    parsed.hostname.toLowerCase().endsWith("redd.it") ||
    /\/s\/[a-z0-9]+/i.test(parsed.pathname);

  if (needsRedirectFollow) {
    for (let hop = 0; hop < 5; hop++) {
      let currentParsed: URL;
      try {
        currentParsed = new URL(currentUrl);
      } catch {
        break;
      }

      if (!isAllowedRedditHostname(currentParsed.hostname)) {
        return null;
      }

      if (/\/comments\/[a-z0-9]+/i.test(currentParsed.pathname)) {
        parsed = currentParsed;
        break;
      }

      const response = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        headers: {
          "User-Agent": REDDIT_USER_AGENT,
          Accept: "text/html,application/xhtml+xml,application/json",
        },
        signal: AbortSignal.timeout(REDDIT_TIMEOUT_MS),
        cache: "no-store",
      });

      console.log("[Reddit Debug][Shortlink Hop]", {
        hop,
        host: currentParsed.hostname,
        status: response.status,
        contentType: response.headers.get("content-type") ?? null,
        hasLocation: Boolean(response.headers.get("location")),
      });

      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel().catch(() => {});
        const nextUrl = new URL(location, currentUrl);
        if (!isAllowedRedditHostname(nextUrl.hostname)) {
          return null;
        }
        currentUrl = nextUrl.toString();
        parsed = nextUrl;
        continue;
      }

      const html = await response.text().catch(() => "");
      const canonicalMatch =
        html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i) ??
        html.match(/<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i);
      if (canonicalMatch?.[1]) {
        const canonicalUrl = new URL(decodeHtmlEntities(canonicalMatch[1]), currentUrl);
        if (isAllowedRedditHostname(canonicalUrl.hostname)) {
          parsed = canonicalUrl;
          currentUrl = canonicalUrl.toString();
        }
      }
      break;
    }
  }

  // Fallback for direct redd.it/<id> short links when redirect wasn't returned
  const cleanPath = parsed.pathname.replace(/\/+$/, "");
  if (
    parsed.hostname.toLowerCase().endsWith("redd.it") &&
    /^\/[a-z0-9]{4,12}$/i.test(cleanPath)
  ) {
    return `https://www.reddit.com/comments${cleanPath}/.json`;
  }

  if (!/\/comments\/[a-z0-9]+/i.test(cleanPath)) {
    return null;
  }

  return `https://www.reddit.com${cleanPath}/.json`;
}

async function resolveRedditAudioOption(
  fallbackUrl: string,
  hasAudioHint: boolean | undefined,
  lang: Locale
): Promise<MediaFormatOption | null> {
  if (hasAudioHint === false) return null;
  if (!/(DASH|CMAF)_[^/?]+\.mp4/i.test(fallbackUrl)) return null;

  const t = API_COPY[lang];
  const candidates: Array<{ file: string; quality: string }> = [
    { file: "DASH_AUDIO_128.mp4", quality: "128 kbps" },
    { file: "DASH_AUDIO_64.mp4", quality: "64 kbps" },
    { file: "DASH_audio.mp4", quality: t.originalAudioLabel },
  ];

  const baseAudioUrl = fallbackUrl.split("?")[0];
  const checks = await Promise.all(
    candidates.map(async (candidate) => {
      const candidateUrl = baseAudioUrl.replace(
        /(?:DASH|CMAF)_[^/?]+\.mp4$/i,
        candidate.file
      );
      if (candidateUrl === baseAudioUrl) return null;

      try {
        const headResp = await fetch(candidateUrl, {
          method: "HEAD",
          headers: { "User-Agent": REDDIT_USER_AGENT },
          signal: AbortSignal.timeout(REDDIT_AUDIO_HEAD_TIMEOUT_MS),
          cache: "no-store",
        });
        await headResp.body?.cancel().catch(() => {});
        if (headResp.ok) {
          return {
            id: `reddit-audio-${candidate.file.toLowerCase()}`,
            label: t.redditAudioLabel,
            quality: candidate.quality,
            size: t.redditAudioAsset,
            format: "mp3" as const,
            url: candidateUrl,
            badge: t.originalBadge,
          };
        }
      } catch {
        // Ignore individual audio probe failures
      }
      return null;
    })
  );

  return checks.find((item) => item !== null) ?? null;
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
  if (
    lower.includes("fetch.failed") ||
    lower.includes("fetch_failed") ||
    lower.includes("extract") ||
    lower === "failed" ||
    lower === "error" ||
    /^[a-z0-9_.-]+$/i.test(detail)
  ) {
    return t.detailFetchFailed;
  }

  return detail;
}

function getRapidApiConfig() {
  const apiKey = process.env.RAPIDAPI_KEY?.trim() || "";
  const apiHost = process.env.RAPIDAPI_HOST?.trim() || RAPIDAPI_DEFAULT_HOST;
  return { apiKey, apiHost };
}

async function probeSteamDirectUrl(
  candidateUrl: string
): Promise<{ url: string; size?: string } | null> {
  try {
    const res = await fetch(candidateUrl, {
      method: "HEAD",
      headers: { "User-Agent": "SaveVideoHub/1.0" },
      signal: AbortSignal.timeout(STEAM_HEAD_PROBE_TIMEOUT_MS),
      cache: "no-store",
    });
    await res.body?.cancel().catch(() => {});
    if (!res.ok) return null;
    const ct = res.headers.get("content-type")?.toLowerCase() ?? "";
    if (ct.includes("text/html")) return null;
    const len = Number(res.headers.get("content-length"));
    return {
      url: candidateUrl,
      size: formatByteSize(Number.isFinite(len) ? len : undefined),
    };
  } catch {
    return null;
  }
}

async function resolveSteamMovieDirectFiles(movie: SteamMovieEntry): Promise<{
  mp4Max?: { url: string; size?: string };
  mp4480?: { url: string; size?: string };
  webmMax?: { url: string; size?: string };
  webm480?: { url: string; size?: string };
}> {
  if (movie.mp4?.max || movie.mp4?.["480"]) {
    return {
      mp4Max: movie.mp4?.max ? { url: movie.mp4.max } : undefined,
      mp4480: movie.mp4?.["480"] ? { url: movie.mp4["480"] } : undefined,
      webmMax: movie.webm?.max ? { url: movie.webm.max } : undefined,
      webm480: movie.webm?.["480"] ? { url: movie.webm["480"] } : undefined,
    };
  }

  if (!movie.id) {
    return {
      webmMax: movie.webm?.max ? { url: movie.webm.max } : undefined,
      webm480: movie.webm?.["480"] ? { url: movie.webm["480"] } : undefined,
    };
  }

  const base = `https://video.akamai.steamstatic.com/store_trailers/${movie.id}`;
  const [mp4Max, mp4480] = await Promise.all([
    probeSteamDirectUrl(`${base}/movie_max.mp4`),
    probeSteamDirectUrl(`${base}/movie480.mp4`),
  ]);

  if (mp4Max || mp4480) {
    return {
      mp4Max: mp4Max ?? undefined,
      mp4480: mp4480 ?? undefined,
    };
  }

  const [webmVp9Max, webmLegacyMax, webmVp9480, webmLegacy480] =
    await Promise.all([
      probeSteamDirectUrl(`${base}/movie_max_vp9.webm`),
      probeSteamDirectUrl(`${base}/movie_max.webm`),
      probeSteamDirectUrl(`${base}/movie480_vp9.webm`),
      probeSteamDirectUrl(`${base}/movie480.webm`),
    ]);

  return {
    webmMax:
      webmVp9Max ??
      webmLegacyMax ??
      (movie.webm?.max ? { url: movie.webm.max } : undefined),
    webm480:
      webmVp9480 ??
      webmLegacy480 ??
      (movie.webm?.["480"] ? { url: movie.webm["480"] } : undefined),
  };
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

  const probedMovies = await Promise.all(
    movies.map((movie) => resolveSteamMovieDirectFiles(movie))
  );

  const standardizedMovies: StandardizedSteamMovie[] = movies.map((movie, idx) => ({
    id: String(movie.id ?? idx + 1),
    title: movie.name?.trim() || `${t.steamTrailerFallback} ${idx + 1}`,
    thumbnail: movie.thumbnail || entry.data?.header_image || "",
    mp4_max: probedMovies[idx]?.mp4Max?.url ?? movie.mp4?.max ?? null,
    mp4_480: probedMovies[idx]?.mp4480?.url ?? movie.mp4?.["480"] ?? null,
    hls_h264: movie.hls_h264 ?? null,
    dash_h264: movie.dash_h264 ?? null,
    dash_av1: movie.dash_av1 ?? null,
  }));

  const trailers: SteamTrailerItem[] = standardizedMovies
    .map((m, idx) => {
      const probed = probedMovies[idx];
      const videoOptions: MediaFormatOption[] = [];

      // Priority 1: Direct MP4 (max > 480)
      if (m.mp4_max) {
        videoOptions.push({
          id: `${m.id}-mp4-max`,
          label: t.maxHdLabel,
          quality: t.mp4HighQuality,
          size: probed?.mp4Max?.size ?? t.directLabel,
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
          size: probed?.mp4480?.size ?? t.directLabel,
          format: "mp4",
          url: m.mp4_480,
          badge: videoOptions.length === 0 ? t.bestBadge : undefined,
        });
      }

      // Priority 2: Direct WebM (max > 480) only when no MP4 is available
      // Never expose .m3u8 (HLS) or .mpd (DASH) playlists as download buttons
      const webmMaxUrl = probed?.webmMax?.url;
      const webm480Url = probed?.webm480?.url;

      if (videoOptions.length === 0) {
        if (webmMaxUrl) {
          videoOptions.push({
            id: `${m.id}-webm-max`,
            label: t.maxLabel,
            quality: "WebM · HD",
            size: probed?.webmMax?.size ?? t.directLabel,
            format: "mp4",
            url: webmMaxUrl,
            badge: t.bestBadge,
          });
        }

        if (webm480Url) {
          videoOptions.push({
            id: `${m.id}-webm-480`,
            label: "480p",
            quality: "WebM · SD",
            size: probed?.webm480?.size ?? t.directLabel,
            format: "mp4",
            url: webm480Url,
            badge: videoOptions.length === 0 ? t.bestBadge : undefined,
          });
        }
      }

      return {
        id: m.id,
        title: m.title,
        thumbnail: m.thumbnail,
        duration: "",
        qualityLabel: m.mp4_max || m.mp4_480 ? "HD MP4" : "HD WebM",
        videoOptions,
        audioOptions: [],
      };
    })
    .filter((tr) => tr.videoOptions.length > 0);

  const hasOnlyHlsMovies =
    movies.length > 0 &&
    trailers.length === 0 &&
    movies.some((m) => Boolean(m.hls_h264 || m.dash_h264 || m.dash_av1));

  if (trailers.length === 0 && screenshots.length === 0 && !headerImage) {
    return NextResponse.json(
      {
        error: hasOnlyHlsMovies
          ? t.steamHlsOnly
          : movies.length === 0
            ? t.steamNoMovies
            : t.steamNoStreams,
      },
      { status: hasOnlyHlsMovies ? 422 : 404 }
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
    steamNotice: hasOnlyHlsMovies ? t.steamHlsOnly : undefined,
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

function generateRandomizedProbeHeaders(): Record<string, string> {
  const consonants = "bcdfghjklmnpqrstvwxz";
  const randStr = (min: number, max: number) => {
    const len = min + Math.floor(Math.random() * (max - min + 1));
    let out = "";
    for (let i = 0; i < len; i++) {
      out += consonants[Math.floor(Math.random() * consonants.length)];
    }
    return out;
  };
  const count = 3 + Math.floor(Math.random() * 4);
  const headers: Record<string, string> = {};
  for (let i = 0; i < count; i++) {
    headers[randStr(8, 18)] = randStr(16, 28);
  }
  return headers;
}

async function probeDailymotionProgressiveFromM3u8(
  m3u8Url: string,
  cookieHeader: string,
  lang: Locale
): Promise<MediaFormatOption[]> {
  const t = API_COPY[lang];
  try {
    const manifestResp = await fetch(m3u8Url, {
      method: "GET",
      headers: {
        "User-Agent": BROWSER_USER_AGENT,
        Accept: "*/*",
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
        ...generateRandomizedProbeHeaders(),
      },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });

    const manifestText = manifestResp.ok
      ? await manifestResp.text().catch(() => "")
      : "";
    if (!manifestResp.ok) {
      await manifestResp.body?.cancel().catch(() => {});
    }

    const hasProgressive = /PROGRESSIVE-URI="/i.test(manifestText);
    const hasEncryption = /#EXT-X-KEY:/i.test(manifestText);

    console.log("[Dailymotion Debug][Manifest Probe]", {
      status: manifestResp.status,
      contentType: manifestResp.headers.get("content-type") ?? null,
      hasProgressive,
      hasEncryption,
    });

    if (!manifestResp.ok || !hasProgressive) {
      return [];
    }

    const parsed: Array<{ height: number; option: MediaFormatOption }> = [];
    const seen = new Set<string>();
    const streamLines = manifestText.split(/\r?\n/);

    for (const line of streamLines) {
      if (!line.startsWith("#EXT-X-STREAM-INF:")) continue;
      const progMatch = line.match(/PROGRESSIVE-URI="([^"]+)"/i);
      const rawProgUrl = progMatch?.[1]?.trim();
      if (
        !rawProgUrl ||
        seen.has(rawProgUrl) ||
        /\.(m3u8|mpd)(?:\?|$)/i.test(rawProgUrl)
      ) {
        continue;
      }
      seen.add(rawProgUrl);

      const resMatch = line.match(/RESOLUTION=(\d+)x(\d+)/i);
      const nameMatch = line.match(/NAME="(\d+)"/i);
      const height = Number(resMatch?.[2] || nameMatch?.[1] || 0);
      const label = height > 0 ? `${height}p` : t.autoHdLabel;
      const dims =
        resMatch?.[1] && resMatch?.[2]
          ? `${resMatch[1]}×${resMatch[2]} · MP4`
          : "MP4";

      parsed.push({
        height,
        option: {
          id: `dm-prog-${height || parsed.length}`,
          label,
          quality: dims,
          size: t.directLabel,
          format: "mp4",
          url: rawProgUrl,
        },
      });
    }

    return parsed
      .sort((a, b) => b.height - a.height)
      .map((entry) => entry.option);
  } catch (err) {
    console.warn("[Dailymotion Debug][Manifest Probe] Failed", {
      name: err instanceof Error ? err.name : "UnknownError",
    });
    return [];
  }
}

async function handleDailymotionExtract(url: string, lang: Locale) {
  const t = API_COPY[lang];
  const videoId = extractDailymotionVideoId(url);

  if (!videoId) {
    return NextResponse.json({ error: t.dailymotionInvalidId }, { status: 400 });
  }

  const metadataUrl = `https://www.dailymotion.com/player/metadata/video/${encodeURIComponent(videoId)}`;

  const response = await fetch(metadataUrl, {
    method: "GET",
    headers: {
      Accept: "application/json",
      "User-Agent": BROWSER_USER_AGENT,
    },
    signal: AbortSignal.timeout(DAILYMOTION_TIMEOUT_MS),
    cache: "no-store",
  });

  const setCookies =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : [];
  const cookieHeader = setCookies
    .map((entry) => entry.split(";")[0]?.trim())
    .filter(Boolean)
    .join("; ");

  if (!response.ok && response.status >= 500) {
    return NextResponse.json(
      { error: t.dailymotionUnavailable },
      { status: 502 }
    );
  }

  const data = (await response
    .json()
    .catch(() => null)) as DailymotionMetadataResponse | null;

  if (!data) {
    return NextResponse.json(
      { error: t.dailymotionUnavailable },
      { status: 502 }
    );
  }

  if (data.error) {
    const errText = `${data.error.type ?? ""} ${data.error.title ?? ""} ${data.error.message ?? ""}`.toLowerCase();
    const isPrivateOrRestricted =
      errText.includes("private") ||
      errText.includes("password") ||
      errText.includes("geo") ||
      errText.includes("restrict") ||
      errText.includes("forbidden");

    return NextResponse.json(
      { error: isPrivateOrRestricted ? t.dailymotionPrivate : t.dailymotionNotFound },
      { status: isPrivateOrRestricted ? 403 : 404 }
    );
  }

  // Pick highest-resolution thumbnail available
  let bestThumbnail = "";
  if (data.thumbnails && typeof data.thumbnails === "object") {
    const sortedThumbs = Object.entries(data.thumbnails)
      .filter(([, thumbUrl]) => typeof thumbUrl === "string" && thumbUrl.trim().length > 0)
      .sort(([a], [b]) => (Number(b) || 0) - (Number(a) || 0));
    bestThumbnail = sortedThumbs[0]?.[1]?.trim() ?? "";
  }

  // Parse qualities: prefer direct MP4 links if available, otherwise expose available quality streams
  const mp4Options: MediaFormatOption[] = [];
  const fallbackOptions: MediaFormatOption[] = [];
  const seenUrls = new Set<string>();

  if (data.qualities && typeof data.qualities === "object") {
    const qualityEntries = Object.entries(data.qualities).sort(([a], [b]) => {
      if (a === "auto") return 1;
      if (b === "auto") return -1;
      return (Number(b) || 0) - (Number(a) || 0);
    });

    for (const [qualityKey, streams] of qualityEntries) {
      if (!Array.isArray(streams)) continue;

      for (const stream of streams) {
        const streamUrl = stream?.url?.trim();
        if (!streamUrl || seenUrls.has(streamUrl)) continue;
        seenUrls.add(streamUrl);

        const mime = (stream.type || "").toLowerCase();
        const isMp4 = mime.includes("mp4") || /\.mp4(?:\?|$)/i.test(streamUrl);
        const label =
          qualityKey.toLowerCase() === "auto"
            ? t.autoHdLabel
            : /^\d+$/.test(qualityKey)
              ? `${qualityKey}p`
              : qualityKey;

        const option: MediaFormatOption = {
          id: `dm-${qualityKey}-${isMp4 ? "mp4" : "hls"}`,
          label,
          quality: isMp4 ? "MP4" : "HLS (M3U8)",
          size: isMp4 ? t.directLabel : t.streamLabel,
          format: "mp4",
          url: streamUrl,
        };

        if (isMp4) {
          mp4Options.push(option);
        } else {
          fallbackOptions.push(option);
        }
      }
    }
  }

  if (mp4Options.length === 0 && fallbackOptions.length > 0) {
    const firstHlsUrl = fallbackOptions[0]?.url;
    if (firstHlsUrl) {
      const progressiveFromManifest = await probeDailymotionProgressiveFromM3u8(
        firstHlsUrl,
        cookieHeader,
        lang
      );
      mp4Options.push(...progressiveFromManifest);
    }
  }

  if (mp4Options.length === 0) {
    if (fallbackOptions.length > 0) {
      return NextResponse.json({ error: t.hlsOnlyUnsupported }, { status: 422 });
    }
    return NextResponse.json({ error: t.dailymotionNotFound }, { status: 404 });
  }

  const videoOptions: MediaFormatOption[] = mp4Options.map((opt, idx) =>
    idx === 0 ? { ...opt, badge: t.bestBadge } : opt
  );

  const result: MediaResult = {
    id: `dailymotion-${videoId}`,
    platform: "dailymotion",
    platformName: "Dailymotion",
    sourceUrl: url,
    mediaType: "video",
    title: data.title?.trim() || `Dailymotion ${t.mediaFallbackSuffix}`,
    author: data.owner?.screenname || data.owner?.username,
    thumbnail: bestThumbnail,
    duration: formatDuration(data.duration),
    qualityLabel: videoOptions[0]?.label,
    videoOptions,
    audioOptions: [],
  };

  return NextResponse.json({
    success: true,
    platform: "dailymotion",
    videoId,
    result,
  });
}

interface RedditPackagedMediaJson {
  playbackMp4s?: {
    duration?: number;
    permutations?: Array<{
      source?: {
        url?: string;
        dimensions?: {
          width?: number;
          height?: number;
        };
      };
    }>;
  };
}

interface RedditOembedResponse {
  title?: string;
  author_name?: string;
}

async function parseRedditDashPlaylist(
  videoId: string,
  lang: Locale
): Promise<{
  videoOptions: MediaFormatOption[];
  audioOptions: MediaFormatOption[];
}> {
  const t = API_COPY[lang];
  const mpdUrl = `https://v.redd.it/${encodeURIComponent(videoId)}/DASHPlaylist.mpd`;
  try {
    const mpdResp = await fetch(mpdUrl, {
      method: "GET",
      headers: {
        "User-Agent": BROWSER_USER_AGENT,
        Accept: "application/dash+xml, application/xml, text/xml, */*",
      },
      signal: AbortSignal.timeout(REDDIT_TIMEOUT_MS),
      cache: "no-store",
    });

    if (!mpdResp.ok) {
      await mpdResp.body?.cancel().catch(() => {});
      return { videoOptions: [], audioOptions: [] };
    }

    const mpdXml = await mpdResp.text();
    const baseUrls = [
      ...new Set(
        [...mpdXml.matchAll(/<BaseURL>([^<]+)<\/BaseURL>/gi)].map((m) =>
          decodeHtmlEntities(m[1].trim())
        )
      ),
    ];

    const videoCandidates: Array<{ rank: number; option: MediaFormatOption }> = [];
    const audioCandidates: Array<{ rank: number; option: MediaFormatOption }> = [];

    for (const file of baseUrls) {
      if (!file || /\.(m3u8|mpd)$/i.test(file)) continue;
      const fullUrl = /^https?:\/\//i.test(file)
        ? file
        : `https://v.redd.it/${encodeURIComponent(videoId)}/${file.replace(/^\/+/, "")}`;

      if (/audio/i.test(file)) {
        const kbpsMatch = file.match(/(\d+)/);
        const kbps = kbpsMatch ? Number(kbpsMatch[1]) : 0;
        audioCandidates.push({
          rank: kbps,
          option: {
            id: `reddit-dash-audio-${file.toLowerCase()}`,
            label: t.redditAudioLabel,
            quality: kbps > 0 ? `${kbps} kbps` : t.originalAudioLabel,
            size: t.redditAudioAsset,
            format: "mp3",
            url: fullUrl,
            badge: t.originalBadge,
          },
        });
        continue;
      }

      const heightMatch = file.match(/(?:DASH|CMAF)_(\d{3,4})\.mp4/i);
      const legacyBitrateMatch = file.match(/DASH_(\d+)_(\d+)_M/i);
      const height = heightMatch ? Number(heightMatch[1]) : 0;
      const legacyRank = legacyBitrateMatch
        ? Number(legacyBitrateMatch[1]) * 100 + Number(legacyBitrateMatch[2]) * 10
        : 0;
      const rank = height > 0 ? height : legacyRank;

      if (rank === 0 && !/\.mp4$/i.test(file)) continue;

      const label =
        height > 0
          ? `${height}p (MP4)`
          : legacyBitrateMatch
            ? `${legacyBitrateMatch[1]}.${legacyBitrateMatch[2]}M (MP4)`
            : "HD (MP4)";

      videoCandidates.push({
        rank,
        option: {
          id: `reddit-dash-${file.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
          label,
          quality: height > 0 ? `${height}p · MP4` : "MP4",
          size: t.directLabel,
          format: "mp4",
          url: fullUrl,
        },
      });
    }

    videoCandidates.sort((a, b) => b.rank - a.rank);
    const filteredVideos =
      videoCandidates.length > 1
        ? videoCandidates.filter((c) => c.rank >= 240 || c.rank < 100)
        : videoCandidates;

    const topVideos = (filteredVideos.length > 0 ? filteredVideos : videoCandidates)
      .slice(0, 4)
      .map((entry, idx) =>
        idx === 0 ? { ...entry.option, badge: t.bestBadge } : entry.option
      );

    audioCandidates.sort((a, b) => b.rank - a.rank);
    const bestAudio = audioCandidates[0] ? [audioCandidates[0].option] : [];

    return { videoOptions: topVideos, audioOptions: bestAudio };
  } catch {
    return { videoOptions: [], audioOptions: [] };
  }
}

async function extractRedditFromEmbed(
  originalUrl: string,
  cleanPostPath: string,
  postId: string | null,
  lang: Locale
): Promise<
  | { kind: "ok"; result: MediaResult }
  | { kind: "not_video" }
  | { kind: "not_found" }
  | { kind: "blocked"; status: number }
  | null
> {
  const t = API_COPY[lang];
  const canonicalPostUrl = `https://www.reddit.com${cleanPostPath}/`;
  const embedUrl = `https://embed.reddit.com${cleanPostPath}/`;
  const oembedUrl = `https://www.reddit.com/oembed?url=${encodeURIComponent(canonicalPostUrl)}`;

  try {
    const [embedResp, oembedResp] = await Promise.all([
      fetch(embedUrl, {
        method: "GET",
        headers: {
          "User-Agent": BROWSER_USER_AGENT,
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "en-US,en;q=0.9",
        },
        signal: AbortSignal.timeout(REDDIT_TIMEOUT_MS),
        cache: "no-store",
      }),
      fetch(oembedUrl, {
        method: "GET",
        headers: {
          "User-Agent": BROWSER_USER_AGENT,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(8_000),
        cache: "no-store",
      }).catch(() => null),
    ]);

    console.log("[Reddit Debug][Embed Attempt]", {
      stage: "embed.reddit.com",
      status: embedResp.status,
      contentType: embedResp.headers.get("content-type") ?? null,
      oembedStatus: oembedResp?.status ?? null,
    });

    if (embedResp.status === 404) {
      await embedResp.body?.cancel().catch(() => {});
      await oembedResp?.body?.cancel().catch(() => {});
      return { kind: "not_found" };
    }
    if (embedResp.status === 401 || embedResp.status === 403) {
      await embedResp.body?.cancel().catch(() => {});
      await oembedResp?.body?.cancel().catch(() => {});
      return { kind: "blocked", status: embedResp.status };
    }
    if (!embedResp.ok) {
      await embedResp.body?.cancel().catch(() => {});
      await oembedResp?.body?.cancel().catch(() => {});
      return null;
    }

    const [embedHtml, oembedData] = await Promise.all([
      embedResp.text(),
      oembedResp?.ok
        ? ((oembedResp.json().catch(() => null)) as Promise<RedditOembedResponse | null>)
        : Promise.resolve(null),
    ]);

    const playerTagMatch = embedHtml.match(/<shreddit-player[^>]*>/i);
    const playerTag = playerTagMatch?.[0] ?? "";

    const videoOptions: MediaFormatOption[] = [];
    let audioOptions: MediaFormatOption[] = [];
    let durationSeconds: number | undefined;
    let isMuxedPackagedMedia = false;

    // 1. Check packaged-media-json (direct muxed MP4 permutations on packaged-media.redd.it)
    const packagedAttr = playerTag.match(/packaged-media-json="([^"]+)"/i)?.[1];
    if (packagedAttr) {
      try {
        const parsedPm = JSON.parse(
          decodeHtmlEntities(packagedAttr)
        ) as RedditPackagedMediaJson;
        if (typeof parsedPm.playbackMp4s?.duration === "number") {
          durationSeconds = parsedPm.playbackMp4s.duration;
        }
        const perms = Array.isArray(parsedPm.playbackMp4s?.permutations)
          ? parsedPm.playbackMp4s.permutations
          : [];
        const sortedPerms = perms
          .filter(
            (p) =>
              Boolean(p?.source?.url?.trim()) &&
              !/\.(m3u8|mpd)(?:\?|$)/i.test(p.source!.url!)
          )
          .sort(
            (a, b) =>
              (b.source?.dimensions?.height ?? 0) -
              (a.source?.dimensions?.height ?? 0)
          );

        const seenHeights = new Set<number>();
        for (const perm of sortedPerms) {
          const srcUrl = perm.source?.url?.trim();
          if (!srcUrl) continue;
          const h = perm.source?.dimensions?.height ?? 0;
          const w = perm.source?.dimensions?.width ?? 0;
          if (h > 0 && seenHeights.has(h)) continue;
          if (h > 0) seenHeights.add(h);

          const heightLabel = h > 0 ? `${h}p` : "HD";
          videoOptions.push({
            id: `reddit-pm-${h || videoOptions.length}`,
            label: `${heightLabel} (MP4)`,
            quality: w > 0 && h > 0 ? `${w}×${h} · MP4` : "MP4",
            size: t.directLabel,
            format: "mp4",
            url: srcUrl,
            badge: videoOptions.length === 0 ? t.bestBadge : undefined,
          });
          if (videoOptions.length >= 4) break;
        }
        if (videoOptions.length > 0) {
          isMuxedPackagedMedia = true;
        }
      } catch {
        // Ignore malformed packaged-media-json and continue to DASH fallback
      }
    }

    // 2. Check v.redd.it video ID -> fetch DASHPlaylist.mpd for direct MP4 video + audio streams
    if (videoOptions.length === 0) {
      const vreddIdMatch =
        playerTag.match(/https?:\/\/(?:[a-z0-9-]+\.)?v\.redd\.it\/([a-zA-Z0-9]+)/i) ??
        embedHtml.match(/https?:\/\/(?:[a-z0-9-]+\.)?v\.redd\.it\/([a-zA-Z0-9]+)/i);
      const vreddId = vreddIdMatch?.[1];
      if (vreddId) {
        const dashParsed = await parseRedditDashPlaylist(vreddId, lang);
        videoOptions.push(...dashParsed.videoOptions);
        audioOptions = dashParsed.audioOptions;
      }
    }

    // 3. Check direct MP4 src on <shreddit-player> (e.g., external-preview.redd.it/...format=mp4)
    if (videoOptions.length === 0 && playerTag) {
      const rawSrc = playerTag.match(/\bsrc="([^"]+)"/i)?.[1];
      if (rawSrc) {
        const decodedSrc = decodeHtmlEntities(rawSrc.trim());
        const isDirectMp4 =
          (/format=mp4/i.test(decodedSrc) || /\.mp4(?:\?|$)/i.test(decodedSrc)) &&
          !/\.(m3u8|mpd)(?:\?|$)/i.test(decodedSrc);
        if (isDirectMp4) {
          videoOptions.push({
            id: `reddit-direct-${postId || "mp4"}`,
            label: "HD (MP4)",
            quality: "MP4",
            size: t.directLabel,
            format: "mp4",
            url: decodedSrc,
            badge: t.bestBadge,
          });
        }
      }
    }

    console.log("[Reddit Debug][Embed Payload]", {
      hasPlayerTag: Boolean(playerTag),
      isMuxedPackagedMedia,
      videoCount: videoOptions.length,
      audioCount: audioOptions.length,
    });

    if (videoOptions.length === 0) {
      const looksLikePostPage =
        Boolean(oembedData?.title) ||
        embedHtml.includes("shreddit-embed") ||
        Boolean(postId && embedHtml.includes(`t3_${postId}`));
      return looksLikePostPage ? { kind: "not_video" } : null;
    }

    const posterRaw = playerTag.match(/\bposter="([^"]+)"/i)?.[1] ?? "";
    const thumbnail = posterRaw ? decodeHtmlEntities(posterRaw.trim()) : "";
    const subMatch = cleanPostPath.match(/^\/(r\/[^/]+)/i);
    const subreddit = subMatch?.[1];
    const authorName = oembedData?.author_name?.trim();
    const authorLabel = authorName
      ? subreddit
        ? `${subreddit} · u/${authorName}`
        : `u/${authorName}`
      : subreddit;

    const htmlTitleRaw = embedHtml.match(/<title>([^<]+)<\/title>/i)?.[1]?.trim();
    const usableHtmlTitle =
      htmlTitleRaw && !/^reddit\s*-/i.test(htmlTitleRaw)
        ? decodeHtmlEntities(htmlTitleRaw)
        : "";
    const title =
      oembedData?.title?.trim() ||
      usableHtmlTitle ||
      `Reddit ${t.mediaFallbackSuffix}`;

    const qualityLabel =
      videoOptions[0]?.label.replace(/\s*\(MP4\)$/i, "") || "HD";

    const result: MediaResult = {
      id: `reddit-${postId || Date.now()}`,
      platform: "reddit",
      platformName: "Reddit",
      sourceUrl: originalUrl,
      mediaType: "video",
      title,
      author: authorLabel,
      thumbnail,
      duration: formatDuration(durationSeconds),
      qualityLabel,
      videoOptions,
      audioOptions,
    };

    return { kind: "ok", result };
  } catch (err) {
    console.warn("[Reddit Debug][Embed Attempt] Error", {
      name: err instanceof Error ? err.name : "UnknownError",
    });
    return null;
  }
}

async function handleRedditExtract(url: string, lang: Locale) {
  const t = API_COPY[lang];
  const jsonUrl = await resolveRedditPostUrl(url);

  if (!jsonUrl) {
    return NextResponse.json({ error: t.redditInvalidUrl }, { status: 400 });
  }

  const parsedJsonUrl = new URL(jsonUrl);
  const cleanPostPath = parsedJsonUrl.pathname
    .replace(/\/\.json$/i, "")
    .replace(/\.json$/i, "")
    .replace(/\/+$/, "");
  const postIdMatch = cleanPostPath.match(/\/comments\/([a-z0-9]+)/i);
  const postId = postIdMatch?.[1] ?? null;

  let response: Response | null = null;
  let winningStage = "";

  // 1. Official Reddit OAuth2 (when REDDIT_CLIENT_ID & REDDIT_CLIENT_SECRET are configured)
  const oauthConfig = getRedditOAuthConfig();
  if (oauthConfig.configured) {
    const accessToken = await getRedditOAuthAccessToken(
      oauthConfig.clientId,
      oauthConfig.clientSecret,
      oauthConfig.userAgent
    );

    if (accessToken) {
      const oauthAttempts: Array<{ stage: string; endpoint: string }> = [
        {
          stage: "oauth.reddit.com/post",
          endpoint: `https://oauth.reddit.com${cleanPostPath}?raw_json=1`,
        },
      ];
      if (postId) {
        oauthAttempts.push({
          stage: "oauth.reddit.com/api/info",
          endpoint: `https://oauth.reddit.com/api/info?id=t3_${encodeURIComponent(postId)}&raw_json=1`,
        });
      }

      for (const attempt of oauthAttempts) {
        const candidateResp = await fetch(attempt.endpoint, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: "application/json",
            "User-Agent": oauthConfig.userAgent,
          },
          signal: AbortSignal.timeout(REDDIT_TIMEOUT_MS),
          cache: "no-store",
        });

        console.log("[Reddit Debug][OAuth2 Attempt]", {
          stage: attempt.stage,
          status: candidateResp.status,
          contentType: candidateResp.headers.get("content-type") ?? null,
        });

        if (candidateResp.status === 401) {
          redditOAuthTokenCache = null;
        }

        if (
          candidateResp.ok ||
          candidateResp.status === 404 ||
          candidateResp.status === 429
        ) {
          response = candidateResp;
          winningStage = attempt.stage;
          break;
        }

        await candidateResp.body?.cancel().catch(() => {});
        response = candidateResp;
      }
    }
  }

  // 2. Public official Reddit embed + oEmbed + DASHPlaylist.mpd (zero API key, avoids anonymous .json 403)
  if (!response || (!response.ok && response.status !== 404 && response.status !== 429)) {
    const embedResult = await extractRedditFromEmbed(
      url,
      cleanPostPath,
      postId,
      lang
    );
    if (embedResult?.kind === "ok") {
      return NextResponse.json({
        success: true,
        platform: "reddit",
        postId,
        result: embedResult.result,
      });
    }
    if (embedResult?.kind === "not_found") {
      return NextResponse.json({ error: t.redditNotFound }, { status: 404 });
    }
    if (embedResult?.kind === "not_video") {
      return NextResponse.json({ error: t.redditVideoOnly }, { status: 422 });
    }
  }

  // 3. Anonymous fallback (www.reddit.com/.json -> old.reddit.com/.json + .rss diagnostic probe)
  if (!response || (!response.ok && response.status !== 404 && response.status !== 429)) {
    const anonAttempts: Array<{
      stage: string;
      endpoint: string;
      userAgent: string;
    }> = [
      {
        stage: "www.reddit.com/.json",
        endpoint: `https://www.reddit.com${cleanPostPath}/.json?raw_json=1`,
        userAgent: oauthConfig.userAgent,
      },
      {
        stage: "old.reddit.com/.json",
        endpoint: `https://old.reddit.com${cleanPostPath}/.json?raw_json=1`,
        userAgent: REDDIT_ALT_USER_AGENT,
      },
    ];

    for (const attempt of anonAttempts) {
      const candidateResp = await fetch(attempt.endpoint, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent": attempt.userAgent,
        },
        signal: AbortSignal.timeout(REDDIT_TIMEOUT_MS),
        cache: "no-store",
      });

      console.log("[Reddit Debug][Anonymous Attempt]", {
        stage: attempt.stage,
        status: candidateResp.status,
        contentType: candidateResp.headers.get("content-type") ?? null,
      });

      if (
        candidateResp.ok ||
        candidateResp.status === 404 ||
        candidateResp.status === 429
      ) {
        response = candidateResp;
        winningStage = attempt.stage;
        break;
      }

      await candidateResp.body?.cancel().catch(() => {});
      response = candidateResp;
    }

    // Diagnostic .rss probe when anonymous .json endpoints are blocked
    if (response && (response.status === 401 || response.status === 403)) {
      try {
        const rssResp = await fetch(
          `https://www.reddit.com${cleanPostPath}.rss`,
          {
            method: "GET",
            headers: {
              Accept: "application/rss+xml, application/xml, text/xml",
              "User-Agent": oauthConfig.userAgent,
            },
            signal: AbortSignal.timeout(REDDIT_TIMEOUT_MS),
            cache: "no-store",
          }
        );
        console.log("[Reddit Debug][Anonymous Attempt]", {
          stage: "www.reddit.com/.rss",
          status: rssResp.status,
          contentType: rssResp.headers.get("content-type") ?? null,
        });
        await rssResp.body?.cancel().catch(() => {});
      } catch (err) {
        console.warn("[Reddit Debug][Anonymous Attempt] .rss probe failed", {
          name: err instanceof Error ? err.name : "UnknownError",
        });
      }
    }
  }

  if (!response) {
    console.error("[Reddit Debug] All native attempts returned no response.");
    return NextResponse.json({ error: t.redditUnavailable }, { status: 502 });
  }

  if (response.status === 404) {
    return NextResponse.json({ error: t.redditNotFound }, { status: 404 });
  }
  if (response.status === 401 || response.status === 403) {
    await response.body?.cancel().catch(() => {});
    return NextResponse.json(
      { error: t.redditNetworkBlocked },
      { status: 403 }
    );
  }
  if (response.status === 429) {
    return NextResponse.json({ error: t.redditRateLimited }, { status: 429 });
  }
  if (!response.ok) {
    return NextResponse.json({ error: t.redditUnavailable }, { status: 502 });
  }

  const payload = (await response.json().catch(() => null)) as
    | RedditListingResponse[]
    | RedditListingResponse
    | null;

  if (!payload) {
    return NextResponse.json({ error: t.redditUnavailable }, { status: 502 });
  }

  const listing = Array.isArray(payload) ? payload[0] : payload;
  if (listing?.error) {
    const errCode = Number(listing.error);
    const isPrivate = errCode === 403 || errCode === 401;
    return NextResponse.json(
      { error: isPrivate ? t.redditPrivateOrBlocked : t.redditNotFound },
      { status: isPrivate ? 403 : 404 }
    );
  }

  const post = listing?.data?.children?.[0]?.data;
  if (!post) {
    return NextResponse.json({ error: t.redditNotFound }, { status: 404 });
  }

  const crosspost = post.crosspost_parent_list?.[0];
  const redditVideo =
    post.secure_media?.reddit_video ??
    post.media?.reddit_video ??
    crosspost?.secure_media?.reddit_video ??
    crosspost?.media?.reddit_video;

  console.log("[Reddit Debug][Native Payload Fields]", {
    stage: winningStage,
    hasSecureMedia: Boolean(post.secure_media),
    hasMedia: Boolean(post.media),
    hasCrosspostMedia: Boolean(crosspost?.secure_media || crosspost?.media),
    hasRedditVideo: Boolean(redditVideo),
    hasFallbackUrl: Boolean(redditVideo?.fallback_url?.trim()),
    hasHlsUrl: Boolean(redditVideo?.hls_url?.trim()),
    hasDashUrl: Boolean(redditVideo?.dash_url?.trim()),
  });

  if (!redditVideo?.fallback_url?.trim()) {
    const isRemovedOrDeleted =
      Boolean(post.removed_by_category) ||
      post.title === "[deleted by user]" ||
      (post.author === "[deleted]" && !post.is_video);

    return NextResponse.json(
      { error: isRemovedOrDeleted ? t.redditNotFound : t.redditVideoOnly },
      { status: isRemovedOrDeleted ? 404 : 422 }
    );
  }

  const fallbackVideoUrl = decodeHtmlEntities(redditVideo.fallback_url.trim());
  const rawPreviewThumb =
    post.preview?.images?.[0]?.source?.url ??
    crosspost?.preview?.images?.[0]?.source?.url;
  const rawPostThumb =
    post.thumbnail && /^https?:\/\//i.test(post.thumbnail)
      ? post.thumbnail
      : crosspost?.thumbnail && /^https?:\/\//i.test(crosspost.thumbnail)
        ? crosspost.thumbnail
        : "";
  const thumbnail = decodeHtmlEntities(
    (rawPreviewThumb || rawPostThumb || "").trim()
  );

  const heightLabel = redditVideo.height ? `${redditVideo.height}p` : "HD";
  const resolutionInfo =
    redditVideo.width && redditVideo.height
      ? `${redditVideo.width}×${redditVideo.height} · MP4`
      : "MP4";

  const videoOptions: MediaFormatOption[] = [
    {
      id: `reddit-${post.id || "video"}-mp4`,
      label: `${heightLabel} (MP4)`,
      quality: resolutionInfo,
      size: t.directLabel,
      format: "mp4",
      url: fallbackVideoUrl,
      badge: t.bestBadge,
    },
  ];

  const audioOption = await resolveRedditAudioOption(
    fallbackVideoUrl,
    redditVideo.has_audio,
    lang
  );
  const audioOptions: MediaFormatOption[] = audioOption ? [audioOption] : [];

  const authorLabel =
    post.author && post.author !== "[deleted]"
      ? post.subreddit_name_prefixed
        ? `${post.subreddit_name_prefixed} · u/${post.author}`
        : `u/${post.author}`
      : post.subreddit_name_prefixed;

  const result: MediaResult = {
    id: `reddit-${post.id || Date.now()}`,
    platform: "reddit",
    platformName: "Reddit",
    sourceUrl: url,
    mediaType: "video",
    title: post.title?.trim() || `Reddit ${t.mediaFallbackSuffix}`,
    author: authorLabel,
    thumbnail,
    duration: formatDuration(redditVideo.duration),
    qualityLabel: heightLabel,
    videoOptions,
    audioOptions,
  };

  return NextResponse.json({
    success: true,
    platform: "reddit",
    postId: post.id,
    result,
  });
}

function normalizeRemoteUrl(raw?: string): string {
  if (!raw) return "";
  let cleaned = raw.trim();
  if (!cleaned) return "";
  // Streamable occasionally emits malformed "https:https://..." prefixes
  cleaned = cleaned.replace(/^(?:https?:)+(?=https?:\/\/)/i, "");
  if (cleaned.startsWith("//")) {
    cleaned = `https:${cleaned}`;
  }
  return cleaned;
}

function formatByteSize(bytes?: number): string | undefined {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return undefined;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = bytes / 1024;
  return `${Math.round(kb)} KB`;
}

function extractStreamableShortcode(url: string): string | null {
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split("/").filter(Boolean);
    if (segments.length === 0) return null;
    if (
      segments.length >= 2 &&
      ["e", "o", "s"].includes(segments[0].toLowerCase())
    ) {
      return /^[a-z0-9]{2,20}$/i.test(segments[1]) ? segments[1] : null;
    }
    return /^[a-z0-9]{2,20}$/i.test(segments[0]) ? segments[0] : null;
  } catch {
    return null;
  }
}

function extractVimeoVideoId(url: string): string | null {
  const match = url.match(
    /(?:player\.vimeo\.com\/video\/|vimeo\.com\/(?:channels\/[^/]+\/|groups\/[^/]+\/videos\/|album\/\d+\/video\/|showcase\/\d+\/video\/|video\/)?)(\d{4,15})/i
  );
  return match?.[1] ?? null;
}

async function handleStreamableExtract(url: string, lang: Locale) {
  const t = API_COPY[lang];
  const shortcode = extractStreamableShortcode(url);

  if (!shortcode) {
    return NextResponse.json({ error: t.streamableInvalidUrl }, { status: 400 });
  }

  const endpoint = `https://api.streamable.com/videos/${encodeURIComponent(shortcode)}`;
  const response = await fetch(endpoint, {
    method: "GET",
    headers: {
      Accept: "application/json",
      "User-Agent": BROWSER_USER_AGENT,
    },
    signal: AbortSignal.timeout(STREAMABLE_TIMEOUT_MS),
    cache: "no-store",
  });

  if (response.status === 404) {
    return NextResponse.json({ error: t.streamableNotFound }, { status: 404 });
  }
  if (!response.ok) {
    return NextResponse.json(
      { error: t.streamableUnavailable },
      { status: response.status >= 500 ? 502 : 422 }
    );
  }

  const data = (await response
    .json()
    .catch(() => null)) as StreamableVideoResponse | null;

  if (!data || !data.files) {
    return NextResponse.json({ error: t.streamableNotFound }, { status: 404 });
  }

  const candidates: Array<{ key: string; entry?: StreamableFileEntry }> = [
    { key: "mp4", entry: data.files.mp4 },
    { key: "mp4-mobile", entry: data.files["mp4-mobile"] },
  ];

  const seenUrls = new Set<string>();
  const videoOptions: MediaFormatOption[] = [];

  for (const { key, entry } of candidates) {
    const fileUrl = normalizeRemoteUrl(entry?.url);
    if (!fileUrl || seenUrls.has(fileUrl)) continue;
    seenUrls.add(fileUrl);

    const isMobile = key === "mp4-mobile";
    const heightText = entry?.height ? `${entry.height}p` : isMobile ? "Mobile" : "HD";
    const dimensions =
      entry?.width && entry?.height ? `${entry.width}×${entry.height}` : "MP4";

    videoOptions.push({
      id: `streamable-${shortcode}-${key}`,
      label: `${heightText} (MP4)`,
      quality: dimensions,
      size: formatByteSize(entry?.size) ?? t.directLabel,
      format: "mp4",
      url: fileUrl,
      badge: videoOptions.length === 0 ? t.bestBadge : undefined,
    });
  }

  if (videoOptions.length === 0) {
    return NextResponse.json(
      { error: t.streamableUnavailable },
      { status: 404 }
    );
  }

  const durationSeconds =
    data.files.mp4?.duration || data.files["mp4-mobile"]?.duration;
  const thumbnail = normalizeRemoteUrl(data.thumbnail_url);

  const result: MediaResult = {
    id: `streamable-${shortcode}`,
    platform: "streamable",
    platformName: "Streamable",
    sourceUrl: url,
    mediaType: "video",
    title: data.title?.trim() || `Streamable ${t.mediaFallbackSuffix}`,
    thumbnail,
    duration: formatDuration(durationSeconds),
    qualityLabel: videoOptions[0]?.label,
    videoOptions,
    audioOptions: [],
  };

  return NextResponse.json({
    success: true,
    platform: "streamable",
    shortcode,
    result,
  });
}

async function handleVimeoExtract(url: string, lang: Locale) {
  const t = API_COPY[lang];
  const videoId = extractVimeoVideoId(url);

  if (!videoId) {
    return NextResponse.json({ error: t.vimeoInvalidId }, { status: 400 });
  }

  const configUrl = `https://player.vimeo.com/video/${encodeURIComponent(videoId)}/config`;
  const response = await fetch(configUrl, {
    method: "GET",
    headers: {
      Accept: "application/json",
      "User-Agent": BROWSER_USER_AGENT,
      Referer: "https://vimeo.com/",
    },
    signal: AbortSignal.timeout(VIMEO_TIMEOUT_MS),
    cache: "no-store",
  });

  if (response.status === 401 || response.status === 403) {
    return NextResponse.json({ error: t.vimeoPrivate }, { status: 403 });
  }
  if (response.status === 404) {
    return NextResponse.json({ error: t.vimeoNotFound }, { status: 404 });
  }
  if (!response.ok) {
    return NextResponse.json({ error: t.vimeoUnavailable }, { status: 502 });
  }

  const config = (await response
    .json()
    .catch(() => null)) as VimeoConfigResponse | null;

  if (!config || !config.video) {
    return NextResponse.json({ error: t.vimeoNotFound }, { status: 404 });
  }

  if (
    config.view === 0 ||
    config.request?.password_required ||
    config.video.privacy === "password"
  ) {
    return NextResponse.json({ error: t.vimeoPrivate }, { status: 403 });
  }

  // Pick highest-resolution thumbnail from video.thumbs, or fallback to video.thumbnail_url
  let bestThumb = "";
  if (config.video.thumbs && typeof config.video.thumbs === "object") {
    const sortedThumbs = Object.entries(config.video.thumbs)
      .filter(([, thumbUrl]) => typeof thumbUrl === "string" && thumbUrl.trim().length > 0)
      .sort(([a], [b]) => (Number(b) || 0) - (Number(a) || 0));
    bestThumb = normalizeRemoteUrl(sortedThumbs[0]?.[1]);
  }
  if (!bestThumb && config.video.thumbnail_url) {
    bestThumb = normalizeRemoteUrl(config.video.thumbnail_url);
  }

  // Parse progressive MP4 files sorted by height descending
  const progressive = Array.isArray(config.request?.files?.progressive)
    ? config.request.files.progressive
    : [];

  const seenUrls = new Set<string>();
  const sortedProgressive = [...progressive]
    .filter((item) => Boolean(item?.url?.trim()))
    .sort((a, b) => (b.height || 0) - (a.height || 0));

  const videoOptions: MediaFormatOption[] = [];
  for (const item of sortedProgressive) {
    const streamUrl = normalizeRemoteUrl(item.url);
    if (
      !streamUrl ||
      seenUrls.has(streamUrl) ||
      /\.(m3u8|mpd)(?:\?|$)/i.test(streamUrl)
    ) {
      continue;
    }
    seenUrls.add(streamUrl);

    const qualityLabel =
      item.quality?.trim() || (item.height ? `${item.height}p` : "HD");
    const dimensionText =
      item.width && item.height ? `${item.width}×${item.height} · MP4` : "MP4";

    videoOptions.push({
      id: `vimeo-${videoId}-${qualityLabel}`,
      label: `${qualityLabel} (MP4)`,
      quality: dimensionText,
      size: t.directLabel,
      format: "mp4",
      url: streamUrl,
      badge: videoOptions.length === 0 ? t.bestBadge : undefined,
    });
  }

  if (videoOptions.length === 0) {
    const hasHlsOnly = Boolean(
      config.request?.files?.hls?.cdns &&
        Object.keys(config.request.files.hls.cdns).length > 0
    );
    return NextResponse.json(
      { error: hasHlsOnly ? t.hlsOnlyUnsupported : t.vimeoNoStreams },
      { status: hasHlsOnly ? 422 : 404 }
    );
  }

  const result: MediaResult = {
    id: `vimeo-${videoId}`,
    platform: "vimeo",
    platformName: "Vimeo",
    sourceUrl: url,
    mediaType: "video",
    title: config.video.title?.trim() || `Vimeo ${t.mediaFallbackSuffix}`,
    author: config.video.owner?.name,
    thumbnail: bestThumb,
    duration: formatDuration(config.video.duration),
    qualityLabel: videoOptions[0]?.label,
    videoOptions,
    audioOptions: [],
  };

  return NextResponse.json({
    success: true,
    platform: "vimeo",
    videoId,
    result,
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
  if (/\.(m3u8|mpd)(?:\?|$)/i.test(downloadUrl)) {
    return NextResponse.json({ error: t.hlsOnlyUnsupported }, { status: 422 });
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

function buildRateLimitResponse(
  decision: RateLimitDecision,
  lang: Locale
): NextResponse {
  const t = API_COPY[lang];
  const message =
    decision.scope === "daily"
      ? t.dailyLimitExceeded
      : decision.scope === "rapid_minute"
        ? t.rapidMinuteLimitExceeded
        : t.rateLimitExceeded;

  return NextResponse.json(
    {
      error: message,
      limitScope: decision.scope,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(decision.retryAfterSeconds),
        "X-RateLimit-Limit": String(decision.limitMax),
        "X-RateLimit-Remaining": "0",
      },
    }
  );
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

    const enforceNativeLimit = () => {
      const rate = checkNativeRateLimit(clientIp);
      return rate.allowed ? null : buildRateLimitResponse(rate, lang);
    };

    if (!body || typeof body.url !== "string" || !body.url.trim()) {
      return enforceNativeLimit() ?? NextResponse.json({ error: t.invalidBody }, { status: 400 });
    }

    const rawUrl = body.url.trim();
    if (!isValidHttpUrl(rawUrl)) {
      return enforceNativeLimit() ?? NextResponse.json({ error: t.invalidUrl }, { status: 400 });
    }

    const normalizedUrl = /^https?:\/\//i.test(rawUrl)
      ? rawUrl
      : `https://${rawUrl}`;

    // Explicitly blocked platforms (RuTube, Likee, Pinterest)
    if (isBlockedPlatform(normalizedUrl)) {
      return (
        enforceNativeLimit() ??
        NextResponse.json({ error: t.blockedPlatform }, { status: 400 })
      );
    }

    // Native free Steam API (no daily limit, max 10 req/min anti-spam)
    if (/store\.steampowered\.com\/app\//i.test(normalizedUrl)) {
      const blocked = enforceNativeLimit();
      if (blocked) return blocked;
      return await handleSteamExtract(normalizedUrl, lang);
    }

    const platform = detectPlatform(normalizedUrl);
    if (!platform) {
      return (
        enforceNativeLimit() ??
        NextResponse.json({ error: t.unsupportedPlatform }, { status: 400 })
      );
    }

    // Native free Dailymotion extractor (no daily limit, max 10 req/min anti-spam)
    if (platform.id === "dailymotion") {
      const blocked = enforceNativeLimit();
      if (blocked) return blocked;
      return await handleDailymotionExtract(normalizedUrl, lang);
    }

    // Native free Reddit extractor (no daily limit, max 10 req/min anti-spam)
    if (platform.id === "reddit") {
      const blocked = enforceNativeLimit();
      if (blocked) return blocked;
      return await handleRedditExtract(normalizedUrl, lang);
    }

    // Native free Streamable extractor (no daily limit, max 10 req/min anti-spam)
    if (platform.id === "streamable") {
      const blocked = enforceNativeLimit();
      if (blocked) return blocked;
      return await handleStreamableExtract(normalizedUrl, lang);
    }

    // Native free Vimeo extractor (no daily limit, max 10 req/min anti-spam)
    if (platform.id === "vimeo") {
      const blocked = enforceNativeLimit();
      if (blocked) return blocked;
      return await handleVimeoExtract(normalizedUrl, lang);
    }

    // YouTube 2-step RapidAPI flow (max 2 req/min global + 5 info & 2 download/day with lock rule)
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

        const quota = checkAndConsumeRapidApiQuota(clientIp, "youtube_download");
        if (!quota.allowed) {
          return buildRateLimitResponse(quota, lang);
        }

        return await handleYouTubeDownload(
          normalizedUrl,
          body.format as YouTubeFormat,
          lang
        );
      }

      const quota = checkAndConsumeRapidApiQuota(clientIp, "youtube_info");
      if (!quota.allowed) {
        return buildRateLimitResponse(quota, lang);
      }

      return await handleYouTubeInfo(normalizedUrl, lang);
    }

    // Pre-URL checks for unsupported social media formats before spending quota
    if (platform.id === "instagram" && /\/stories\//i.test(normalizedUrl)) {
      return NextResponse.json({ error: t.instagramVideoOnly }, { status: 422 });
    }
    if (platform.id === "tiktok" && /\/photo\//i.test(normalizedUrl)) {
      return NextResponse.json({ error: t.tiktokVideoOnly }, { status: 422 });
    }

    // Social media RapidAPI flow (Instagram, TikTok, Facebook, X: max 2 req/min global + 3 successful req/day)
    const socialQuota = checkAndConsumeRapidApiQuota(clientIp, "social");
    if (!socialQuota.allowed) {
      return buildRateLimitResponse(socialQuota, lang);
    }

    const socialResponse = await handleSocialFetch(
      normalizedUrl,
      platform.id,
      platform.name,
      lang
    );
    if (socialResponse.status === 200) {
      consumeSocialDailyQuota(clientIp);
    }
    return socialResponse;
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
