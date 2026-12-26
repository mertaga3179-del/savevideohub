import type { PlatformId } from "@/lib/platforms";

export type YouTubeFormat = "720p" | "1080p" | "1440p" | "2160p" | "mp3";

export const YOUTUBE_FORMATS: YouTubeFormat[] = [
  "720p",
  "1080p",
  "1440p",
  "2160p",
  "mp3",
];

export interface MediaFormatOption {
  id: string;
  label: string;
  quality: string;
  size: string;
  format: "mp4" | "mp3";
  url: string;
  badge?: string;
}

export interface SteamTrailerItem {
  id: string;
  title: string;
  thumbnail: string;
  duration: string;
  qualityLabel: string;
  videoOptions: MediaFormatOption[];
  audioOptions: MediaFormatOption[];
}

export interface SteamScreenshotItem {
  id: string;
  thumbnail: string;
  full: string;
}

export interface MediaResult {
  id: string;
  platform: PlatformId;
  platformName: string;
  sourceUrl?: string;
  mediaType?: "video" | "gif" | "youtube_info";
  title: string;
  author?: string;
  thumbnail: string;
  headerImage?: string;
  screenshots?: SteamScreenshotItem[];
  duration?: string;
  qualityLabel?: string;
  videoOptions: MediaFormatOption[];
  audioOptions: MediaFormatOption[];
  trailers?: SteamTrailerItem[];
  steamNotice?: string;
}

export function isValidHttpUrl(rawInput: string): boolean {
  const trimmed = rawInput.trim();
  if (!trimmed) return false;

  try {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(normalized);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      parsed.hostname.includes(".") &&
      !trimmed.includes(" ")
    );
  } catch {
    return false;
  }
}
