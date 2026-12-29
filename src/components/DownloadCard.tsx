"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Clock,
  Download,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Loader2,
  Music,
  Sparkles,
} from "lucide-react";
import { ErrorAlert, type ErrorNotice } from "@/components/ErrorAlert";
import { PlatformIcon } from "@/components/icons/PlatformIcons";
import type { Dictionary, Locale } from "@/lib/i18n";
import {
  YOUTUBE_FORMATS,
  type MediaFormatOption,
  type MediaResult,
  type SteamScreenshotItem,
  type SteamTrailerItem,
  type YouTubeFormat,
} from "@/lib/media";
import { SUPPORTED_PLATFORMS, type PlatformId } from "@/lib/platforms";

type MediaTab = "mp4" | "mp3";
type SteamViewTab = "trailers" | "images";

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

function buildDownloadProxyUrl(
  rawUrl: string,
  title: string,
  optionLabel: string,
  fallbackFormat: "mp4" | "mp3" = "mp4"
): string {
  const slug = `${title}-${optionLabel}`
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 90);

  const extMatch = rawUrl
    .split("?")[0]
    ?.match(/\.(mp4|webm|mp3|m4a|jpe?g|png)$/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : fallbackFormat;
  const filename = `${slug || "savevideohub-media"}.${ext}`;

  return `/api/download?url=${encodeURIComponent(rawUrl)}&filename=${encodeURIComponent(filename)}`;
}

