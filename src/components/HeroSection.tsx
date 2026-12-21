"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  ClipboardPaste,
  Image as ImageIcon,
  Link2,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import { DownloadCard } from "@/components/DownloadCard";
import { ErrorAlert, type ErrorNotice } from "@/components/ErrorAlert";
import {
  HistoryDrawer,
  MAX_HISTORY_ITEMS,
  getHistoryServerSnapshot,
  getHistorySnapshot,
  persistHistoryToStorage,
  subscribeToHistory,
  type DownloadHistoryItem,
} from "@/components/HistoryDrawer";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { YouTubeThumbnailCard } from "@/components/YouTubeThumbnailCard";
import { PlatformIcon } from "@/components/icons/PlatformIcons";
import type { Dictionary, Locale } from "@/lib/i18n";
import { isValidHttpUrl, type MediaResult } from "@/lib/media";
import {
  SUPPORTED_PLATFORMS,
  detectPlatform,
  isBlockedPlatform,
  type PlatformId,
  type PlatformInfo,
} from "@/lib/platforms";
import { extractYouTubeVideoId } from "@/lib/youtubeThumbnail";

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.09,
      delayChildren: 0.08,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.65,
      ease: EASE_OUT_EXPO,
    },
  },
};

interface ExtractApiResponse {
  success?: boolean;
  result?: MediaResult;
  error?: string;
}

export interface HeroOverrides {
  badgeText?: string;
  headingPrefix?: string;
  headingHighlight?: string;
  description?: string;
  inputPlaceholder?: string;
  featuredPlatformId?: PlatformId;
  initialToolMode?: "extract" | "youtube_thumbnail";
  compact?: boolean;
}

