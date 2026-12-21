"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Download, Image as ImageIcon, Loader2, Sparkles } from "lucide-react";
import type { Dictionary } from "@/lib/i18n";
import {
  buildYouTubeThumbnailOptions,
  type YouTubeThumbnailOption,
} from "@/lib/youtubeThumbnail";

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function YouTubeThumbnailCard({
  videoId,
  labels,
}: {
  videoId: string;
  labels: Dictionary["thumbnailTool"];
}) {
  const options = buildYouTubeThumbnailOptions(videoId);
  const maxresUrl = options[0].url;
  const hqUrl = options[2].url;

  const [previewSrc, setPreviewSrc] = useState(maxresUrl);
  const [didFallbackToHq, setDidFallbackToHq] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  const handleFallback = () => {
    if (!didFallbackToHq) {
      setDidFallbackToHq(true);
      setPreviewSrc(hqUrl);
    }
  };

  const handleDirectDownload = async (option: YouTubeThumbnailOption) => {
    if (downloadingKey) return;
    setDownloadingKey(option.key);

    try {
      const response = await fetch(option.url, { mode: "cors" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);

      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = option.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    } catch {
      window.open(option.url, "_blank", "noopener,noreferrer");
    } finally {
      setDownloadingKey(null);
    }
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 20, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.985 }}
      transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
      className="mt-8 w-full max-w-3xl text-left"
      aria-label={labels.sectionAria}
    >
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-2xl shadow-[0_24px_80px_-15px_rgba(0,0,0,0.85),inset_0_1px_0_0_rgba(255,255,255,0.1)] sm:p-5">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-stretch">
          {/* Left 16:9 Live Preview with automatic maxres -> hq fallback */}
          <div className="w-full shrink-0 sm:w-64 lg:w-72">
            <div className="group/thumb relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-[#0B0B14] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewSrc}
                alt={`${labels.previewAltPrefix} (${videoId})`}
                onError={handleFallback}
                onLoad={(e) => {
                  // YouTube returns a 120x90 stub image when maxresdefault does not exist
                  if (
                    !didFallbackToHq &&
                    e.currentTarget.naturalWidth === 120 &&
                    e.currentTarget.naturalHeight === 90
                  ) {
                    handleFallback();
                  }
                }}
                className="h-full w-full object-cover transition-transform duration-500 group-hover/thumb:scale-[1.03]"
              />

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/45"
              />

              <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[11px] font-medium text-zinc-100 backdrop-blur-md">
                <ImageIcon className="h-3 w-3 text-red-400" aria-hidden="true" />
                <span>{labels.badgeLabel}</span>
              </div>

              <span className="absolute top-2.5 right-2.5 rounded-md border border-white/15 bg-black/60 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-zinc-100 backdrop-blur-md">
                {didFallbackToHq ? "HQ 480×360" : "HD 1280×720"}
              </span>

              <span className="absolute right-2.5 bottom-2.5 rounded-md border border-white/10 bg-black/70 px-2 py-0.5 font-mono text-[10px] text-zinc-300 backdrop-blur-md">
                {videoId}
              </span>
            </div>
          </div>

          {/* Right Header + Resolution Download Buttons */}
          <div className="flex min-w-0 flex-1 flex-col justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-white sm:text-lg">
                  {labels.cardTitle}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-medium text-cyan-200">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  <span>{labels.instantTag}</span>
                </span>
              </div>
              <p className="mt-1 text-xs text-zinc-400">
                {didFallbackToHq ? labels.fallbackNote : labels.cardSubtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {options.map((option) => {
                const copy = labels.qualities[option.key];
                const isBusy = downloadingKey === option.key;

                return (
                  <motion.button
                    key={option.key}
                    type="button"
                    disabled={Boolean(downloadingKey)}
                    onClick={() => void handleDirectDownload(option)}
                    whileHover={{ scale: downloadingKey ? 1 : 1.03, y: downloadingKey ? 0 : -1 }}
                    whileTap={{ scale: downloadingKey ? 1 : 0.98 }}
                    className="group/btn relative flex flex-col justify-between overflow-hidden rounded-xl border border-white/10 bg-white/[0.045] px-3.5 py-2.5 text-left transition-all duration-200 hover:border-purple-400/50 hover:bg-purple-500/[0.14] hover:shadow-[0_0_24px_-4px_rgba(168,85,247,0.55),inset_0_1px_0_0_rgba(255,255,255,0.16)] disabled:cursor-wait disabled:opacity-75"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-display text-sm font-bold text-white">
                        {copy.tier}
                      </span>
                      {isBusy ? (
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin text-purple-300"
                          aria-hidden="true"
                        />
                      ) : copy.badge ? (
                        <span className="rounded-full border border-purple-400/35 bg-purple-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-purple-200">
                          {copy.badge}
                        </span>
                      ) : (
                        <Download
                          className="h-3.5 w-3.5 text-zinc-400 transition-transform duration-200 group-hover/btn:translate-y-0.5 group-hover/btn:text-purple-200"
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                      <span>{option.resolution}</span>
                      <span className="font-medium text-zinc-300">
                        {isBusy ? labels.savingBtn : labels.downloadBtn}
                      </span>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