function ThumbnailPoster({
  src,
  alt,
  platform,
  platformName,
  duration,
  qualityLabel,
}: {
  src: string;
  alt: string;
  platform: PlatformId;
  platformName: string;
  duration?: string;
  qualityLabel?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const platformMeta = SUPPORTED_PLATFORMS.find((p) => p.id === platform);

  return (
    <div className="group/thumb relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-[#0B0B14] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]">
      {!imgFailed && src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-500 group-hover/thumb:scale-[1.03]"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-purple-950/60 via-[#0C0C18] to-blue-950/50">
          <PlatformIcon
            platform={platform}
            className={`h-10 w-10 opacity-70 ${platformMeta?.accentClass ?? "text-zinc-300"}`}
          />
        </div>
      )}

      {/* Subtle top & bottom gradient scrims */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/45"
      />

      {/* Top-left Platform Badge */}
      <div
        className={`absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md ${
          platform === "steam"
            ? "border-purple-400/45 bg-purple-950/70 text-purple-100 shadow-[0_0_16px_-2px_rgba(168,85,247,0.55)]"
            : "border-white/15 bg-black/55 text-zinc-100"
        }`}
      >
        <PlatformIcon
          platform={platform}
          className={`h-3 w-3 ${platformMeta?.accentClass ?? "text-white"}`}
        />
        <span>{platformName}</span>
      </div>

      {/* Top-right Quality Label */}
      {qualityLabel && (
        <span className="absolute top-2.5 right-2.5 rounded-md border border-white/15 bg-black/60 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-zinc-100 backdrop-blur-md">
          {qualityLabel}
        </span>
      )}

      {/* Bottom-right Duration Badge */}
      {duration && (
        <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md border border-white/10 bg-black/70 px-2 py-0.5 text-[11px] font-medium text-zinc-200 backdrop-blur-md">
          <Clock className="h-3 w-3 text-zinc-400" aria-hidden="true" />
          <span>{duration}</span>
        </span>
      )}
    </div>
  );
}

function FormatTabSwitcher({
  activeTab,
  onChange,
  layoutGroupId,
  labels,
}: {
  activeTab: MediaTab;
  onChange: (tab: MediaTab) => void;
  layoutGroupId: string;
  labels: Dictionary["downloadCard"];
}) {
  const tabs: Array<{ id: MediaTab; label: string; icon: typeof Film }> = [
    { id: "mp4", label: labels.videoTab, icon: Film },
    { id: "mp3", label: labels.audioTab, icon: Music },
  ];

  return (
    <div
      role="tablist"
      aria-label={labels.tabListAria}
      className="relative inline-flex w-fit items-center rounded-xl border border-white/10 bg-white/[0.03] p-1 backdrop-blur-md"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isSelected = activeTab === tab.id;

        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => onChange(tab.id)}
            className={`relative z-10 inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors duration-200 ${
              isSelected ? "text-white" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {isSelected && (
              <motion.span
                layoutId={layoutGroupId}
                transition={{ type: "spring", stiffness: 400, damping: 32 }}
                className="absolute inset-0 -z-10 rounded-lg border border-purple-400/35 bg-gradient-to-r from-violet-600/40 via-purple-600/35 to-fuchsia-600/35 shadow-[0_0_20px_-4px_rgba(168,85,247,0.55),inset_0_1px_0_0_rgba(255,255,255,0.18)]"
              />
            )}
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function QualityButtonGrid({
  options,
  activeTab,
  labels,
}: {
  options: MediaFormatOption[];
  activeTab: MediaTab;
  labels: Dictionary["downloadCard"];
}) {
  return (
    <AnimatePresence mode="wait">
      {options.length === 0 ? (
        <motion.div
          key={`${activeTab}-empty`}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
          className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs text-zinc-400"
        >
          {activeTab === "mp3" ? labels.noAudioMessage : labels.noVideoMessage}
        </motion.div>
      ) : (
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
        >
          {options.map((option) => {
            const isProxyDownload = option.url.startsWith("/api/download?");
            return (
            <motion.a
              key={option.id}
              href={option.url}
              target={isProxyDownload ? undefined : "_blank"}
              rel={isProxyDownload ? undefined : "noopener noreferrer"}
              download={isProxyDownload ? true : undefined}
              whileHover={{ scale: 1.03, y: -1 }}
              whileTap={{ scale: 0.98 }}
              className="group/btn relative flex flex-col justify-between overflow-hidden rounded-xl border border-white/10 bg-white/[0.045] px-3.5 py-2.5 text-left transition-all duration-200 hover:border-purple-400/50 hover:bg-purple-500/[0.14] hover:shadow-[0_0_24px_-4px_rgba(168,85,247,0.55),inset_0_1px_0_0_rgba(255,255,255,0.16)]"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-white">
                  {option.format === "mp3" && (
                    <Music className="h-3.5 w-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
                  )}
                  <span>{option.label}</span>
                </span>
                {option.badge ? (
                  <span className="rounded-full border border-purple-400/35 bg-purple-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-purple-200">
                    {option.badge}
                  </span>
                ) : option.format === "mp3" ? (
                  <Music
                    className="h-3.5 w-3.5 text-cyan-300 transition-transform duration-200 group-hover/btn:scale-110"
                    aria-hidden="true"
                  />
                ) : (
                  <Download
                    className="h-3.5 w-3.5 text-zinc-400 transition-transform duration-200 group-hover/btn:translate-y-0.5 group-hover/btn:text-purple-200"
                    aria-hidden="true"
                  />
                )}
              </div>

              <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span className="truncate">{option.quality}</span>
                <span className="shrink-0 font-medium text-zinc-300">{option.size}</span>
              </div>
            </motion.a>
            );
          })}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function YouTubeQualityGrid({
  sourceUrl,
  lang,
  dict,
}: {
  sourceUrl: string;
  lang: Locale;
  dict: Dictionary;
}) {
  const [loadingFormat, setLoadingFormat] = useState<YouTubeFormat | null>(null);
  const [resolvedUrls, setResolvedUrls] = useState<
    Partial<Record<YouTubeFormat, string>>
  >({});
  const [errorNotice, setErrorNotice] = useState<ErrorNotice | null>(null);
  const errorSeqRef = useRef(0);

  const ytLabels = dict.downloadCard.youtube;

  const handleSelectFormat = async (format: YouTubeFormat) => {
    if (loadingFormat) return;
    setErrorNotice(null);
    setLoadingFormat(format);

    try {
      const response = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: sourceUrl, format, lang }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        download_url?: string;
        error?: string;
      };

      if (!response.ok || !data.download_url) {
        errorSeqRef.current += 1;
        setErrorNotice({
          id: errorSeqRef.current,
          message: data.error || ytLabels.downloadError,
          variant: response.status === 429 ? "info" : "error",
          title:
            response.status === 429
              ? dict.hero.errors.limitNoticeTitle
              : undefined,
        });
        return;
      }

      const directUrl = data.download_url;
      setResolvedUrls((prev) => ({ ...prev, [format]: directUrl }));
      window.open(directUrl, "_blank", "noopener,noreferrer");
    } catch {
      errorSeqRef.current += 1;
      setErrorNotice({
        id: errorSeqRef.current,
        message: ytLabels.downloadError,
      });
    } finally {
      setLoadingFormat(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {YOUTUBE_FORMATS.map((format) => {
          const meta = ytLabels.formats[format];
          const isLoading = loadingFormat === format;
          const resolvedUrl = resolvedUrls[format];
          const isMp3 = format === "mp3";

          if (resolvedUrl) {
            return (
              <motion.a
                key={format}
                href={resolvedUrl}
                target="_blank"
                rel="noopener noreferrer"
                whileHover={{ scale: 1.03, y: -1 }}
                whileTap={{ scale: 0.98 }}
                className="group/btn relative flex flex-col justify-between overflow-hidden rounded-xl border border-emerald-400/50 bg-emerald-500/[0.14] px-3.5 py-2.5 text-left shadow-[0_0_24px_-4px_rgba(16,185,129,0.45),inset_0_1px_0_0_rgba(255,255,255,0.16)] transition-all duration-200 hover:border-emerald-300/70 hover:bg-emerald-500/[0.22]"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-display text-sm font-bold text-white">
                    {meta.label}
                  </span>
                  <ExternalLink
                    className="h-3.5 w-3.5 shrink-0 text-emerald-300"
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate font-medium text-emerald-200">
                    {ytLabels.readyLabel}
                  </span>
                  <span className="shrink-0 text-emerald-300/80">{meta.quality}</span>
                </div>
              </motion.a>
            );
          }

          return (
            <motion.button
              key={format}
              type="button"
              disabled={Boolean(loadingFormat)}
              onClick={() => void handleSelectFormat(format)}
              whileHover={{ scale: loadingFormat ? 1 : 1.03, y: loadingFormat ? 0 : -1 }}
              whileTap={{ scale: loadingFormat ? 1 : 0.98 }}
              className={`group/btn relative flex flex-col justify-between overflow-hidden rounded-xl border px-3.5 py-2.5 text-left transition-all duration-200 disabled:cursor-wait disabled:opacity-70 ${
                isMp3
                  ? "border-cyan-400/30 bg-cyan-500/[0.08] hover:border-cyan-300/60 hover:bg-cyan-500/[0.16] hover:shadow-[0_0_24px_-4px_rgba(6,182,212,0.5)]"
                  : "border-white/10 bg-white/[0.045] hover:border-purple-400/50 hover:bg-purple-500/[0.14] hover:shadow-[0_0_24px_-4px_rgba(168,85,247,0.55),inset_0_1px_0_0_rgba(255,255,255,0.16)]"
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-display text-sm font-bold text-white">
                  {meta.label}
                </span>
                {isLoading ? (
                  <Loader2
                    className="h-3.5 w-3.5 shrink-0 animate-spin text-purple-300"
                    aria-hidden="true"
                  />
                ) : meta.badge ? (
                  <span
                    className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${
                      isMp3
                        ? "border-cyan-400/40 bg-cyan-500/20 text-cyan-200"
                        : "border-purple-400/35 bg-purple-500/20 text-purple-200"
                    }`}
                  >
                    {meta.badge}
                  </span>
                ) : (
                  <Download
                    className="h-3.5 w-3.5 text-zinc-400 transition-transform duration-200 group-hover/btn:translate-y-0.5 group-hover/btn:text-purple-200"
                    aria-hidden="true"
                  />
                )}
              </div>

              <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span className="truncate">
                  {isLoading ? ytLabels.preparingLabel : meta.quality}
                </span>
                {!isLoading && (
                  <span className="shrink-0 font-medium text-zinc-300">
                    {isMp3 ? (
                      <Music className="h-3 w-3 text-cyan-300" aria-hidden="true" />
                    ) : (
                      ytLabels.clickHint
                    )}
                  </span>
                )}
              </div>
            </motion.button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {errorNotice && (
          <ErrorAlert
            key={errorNotice.id}
            error={errorNotice}
            dismissAriaLabel={dict.hero.errors.dismissErrorAria}
            onDismiss={() => setErrorNotice(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function SteamTrailerCard({
  gameTitle,
  trailer,
  index,
  steamLabel,
  labels,
}: {
  gameTitle: string;
  trailer: SteamTrailerItem;
  index: number;
  steamLabel: string;
  labels: Dictionary["downloadCard"];
}) {
  const [activeTab, setActiveTab] = useState<MediaTab>("mp4");
  const rawOptions =
    activeTab === "mp4" ? trailer.videoOptions : trailer.audioOptions;
  const currentOptions = rawOptions.map((option) => ({
    ...option,
    url: buildDownloadProxyUrl(
      option.url,
      `${gameTitle}-${trailer.title}`,
      option.label,
      option.format
    ),
  }));

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.45,
        delay: index * 0.05,
        ease: EASE_OUT_EXPO,
      }}
      className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-left backdrop-blur-2xl shadow-[0_20px_60px_-15px_rgba(0,0,0,0.8),inset_0_1px_0_0_rgba(255,255,255,0.08)] transition-colors duration-300 hover:border-purple-400/30"
    >
      <div className="space-y-3.5">
        <ThumbnailPoster
          src={trailer.thumbnail}
          alt={trailer.title}
          platform="steam"
          platformName={steamLabel}
          duration={trailer.duration}
          qualityLabel={trailer.qualityLabel}
        />

        <h3 className="line-clamp-2 font-display text-sm font-semibold leading-snug text-white sm:text-[15px]">
          {trailer.title}
        </h3>
      </div>

      <div className="space-y-3">
        <FormatTabSwitcher
          activeTab={activeTab}
          onChange={setActiveTab}
          layoutGroupId={`steam-trailer-tab-${trailer.id}`}
          labels={labels}
        />

        <QualityButtonGrid
          options={currentOptions}
          activeTab={activeTab}
          labels={labels}
        />
      </div>
    </motion.article>
  );
}

function SteamImagesGallery({
  gameTitle,
  headerImage,
  screenshots,
  steamLabel,
  labels,
}: {
  gameTitle: string;
  headerImage?: string;
  screenshots: SteamScreenshotItem[];
  steamLabel: string;
  labels: Dictionary["downloadCard"];
}) {
  if (!headerImage && screenshots.length === 0) {
    return (
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-6 text-center text-sm text-zinc-400">
        {labels.noImagesMessage}
      </div>
    );
  }

  return (
    <motion.div
      key="steam-images-gallery"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
      className="space-y-4"
    >
      {/* Featured Cover Art Card */}
      {headerImage && (
        <div className="flex flex-col gap-4 rounded-2xl border border-purple-400/25 bg-white/[0.04] p-4 backdrop-blur-2xl shadow-[0_20px_60px_-15px_rgba(0,0,0,0.8),inset_0_1px_0_0_rgba(255,255,255,0.1)] sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full shrink-0 sm:w-64">
            <ThumbnailPoster
              src={headerImage}
              alt={`${gameTitle} — ${labels.coverImageTitle}`}
              platform="steam"
              platformName={steamLabel}
              qualityLabel={labels.coverImageBadge}
            />
          </div>

          <div className="flex flex-1 flex-col items-start justify-between gap-3">
            <div>
              <span className="inline-block rounded-full border border-purple-400/35 bg-purple-500/15 px-2.5 py-0.5 text-[11px] font-medium text-purple-200">
                {labels.coverImageBadge}
              </span>
              <h3 className="mt-2 font-display text-base font-bold text-white">
                {labels.coverImageTitle}
              </h3>
              <p className="mt-1 text-xs text-zinc-400">{gameTitle}</p>
            </div>

            <motion.a
              href={headerImage}
              target="_blank"
              rel="noopener noreferrer"
              whileHover={{ scale: 1.025 }}
              whileTap={{ scale: 0.975 }}
              className="inline-flex items-center gap-2 rounded-xl border border-purple-400/45 bg-gradient-to-r from-violet-600/80 to-purple-600/80 px-4 py-2 text-xs font-semibold text-white shadow-[0_0_24px_-4px_rgba(168,85,247,0.6),inset_0_1px_0_0_rgba(255,255,255,0.2)] transition-shadow hover:shadow-[0_0_30px_-2px_rgba(192,132,252,0.8)]"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{labels.openDownloadBtn}</span>
            </motion.a>
          </div>
        </div>
      )}

      {/* 1080p Screenshots Grid */}
      {screenshots.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {screenshots.map((shot, idx) => (
            <motion.article
              key={shot.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.35,
                delay: Math.min(idx * 0.04, 0.25),
                ease: EASE_OUT_EXPO,
              }}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 backdrop-blur-2xl shadow-[0_18px_50px_-15px_rgba(0,0,0,0.75),inset_0_1px_0_0_rgba(255,255,255,0.08)] transition-colors hover:border-purple-400/35"
            >
              <ThumbnailPoster
                src={shot.thumbnail}
                alt={`${gameTitle} — ${labels.screenshotTitle} ${idx + 1}`}
                platform="steam"
                platformName={steamLabel}
                qualityLabel={labels.screenshotBadge}
              />

              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="font-display text-xs font-semibold text-zinc-200">
                  {labels.screenshotTitle} #{String(idx + 1).padStart(2, "0")}
                </span>

                <motion.a
                  href={shot.full}
                  target="_blank"
                  rel="noopener noreferrer"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:border-purple-400/50 hover:bg-purple-500/20"
                >
                  <ExternalLink className="h-3 w-3 text-purple-300" aria-hidden="true" />
                  <span>{labels.openDownloadBtn}</span>
                </motion.a>
              </div>
            </motion.article>
          ))}
        </div>
      )}
    </motion.div>
  );
}

export function DownloadCard({
  result,
  lang,
  dict,
}: {
  result: MediaResult;
  lang: Locale;
  dict: Dictionary;
}) {
  const [activeTab, setActiveTab] = useState<MediaTab>("mp4");
  const trailers = result.trailers ?? [];
  const screenshots = result.screenshots ?? [];
  const hasSteamMediaSuite =
    result.platform === "steam" &&
    (trailers.length > 0 || Boolean(result.headerImage) || screenshots.length > 0);

  const [steamView, setSteamView] = useState<SteamViewTab>(
    trailers.length > 0 || Boolean(result.steamNotice) ? "trailers" : "images"
  );

  const labels = dict.downloadCard;

  if (hasSteamMediaSuite) {
    const imagesCount = (result.headerImage ? 1 : 0) + screenshots.length;

    return (
      <motion.section
        initial={{ opacity: 0, y: 20, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -10, scale: 0.985 }}
        transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
        className="mt-8 w-full max-w-4xl text-left"
        aria-label={labels.steamSectionAria}
      >
        {/* Steam Game Header Bar + Media View Tabs */}
        <div className="mb-4 flex flex-col justify-between gap-4 rounded-2xl border border-purple-400/25 bg-purple-500/[0.08] px-5 py-4 backdrop-blur-2xl shadow-[0_0_40px_-12px_rgba(168,85,247,0.4),inset_0_1px_0_0_rgba(255,255,255,0.12)] lg:flex-row lg:items-center">
          <div className="flex items-center gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-purple-400/40 bg-purple-500/20 text-purple-200 shadow-[0_0_20px_-4px_rgba(168,85,247,0.6)]">
              <PlatformIcon platform="steam" className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-white sm:text-lg">
                {result.title}
              </h2>
              {result.author && (
                <p className="text-xs text-purple-200/75">{result.author}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Steam Trailers vs Images/Cover Switcher */}
            <div
              role="tablist"
              aria-label={labels.steamMediaModeAria}
              className="relative inline-flex items-center rounded-xl border border-white/15 bg-black/30 p-1 backdrop-blur-md"
            >
              <button
                type="button"
                role="tab"
                aria-selected={steamView === "trailers"}
                onClick={() => setSteamView("trailers")}
                className={`relative z-10 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  steamView === "trailers"
                    ? "text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {steamView === "trailers" && (
                  <motion.span
                    layoutId={`steam-view-${result.id}`}
                    transition={{ type: "spring", stiffness: 400, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-lg border border-purple-400/40 bg-gradient-to-r from-violet-600/60 to-purple-600/60 shadow-[0_0_18px_-4px_rgba(168,85,247,0.6)]"
                  />
                )}
                <Film className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {labels.steamTrailersTab} ({trailers.length})
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={steamView === "images"}
                onClick={() => setSteamView("images")}
                className={`relative z-10 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  steamView === "images"
                    ? "text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {steamView === "images" && (
                  <motion.span
                    layoutId={`steam-view-${result.id}`}
                    transition={{ type: "spring", stiffness: 400, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-lg border border-purple-400/40 bg-gradient-to-r from-violet-600/60 to-purple-600/60 shadow-[0_0_18px_-4px_rgba(168,85,247,0.6)]"
                  />
                )}
                <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {labels.steamImagesTab} ({imagesCount})
                </span>
              </button>
            </div>

            {trailers.length > 0 && (
              <span className="hidden items-center gap-1.5 rounded-full border border-purple-300/30 bg-purple-500/15 px-3 py-1 text-xs font-medium text-purple-100 sm:inline-flex">
                <Sparkles className="h-3.5 w-3.5 text-purple-300" aria-hidden="true" />
                <span>
                  {trailers.length} {labels.trailersFoundSuffix}
                </span>
              </span>
            )}
          </div>
        </div>

        {/* Steam Tab Content */}
        <AnimatePresence mode="wait">
          {steamView === "trailers" ? (
            trailers.length > 0 ? (
              <motion.div
                key="steam-trailers-grid"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
                className="grid grid-cols-1 gap-4 md:grid-cols-2"
              >
                {trailers.map((trailer, idx) => (
                  <SteamTrailerCard
                    key={trailer.id}
                    gameTitle={result.title}
                    trailer={trailer}
                    index={idx}
                    steamLabel={dict.platforms.steam}
                    labels={labels}
                  />
                ))}
              </motion.div>
            ) : (
              <motion.div
                key="steam-no-trailers"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="rounded-2xl border border-amber-400/25 bg-amber-500/[0.08] px-5 py-6 text-center text-sm text-amber-100 backdrop-blur-xl"
              >
                {result.steamNotice ?? labels.noTrailersMessage}
              </motion.div>
            )
          ) : (
            <SteamImagesGallery
              gameTitle={result.title}
              headerImage={result.headerImage}
              screenshots={screenshots}
              steamLabel={dict.platforms.steam}
              labels={labels}
            />
          )}
        </AnimatePresence>
      </motion.section>
    );
  }

  const isYouTube = result.platform === "youtube" && Boolean(result.sourceUrl);
  const rawOptions =
    activeTab === "mp4" ? result.videoOptions : result.audioOptions;
  const shouldProxyDownload =
    result.platform === "tiktok" ||
    result.platform === "streamable" ||
    result.platform === "facebook" ||
    result.platform === "instagram" ||
    result.platform === "x" ||
    result.platform === "dailymotion" ||
    result.platform === "vimeo" ||
    result.platform === "reddit";
  const mapProxyOptions = (options: MediaFormatOption[]) =>
    options.map((option) => ({
      ...option,
      url: buildDownloadProxyUrl(
        option.url,
        result.title,
        option.label,
        option.format
      ),
    }));
  const currentOptions = shouldProxyDownload
    ? mapProxyOptions(rawOptions)
    : rawOptions;

  return (
    <motion.section
      initial={{ opacity: 0, y: 20, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.985 }}
      transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
      className="mt-8 w-full max-w-3xl text-left"
      aria-label={labels.downloadSectionAria}
    >
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-2xl shadow-[0_24px_80px_-15px_rgba(0,0,0,0.85),inset_0_1px_0_0_rgba(255,255,255,0.1)] sm:p-5">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-stretch">
          {/* Left 16:9 Thumbnail */}
          <div className="w-full shrink-0 sm:w-64 lg:w-72">
            <ThumbnailPoster
              src={result.thumbnail}
              alt={result.title}
              platform={result.platform}
              platformName={dict.platforms[result.platform]}
              duration={result.duration}
              qualityLabel={result.qualityLabel}
            />
          </div>

          {/* Right Title + Quality Selector */}
          <div className="flex min-w-0 flex-1 flex-col justify-between gap-4">
            <div>
              <h2 className="line-clamp-2 font-display text-base font-bold leading-snug text-white sm:text-lg">
                {result.title}
              </h2>
              {result.author && (
                <p className="mt-1 text-xs font-medium text-zinc-400">
                  {result.author}
                </p>
              )}
            </div>

            {isYouTube && result.sourceUrl ? (
              <YouTubeQualityGrid
                sourceUrl={result.sourceUrl}
                lang={lang}
                dict={dict}
              />
            ) : result.platform === "reddit" ? (
              <div className="space-y-3">
                <QualityButtonGrid
                  options={mapProxyOptions([
                    ...result.videoOptions,
                    ...result.audioOptions,
                  ])}
                  activeTab="mp4"
                  labels={labels}
                />
                {result.audioOptions.length > 0 && (
                  <p className="text-[11px] text-zinc-400">
                    {labels.redditSeparateStreamsNote}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {result.audioOptions.length > 0 && (
                  <FormatTabSwitcher
                    activeTab={activeTab}
                    onChange={setActiveTab}
                    layoutGroupId={`download-tab-${result.id}`}
                    labels={labels}
                  />
                )}

                <QualityButtonGrid
                  options={currentOptions}
                  activeTab={activeTab}
                  labels={labels}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.section>
  );
}