export function HeroSection({
  lang,
  dict,
  overrides,
}: {
  lang: Locale;
  dict: Dictionary;
  overrides?: HeroOverrides;
}) {
  const [url, setUrl] = useState("");
  const [toolMode, setToolMode] = useState<"extract" | "youtube_thumbnail">(
    overrides?.initialToolMode ?? "extract"
  );
  const [selectedPlatformId, setSelectedPlatformId] =
    useState<PlatformId | null>(overrides?.featuredPlatformId ?? null);
  const [isFocused, setIsFocused] = useState(false);
  const [pasteStatus, setPasteStatus] = useState<"idle" | "copied">("idle");
  const [isFetching, setIsFetching] = useState(false);
  const [errorNotice, setErrorNotice] = useState<ErrorNotice | null>(null);
  const [result, setResult] = useState<MediaResult | null>(null);
  const [thumbnailVideoId, setThumbnailVideoId] = useState<string | null>(null);
  const history = useSyncExternalStore(
    subscribeToHistory,
    getHistorySnapshot,
    getHistoryServerSnapshot
  );

  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const detectedPlatform = useMemo(() => detectPlatform(url), [url]);

  const selectedPlatform = useMemo(
    () =>
      selectedPlatformId
        ? SUPPORTED_PLATFORMS.find((p) => p.id === selectedPlatformId) ?? null
        : null,
    [selectedPlatformId]
  );

  const activeVisualPlatform = detectedPlatform ?? selectedPlatform;

  const badgeText = overrides?.badgeText ?? dict.hero.badgeText;
  const headingPrefix = overrides?.headingPrefix ?? dict.hero.headingPrefix;
  const headingHighlight =
    overrides?.headingHighlight ?? dict.hero.headingHighlight;
  const description = overrides?.description ?? dict.hero.description;
  const inputPlaceholder =
    toolMode === "youtube_thumbnail"
      ? dict.thumbnailTool.inputPlaceholder
      : selectedPlatform?.placeholderHint ??
        overrides?.inputPlaceholder ??
        dict.hero.inputPlaceholder;
  const featuredPlatformId = overrides?.featuredPlatformId;
  const isCompact = Boolean(overrides?.compact);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const triggerError = useCallback(
    (
      message: string,
      variant: "error" | "info" = "error",
      title?: string
    ) => {
      setErrorNotice({ id: Date.now(), message, variant, title });
    },
    []
  );

  const addHistoryEntry = useCallback(
    (submittedUrl: string, media: MediaResult) => {
      const entry: DownloadHistoryItem = {
        id: `${media.platform}-${Date.now()}`,
        url: submittedUrl,
        title: media.title,
        platform: media.platform,
        thumbnail: media.thumbnail || media.headerImage || "",
        savedAt: Date.now(),
      };

      const current = getHistorySnapshot();
      const deduped = current.filter((item) => item.url !== submittedUrl);
      persistHistoryToStorage([entry, ...deduped].slice(0, MAX_HISTORY_ITEMS));
    },
    []
  );

  const runExtract = useCallback(
    async (rawTargetUrl: string) => {
      const trimmed = rawTargetUrl.trim();

      if (!trimmed) {
        triggerError(dict.hero.errors.emptyUrl);
        inputRef.current?.focus();
        return;
      }

      if (!isValidHttpUrl(trimmed)) {
        triggerError(dict.hero.errors.invalidUrl);
        inputRef.current?.focus();
        return;
      }

      if (isBlockedPlatform(trimmed)) {
        triggerError(dict.hero.errors.blockedPlatform);
        inputRef.current?.focus();
        return;
      }

      if (!detectPlatform(trimmed)) {
        triggerError(dict.hero.errors.unsupportedPlatform);
        inputRef.current?.focus();
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setErrorNotice(null);
      setResult(null);
      setThumbnailVideoId(null);
      setIsFetching(true);

      try {
        const response = await fetch("/api/extract", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ url: trimmed, lang }),
          signal: controller.signal,
        });

        const data = (await response.json().catch(() => ({}))) as ExtractApiResponse;

        if (!response.ok || !data.result) {
          if (response.status === 429) {
            triggerError(
              data.error || dict.hero.errors.genericFetchError,
              "info",
              dict.hero.errors.limitNoticeTitle
            );
          } else {
            triggerError(data.error || dict.hero.errors.genericFetchError);
          }
          return;
        }

        setResult(data.result);
        addHistoryEntry(trimmed, data.result);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
        triggerError(dict.hero.errors.networkError);
      } finally {
        if (!controller.signal.aborted) {
          setIsFetching(false);
        }
      }
    },
    [
      addHistoryEntry,
      dict.hero.errors.blockedPlatform,
      dict.hero.errors.emptyUrl,
      dict.hero.errors.genericFetchError,
      dict.hero.errors.invalidUrl,
      dict.hero.errors.limitNoticeTitle,
      dict.hero.errors.networkError,
      dict.hero.errors.unsupportedPlatform,
      lang,
      triggerError,
    ]
  );

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const pasted = text?.trim();
      if (pasted) {
        setUrl(pasted);
        setPasteStatus("copied");
        setErrorNotice(null);
        inputRef.current?.focus();
        setTimeout(() => setPasteStatus("idle"), 1800);
      } else {
        triggerError(dict.hero.errors.clipboardEmpty);
        inputRef.current?.focus();
      }
    } catch {
      triggerError(dict.hero.errors.clipboardDenied);
      inputRef.current?.focus();
    }
  };

  const handleClear = () => {
    abortRef.current?.abort();
    setIsFetching(false);
    setUrl("");
    setErrorNotice(null);
    setResult(null);
    setThumbnailVideoId(null);
    inputRef.current?.focus();
  };

  const handleSelectPlatform = (platform: PlatformInfo) => {
    setToolMode("extract");
    setSelectedPlatformId(platform.id);
    setUrl("");
    setThumbnailVideoId(null);
    setErrorNotice(null);
    inputRef.current?.focus();
  };

  const handleSelectThumbnailTool = () => {
    abortRef.current?.abort();
    setIsFetching(false);
    setToolMode("youtube_thumbnail");
    setSelectedPlatformId(null);
    setUrl("");
    setResult(null);
    setThumbnailVideoId(null);
    setErrorNotice(null);
    inputRef.current?.focus();
  };

  const handleRefetchFromHistory = (historyUrl: string) => {
    setToolMode("extract");
    setThumbnailVideoId(null);
    setUrl(historyUrl);
    setErrorNotice(null);
    inputRef.current?.focus();
    void runExtract(historyUrl);
  };

  const handleDeleteHistoryItem = (id: string) => {
    const current = getHistorySnapshot();
    persistHistoryToStorage(current.filter((item) => item.id !== id));
  };

  const handleClearAllHistory = () => {
    persistHistoryToStorage([]);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (toolMode === "youtube_thumbnail") {
      const trimmed = url.trim();
      if (!trimmed) {
        triggerError(dict.hero.errors.emptyUrl);
        inputRef.current?.focus();
        return;
      }
      const videoId = extractYouTubeVideoId(trimmed);
      if (!videoId) {
        triggerError(dict.thumbnailTool.invalidUrlError);
        inputRef.current?.focus();
        return;
      }
      setErrorNotice(null);
      setResult(null);
      setThumbnailVideoId(videoId);
      return;
    }
    void runExtract(url);
  };

  return (
    <section
      className={
        isCompact
          ? "relative mx-auto flex w-full max-w-4xl flex-col items-center px-5 pt-6 pb-8 text-center sm:px-8"
          : "relative mx-auto flex w-full max-w-5xl flex-col items-center px-5 pt-20 pb-14 text-center sm:px-8 sm:pt-28 sm:pb-20"
      }
    >
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="flex w-full flex-col items-center"
      >
        {/* Eyebrow Pill */}
        <motion.div variants={itemVariants} className={isCompact ? "mb-3" : "mb-6"}>
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.035] px-3.5 py-1.5 text-xs font-medium text-zinc-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] backdrop-blur-md">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-purple-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-purple-400" />
            </span>
            <span>{badgeText}</span>
          </div>
        </motion.div>

        {isCompact ? (
          <motion.p
            variants={itemVariants}
            className="max-w-xl font-display text-lg font-semibold text-white sm:text-xl"
          >
            {description}
          </motion.p>
        ) : (
          <>
            {/* Main Hero Headline */}
            <motion.h1
              variants={itemVariants}
              className="max-w-4xl font-display text-4xl font-extrabold tracking-[-0.035em] text-white sm:text-6xl sm:leading-[1.08] lg:text-[64px]"
            >
              {headingPrefix}{" "}
              <span className="bg-gradient-to-r from-purple-300 via-fuchsia-200 to-sky-300 bg-clip-text text-transparent">
                {headingHighlight}
              </span>
            </motion.h1>

            {/* Single-line Reassuring Description */}
            <motion.p
              variants={itemVariants}
              className="mt-5 max-w-2xl text-balance text-sm leading-relaxed text-zinc-400 sm:text-base sm:leading-7"
            >
              {description}
            </motion.p>
          </>
        )}

        {/* Glassmorphic URL Input Box */}
        <motion.form
          variants={itemVariants}
          onSubmit={handleSubmit}
          noValidate
          className={`relative w-full max-w-3xl ${isCompact ? "mt-5" : "mt-10"}`}
        >
          {/* Ambient Focus & Platform Glow */}
          <div
            aria-hidden="true"
            style={{
              background:
                errorNotice && errorNotice.variant !== "info"
                  ? "radial-gradient(60% 110% at 50% 50%, rgba(244, 63, 94, 0.34), rgba(168, 85, 247, 0.14), transparent 75%)"
                  : toolMode === "youtube_thumbnail"
                    ? "radial-gradient(60% 110% at 50% 50%, rgba(248, 113, 113, 0.34), rgba(139, 92, 246, 0.22), transparent 75%)"
                    : activeVisualPlatform
                      ? `radial-gradient(60% 110% at 50% 50%, ${activeVisualPlatform.glowColor}, rgba(139, 92, 246, 0.22), transparent 75%)`
                      : "radial-gradient(60% 110% at 50% 50%, rgba(168, 85, 247, 0.34), rgba(59, 130, 246, 0.22), transparent 75%)",
            }}
            className={`pointer-events-none absolute -inset-2.5 -z-10 rounded-3xl blur-2xl transition-all duration-500 ${
              isFocused || activeVisualPlatform || toolMode === "youtube_thumbnail" || errorNotice
                ? "scale-100 opacity-100"
                : "scale-95 opacity-25"
            }`}
          />

          {/* Main Input Container */}
          <div
            className={`relative flex flex-col gap-2 rounded-2xl border p-2 backdrop-blur-2xl transition-all duration-300 sm:flex-row sm:items-center sm:gap-2.5 sm:p-2.5 ${
              errorNotice && errorNotice.variant !== "info"
                ? "border-rose-400/45 bg-white/[0.05] shadow-[0_0_40px_-10px_rgba(244,63,94,0.45),0_20px_60px_-15px_rgba(0,0,0,0.85),inset_0_1px_0_0_rgba(255,255,255,0.12)]"
                : errorNotice?.variant === "info"
                  ? "border-violet-400/45 bg-white/[0.05] shadow-[0_0_40px_-10px_rgba(139,92,246,0.42),0_20px_60px_-15px_rgba(0,0,0,0.85),inset_0_1px_0_0_rgba(255,255,255,0.12)]"
                  : isFocused
                    ? "border-white/25 bg-white/[0.06] shadow-[0_0_48px_-10px_rgba(168,85,247,0.45),0_20px_70px_-15px_rgba(0,0,0,0.85),inset_0_1px_0_0_rgba(255,255,255,0.16)]"
                    : "border-white/10 bg-white/[0.04] shadow-[0_20px_60px_-15px_rgba(0,0,0,0.8),inset_0_1px_0_0_rgba(255,255,255,0.08)] hover:border-white/15"
            }`}
          >
            {/* Left Platform Auto-Detect Icon + Input Field */}
            <div className="flex min-w-0 flex-1 items-center gap-3 pl-2 sm:pl-2.5">
              <div
                className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors duration-300 ${
                  activeVisualPlatform
                    ? activeVisualPlatform.featured
                      ? "border-purple-400/40 bg-purple-500/15 shadow-[0_0_18px_-3px_rgba(168,85,247,0.5)]"
                      : "border-white/15 bg-white/[0.08]"
                    : "border-white/10 bg-white/[0.04]"
                }`}
                title={
                  detectedPlatform
                    ? `${dict.hero.detectedPlatformPrefix} ${dict.platforms[detectedPlatform.id]}`
                    : dict.hero.waitingLinkTitle
                }
              >
                <AnimatePresence mode="wait">
                  {toolMode === "youtube_thumbnail" ? (
                    <motion.span
                      key="youtube-thumb-icon"
                      initial={{ opacity: 0, scale: 0.7, rotate: -8 }}
                      animate={{ opacity: 1, scale: 1, rotate: 0 }}
                      exit={{ opacity: 0, scale: 0.7, rotate: 8 }}
                      transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                      className="flex items-center justify-center text-red-400"
                    >
                      <ImageIcon className="h-[18px] w-[18px]" />
                    </motion.span>
                  ) : activeVisualPlatform ? (
                    <motion.span
                      key={activeVisualPlatform.id}
                      initial={{ opacity: 0, scale: 0.7, rotate: -8 }}
                      animate={{ opacity: 1, scale: 1, rotate: 0 }}
                      exit={{ opacity: 0, scale: 0.7, rotate: 8 }}
                      transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                      className={`flex items-center justify-center ${activeVisualPlatform.accentClass}`}
                    >
                      <PlatformIcon
                        platform={activeVisualPlatform.id}
                        className="h-[18px] w-[18px]"
                      />
                    </motion.span>
                  ) : (
                    <motion.span
                      key="default-link"
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.8 }}
                      transition={{ duration: 0.2 }}
                      className="flex items-center justify-center text-zinc-400"
                    >
                      <Link2 className="h-[18px] w-[18px]" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>

              <div className="flex min-w-0 flex-1 items-center gap-2">
                <input
                  ref={inputRef}
                  type="url"
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    if (errorNotice) setErrorNotice(null);
                  }}
                  onFocus={() => setIsFocused(true)}
                  onBlur={() => setIsFocused(false)}
                  placeholder={inputPlaceholder}
                  aria-label={dict.hero.inputAriaLabel}
                  className="w-full min-w-0 bg-transparent py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none sm:text-[15px]"
                />

                {/* Detected Platform / Active Tool Tag (desktop) */}
                <AnimatePresence>
                  {toolMode === "youtube_thumbnail" ? (
                    <motion.span
                      initial={{ opacity: 0, scale: 0.9, x: 6 }}
                      animate={{ opacity: 1, scale: 1, x: 0 }}
                      exit={{ opacity: 0, scale: 0.9, x: 6 }}
                      transition={{ duration: 0.2 }}
                      className="hidden shrink-0 items-center rounded-md border border-red-400/30 bg-red-500/10 px-2 py-0.5 text-[11px] font-medium text-red-200 md:inline-flex"
                    >
                      {dict.thumbnailTool.activeTag}
                    </motion.span>
                  ) : (
                    detectedPlatform && (
                      <motion.span
                        initial={{ opacity: 0, scale: 0.9, x: 6 }}
                        animate={{ opacity: 1, scale: 1, x: 0 }}
                        exit={{ opacity: 0, scale: 0.9, x: 6 }}
                        transition={{ duration: 0.2 }}
                        className={`hidden shrink-0 items-center rounded-md border px-2 py-0.5 text-[11px] font-medium md:inline-flex ${
                          detectedPlatform.featured
                            ? "border-purple-400/35 bg-purple-500/15 text-purple-200"
                            : "border-white/10 bg-white/[0.06] text-zinc-300"
                        }`}
                      >
                        {dict.platforms[detectedPlatform.id]}
                      </motion.span>
                    )
                  )}
                </AnimatePresence>

                {/* Clear Button */}
                <AnimatePresence>
                  {url.length > 0 && (
                    <motion.button
                      type="button"
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.8 }}
                      onClick={handleClear}
                      aria-label={dict.hero.clearAriaLabel}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-white/[0.08] hover:text-zinc-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Right Controls: Paste + Animated Download/Fetch Button */}
            <div className="flex items-center justify-end gap-2 sm:shrink-0">
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={handlePaste}
                className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/[0.1] sm:flex-initial sm:text-sm"
              >
                {pasteStatus === "copied" ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-400" />
                    <span className="text-emerald-300">{dict.hero.pastedBtn}</span>
                  </>
                ) : (
                  <>
                    <ClipboardPaste className="h-4 w-4 text-zinc-400" />
                    <span>{dict.hero.pasteBtn}</span>
                  </>
                )}
              </motion.button>

              <motion.button
                type="submit"
                whileHover={{ scale: 1.025 }}
                whileTap={{ scale: 0.975 }}
                disabled={isFetching}
                className="group relative inline-flex h-11 flex-1 items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-fuchsia-600 px-5 text-xs font-semibold text-white shadow-[0_0_24px_-4px_rgba(168,85,247,0.65),inset_0_1px_0_0_rgba(255,255,255,0.28)] transition-shadow duration-300 hover:shadow-[0_0_34px_-2px_rgba(192,132,252,0.85),inset_0_1px_0_0_rgba(255,255,255,0.35)] disabled:cursor-wait disabled:opacity-80 sm:flex-initial sm:px-6 sm:text-sm"
              >
                {/* Hover Sheen */}
                <span
                  aria-hidden="true"
                  className="animate-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2 -translate-x-[140%] bg-gradient-to-r from-transparent via-white/25 to-transparent"
                />
                {isFetching ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{dict.hero.fetchingBtn}</span>
                  </>
                ) : (
                  <>
                    <span>
                      {toolMode === "youtube_thumbnail"
                        ? dict.thumbnailTool.submitBtn
                        : dict.hero.submitBtn}
                    </span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </>
                )}
              </motion.button>
            </div>
          </div>
        </motion.form>

        {/* Inline Error Alert with Shake */}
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

        {/* Supported Platform Badges */}
        {!isCompact && (
          <motion.div
            id="desteklenenler"
            variants={itemVariants}
            className="mt-8 flex w-full max-w-3xl scroll-mt-28 flex-col items-center gap-3"
          >
            <span className="text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
              {dict.hero.supportedPlatformsLabel}
            </span>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {SUPPORTED_PLATFORMS.map((platform) => {
                const isActive =
                  toolMode === "extract" &&
                  (detectedPlatform?.id === platform.id ||
                    selectedPlatformId === platform.id ||
                    featuredPlatformId === platform.id);
                const platformLabel = dict.platforms[platform.id];

                return (
                  <motion.button
                    key={platform.id}
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => handleSelectPlatform(platform)}
                    title={`${platformLabel} — ${dict.hero.selectPlatformHint}`}
                    className={`group relative inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium backdrop-blur-md transition-all duration-200 ${
                      platform.featured
                        ? "border-purple-400/45 bg-purple-500/[0.14] text-purple-100 shadow-[0_0_24px_-4px_rgba(168,85,247,0.5),inset_0_1px_0_0_rgba(255,255,255,0.16)] hover:border-purple-300/70 hover:bg-purple-500/[0.22] hover:shadow-[0_0_30px_-2px_rgba(168,85,247,0.7)]"
                        : isActive
                          ? "border-white/25 bg-white/[0.1] text-white shadow-[inset_0_1px_0_0_rgba(255,255,255,0.14)]"
                          : `border-white/10 bg-white/[0.035] text-zinc-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] ${platform.badgeBorderClass} ${platform.badgeBgClass} hover:text-white`
                    }`}
                  >
                    <span
                      className={`flex items-center justify-center transition-transform duration-200 group-hover:scale-110 ${
                        platform.featured ? "text-purple-300" : platform.accentClass
                      }`}
                    >
                      <PlatformIcon platform={platform.id} className="h-3.5 w-3.5" />
                    </span>
                    <span>{platformLabel}</span>
                    {platform.featured && (
                      <Sparkles className="h-3 w-3 text-purple-300/90" aria-hidden="true" />
                    )}
                  </motion.button>
                );
              })}

              {/* Client-Side YouTube Kapak / Thumbnail Tool Chip */}
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.97 }}
                onClick={handleSelectThumbnailTool}
                title={`${dict.thumbnailTool.badgeLabel} — ${dict.thumbnailTool.selectHint}`}
                className={`group relative inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium backdrop-blur-md transition-all duration-200 ${
                  toolMode === "youtube_thumbnail"
                    ? "border-red-400/45 bg-red-500/[0.14] text-white shadow-[0_0_20px_-4px_rgba(248,113,113,0.45),inset_0_1px_0_0_rgba(255,255,255,0.16)]"
                    : "border-white/10 bg-white/[0.035] text-zinc-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] hover:border-red-400/35 hover:bg-red-500/[0.08] hover:text-white"
                }`}
              >
                <span className="flex items-center justify-center text-red-400 transition-transform duration-200 group-hover:scale-110">
                  <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>{dict.thumbnailTool.badgeLabel}</span>
              </motion.button>
            </div>
          </motion.div>
        )}

        {/* Loading Skeleton, Download Result Card & Client-Side YouTube Thumbnail Card */}
        <AnimatePresence mode="wait">
          {isFetching ? (
            <LoadingSkeleton key="loading-skeleton" statuses={dict.loading.statuses} />
          ) : thumbnailVideoId ? (
            <YouTubeThumbnailCard
              key={thumbnailVideoId}
              videoId={thumbnailVideoId}
              labels={dict.thumbnailTool}
            />
          ) : result ? (
            <DownloadCard key={result.id} result={result} lang={lang} dict={dict} />
          ) : null}
        </AnimatePresence>

        {/* Collapsible Recent Downloads History Drawer */}
        {!isCompact && (
          <HistoryDrawer
            items={history}
            dict={dict}
            onRefetch={handleRefetchFromHistory}
            onDeleteItem={handleDeleteHistoryItem}
            onClearAll={handleClearAllHistory}
          />
        )}
      </motion.div>
    </section>
  );
}
