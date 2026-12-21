"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, History, RotateCcw, Trash2 } from "lucide-react";
import { PlatformIcon } from "@/components/icons/PlatformIcons";
import type { Dictionary } from "@/lib/i18n";
import { SUPPORTED_PLATFORMS, type PlatformId } from "@/lib/platforms";

export const HISTORY_STORAGE_KEY = "savevideohub_download_history_v1";
export const MAX_HISTORY_ITEMS = 10;
const HISTORY_EVENT_NAME = "savevideohub-history-change";
const EMPTY_HISTORY: DownloadHistoryItem[] = [];

let cachedRawHistory: string | null = null;
let cachedParsedHistory: DownloadHistoryItem[] = EMPTY_HISTORY;

export interface DownloadHistoryItem {
  id: string;
  url: string;
  title: string;
  platform: PlatformId;
  thumbnail: string;
  savedAt: number;
}

export function getHistoryServerSnapshot(): DownloadHistoryItem[] {
  return EMPTY_HISTORY;
}

export function getHistorySnapshot(): DownloadHistoryItem[] {
  if (typeof window === "undefined") return EMPTY_HISTORY;
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (raw === cachedRawHistory) {
      return cachedParsedHistory;
    }
    cachedRawHistory = raw;
    if (!raw) {
      cachedParsedHistory = EMPTY_HISTORY;
      return EMPTY_HISTORY;
    }
    const parsed = JSON.parse(raw);
    cachedParsedHistory = Array.isArray(parsed)
      ? (parsed.slice(0, MAX_HISTORY_ITEMS) as DownloadHistoryItem[])
      : EMPTY_HISTORY;
    return cachedParsedHistory;
  } catch {
    return EMPTY_HISTORY;
  }
}

export function subscribeToHistory(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => onStoreChange();
  window.addEventListener("storage", handler);
  window.addEventListener(HISTORY_EVENT_NAME, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(HISTORY_EVENT_NAME, handler);
  };
}

export function persistHistoryToStorage(items: DownloadHistoryItem[]) {
  if (typeof window === "undefined") return;
  try {
    const capped = items.slice(0, MAX_HISTORY_ITEMS);
    const serialized = JSON.stringify(capped);
    window.localStorage.setItem(HISTORY_STORAGE_KEY, serialized);
    cachedRawHistory = serialized;
    cachedParsedHistory = capped;
    window.dispatchEvent(new Event(HISTORY_EVENT_NAME));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function HistoryThumb({
  src,
  alt,
  platform,
}: {
  src: string;
  alt: string;
  platform: PlatformId;
}) {
  const [failed, setFailed] = useState(false);
  const meta = SUPPORTED_PLATFORMS.find((p) => p.id === platform);

  if (failed || !src) {
    return (
      <div className="flex aspect-video w-20 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#0B0B14]">
        <PlatformIcon
          platform={platform}
          className={`h-4 w-4 ${meta?.accentClass ?? "text-zinc-300"}`}
        />
      </div>
    );
  }

  return (
    <div className="aspect-video w-20 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#0B0B14]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    </div>
  );
}

export function HistoryDrawer({
  items,
  dict,
  onRefetch,
  onDeleteItem,
  onClearAll,
}: {
  items: DownloadHistoryItem[];
  dict: Dictionary;
  onRefetch: (url: string) => void;
  onDeleteItem: (id: string) => void;
  onClearAll: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const labels = dict.history;

  if (items.length === 0) {
    return null;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="mt-8 w-full max-w-3xl text-left"
    >
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-2xl shadow-[0_16px_50px_-15px_rgba(0,0,0,0.75),inset_0_1px_0_0_rgba(255,255,255,0.08)]">
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <button
            type="button"
            aria-expanded={isOpen}
            aria-label={labels.toggleAria}
            onClick={() => setIsOpen((prev) => !prev)}
            className="flex flex-1 items-center gap-2.5 text-left focus:outline-none"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-purple-400/30 bg-purple-500/15 text-purple-300">
              <History className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-display text-sm font-semibold text-white">
              {labels.title}
            </span>
            <span className="rounded-full border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[11px] font-medium text-zinc-300">
              {items.length} {labels.countSuffix}
            </span>
            <motion.span
              animate={{ rotate: isOpen ? 180 : 0 }}
              transition={{ duration: 0.22 }}
              className="ml-1 text-zinc-400"
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </motion.span>
          </button>

          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 transition-colors hover:border-rose-400/35 hover:bg-rose-500/15 hover:text-rose-200"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            <span>{labels.clearAll}</span>
          </button>
        </div>

        {/* Collapsible History List */}
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden border-t border-white/[0.06]"
            >
              <ul className="divide-y divide-white/[0.05] px-3 py-2 sm:px-4">
                {items.map((item) => {
                  const meta = SUPPORTED_PLATFORMS.find(
                    (p) => p.id === item.platform
                  );
                  return (
                    <li
                      key={item.id}
                      className="flex flex-col justify-between gap-3 py-2.5 sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <HistoryThumb
                          src={item.thumbnail}
                          alt={item.title}
                          platform={item.platform}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <PlatformIcon
                              platform={item.platform}
                              className={`h-3 w-3 shrink-0 ${meta?.accentClass ?? "text-zinc-300"}`}
                            />
                            <span className="text-[11px] font-medium text-zinc-400">
                              {dict.platforms[item.platform]}
                            </span>
                          </div>
                          <p className="truncate font-display text-xs font-semibold text-white sm:text-sm">
                            {item.title}
                          </p>
                          <p className="truncate text-[11px] text-zinc-500">
                            {item.url}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => onRefetch(item.url)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-purple-400/35 bg-purple-500/15 px-3 py-1.5 text-xs font-medium text-purple-100 transition-colors hover:border-purple-300/60 hover:bg-purple-500/25"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          <span>{labels.refetch}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onDeleteItem(item.id)}
                          aria-label={labels.deleteAria}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-zinc-400 transition-colors hover:border-rose-400/35 hover:bg-rose-500/15 hover:text-rose-200"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>{labels.delete}</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
