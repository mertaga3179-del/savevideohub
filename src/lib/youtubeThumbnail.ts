export interface YouTubeThumbnailOption {
  key: "maxres" | "sd" | "hq";
  resolution: string;
  fileName: string;
  url: string;
}

const YOUTUBE_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Extracts a valid 11-character YouTube video ID purely client-side from
 * `youtube.com/watch?v=...`, `youtu.be/...`, `youtube.com/shorts/...`,
 * `youtube.com/live/...`, or `youtube.com/embed/...` links.
 */
export function extractYouTubeVideoId(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  try {
    const normalized = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(normalized);
    const hostname = parsed.hostname.toLowerCase();

    const isShortHost =
      hostname === "youtu.be" || hostname.endsWith(".youtu.be");
    const isYouTubeHost =
      hostname === "youtube.com" ||
      hostname.endsWith(".youtube.com") ||
      hostname === "youtube-nocookie.com" ||
      hostname.endsWith(".youtube-nocookie.com");

    if (!isShortHost && !isYouTubeHost) {
      return null;
    }

    if (isShortHost) {
      const candidate = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
      return YOUTUBE_ID_PATTERN.test(candidate) ? candidate : null;
    }

    const vParam = parsed.searchParams.get("v")?.trim() ?? "";
    if (YOUTUBE_ID_PATTERN.test(vParam)) {
      return vParam;
    }

    const segments = parsed.pathname.split("/").filter(Boolean);
    if (
      segments.length >= 2 &&
      (segments[0] === "shorts" ||
        segments[0] === "embed" ||
        segments[0] === "live" ||
        segments[0] === "v")
    ) {
      const candidate = segments[1] ?? "";
      return YOUTUBE_ID_PATTERN.test(candidate) ? candidate : null;
    }

    return null;
  } catch {
    return null;
  }
}

export function buildYouTubeThumbnailOptions(
  videoId: string
): YouTubeThumbnailOption[] {
  return [
    {
      key: "maxres",
      resolution: "1280×720",
      fileName: `youtube-${videoId}-hd-1280x720.jpg`,
      url: `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`,
    },
    {
      key: "sd",
      resolution: "640×480",
      fileName: `youtube-${videoId}-sd-640x480.jpg`,
      url: `https://img.youtube.com/vi/${videoId}/sddefault.jpg`,
    },
    {
      key: "hq",
      resolution: "480×360",
      fileName: `youtube-${videoId}-hq-480x360.jpg`,
      url: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
    },
  ];
}
