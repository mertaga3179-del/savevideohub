export type PlatformId =
  | "youtube"
  | "tiktok"
  | "instagram"
  | "facebook"
  | "x"
  | "dailymotion"
  | "reddit"
  | "streamable"
  | "vimeo"
  | "steam";

export interface PlatformInfo {
  id: PlatformId;
  name: string;
  accentClass: string;
  glowColor: string;
  badgeBorderClass: string;
  badgeBgClass: string;
  placeholderHint: string;
  featured?: boolean;
}

export const SUPPORTED_PLATFORMS: PlatformInfo[] = [
  {
    id: "youtube",
    name: "YouTube",
    accentClass: "text-red-400",
    glowColor: "rgba(248, 113, 113, 0.35)",
    badgeBorderClass: "hover:border-red-400/30",
    badgeBgClass: "hover:bg-red-500/[0.08]",
    placeholderHint: "https://www.youtube.com/watch?v=...",
  },
  {
    id: "tiktok",
    name: "TikTok",
    accentClass: "text-cyan-300",
    glowColor: "rgba(34, 211, 238, 0.32)",
    badgeBorderClass: "hover:border-cyan-400/30",
    badgeBgClass: "hover:bg-cyan-500/[0.08]",
    placeholderHint: "https://www.tiktok.com/@.../video/...",
  },
  {
    id: "instagram",
    name: "Instagram",
    accentClass: "text-pink-400",
    glowColor: "rgba(244, 114, 182, 0.35)",
    badgeBorderClass: "hover:border-pink-400/30",
    badgeBgClass: "hover:bg-pink-500/[0.08]",
    placeholderHint: "https://www.instagram.com/reel/...",
  },
  {
    id: "facebook",
    name: "Facebook",
    accentClass: "text-blue-400",
    glowColor: "rgba(96, 165, 250, 0.35)",
    badgeBorderClass: "hover:border-blue-400/30",
    badgeBgClass: "hover:bg-blue-500/[0.08]",
    placeholderHint: "https://www.facebook.com/watch/?v=...",
  },
  {
    id: "x",
    name: "X",
    accentClass: "text-zinc-100",
    glowColor: "rgba(244, 244, 245, 0.25)",
    badgeBorderClass: "hover:border-white/25",
    badgeBgClass: "hover:bg-white/[0.08]",
    placeholderHint: "https://x.com/.../status/...",
  },
  {
    id: "dailymotion",
    name: "Dailymotion",
    accentClass: "text-sky-400",
    glowColor: "rgba(56, 189, 248, 0.35)",
    badgeBorderClass: "hover:border-sky-400/30",
    badgeBgClass: "hover:bg-sky-500/[0.08]",
    placeholderHint: "https://www.dailymotion.com/video/...",
  },
  {
    id: "reddit",
    name: "Reddit",
    accentClass: "text-orange-400",
    glowColor: "rgba(251, 146, 60, 0.35)",
    badgeBorderClass: "hover:border-orange-400/35",
    badgeBgClass: "hover:bg-orange-500/[0.08]",
    placeholderHint: "https://www.reddit.com/r/.../comments/...",
  },
  {
    id: "streamable",
    name: "Streamable",
    accentClass: "text-indigo-300",
    glowColor: "rgba(129, 140, 248, 0.35)",
    badgeBorderClass: "hover:border-indigo-400/35",
    badgeBgClass: "hover:bg-indigo-500/[0.08]",
    placeholderHint: "https://streamable.com/...",
  },
  {
    id: "vimeo",
    name: "Vimeo",
    accentClass: "text-sky-300",
    glowColor: "rgba(56, 189, 248, 0.35)",
    badgeBorderClass: "hover:border-sky-400/35",
    badgeBgClass: "hover:bg-sky-500/[0.08]",
    placeholderHint: "https://vimeo.com/...",
  },
  {
    id: "steam",
    name: "Steam Fragman",
    accentClass: "text-purple-300",
    glowColor: "rgba(168, 85, 247, 0.5)",
    badgeBorderClass: "border-purple-400/40 hover:border-purple-300/60",
    badgeBgClass: "bg-purple-500/[0.14] hover:bg-purple-500/[0.22]",
    placeholderHint: "https://store.steampowered.com/app/...",
    featured: true,
  },
];

const PLATFORM_MATCHERS: Array<{ id: PlatformId; pattern: RegExp }> = [
  { id: "youtube", pattern: /(?:^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)(?:\/|$)/i },
  { id: "tiktok", pattern: /(?:^|\.)(tiktok\.com)(?:\/|$)/i },
  { id: "instagram", pattern: /(?:^|\.)(instagram\.com|instagr\.am)(?:\/|$)/i },
  { id: "facebook", pattern: /(?:^|\.)(facebook\.com|fb\.watch|fb\.com)(?:\/|$)/i },
  { id: "x", pattern: /(?:^|\.)(x\.com|twitter\.com|t\.co)(?:\/|$)/i },
  { id: "dailymotion", pattern: /(?:^|\.)(dailymotion\.com|dai\.ly)(?:\/|$)/i },
  { id: "reddit", pattern: /(?:^|\.)(reddit\.com|redd\.it)(?:\/|$)/i },
  { id: "streamable", pattern: /(?:^|\.)streamable\.com(?:\/|$)/i },
  { id: "vimeo", pattern: /(?:^|\.)vimeo\.com(?:\/|$)/i },
  {
    id: "steam",
    pattern: /(?:^|\.)(steampowered\.com|steamcommunity\.com|steamstatic\.com)(?:\/|$)/i,
  },
];

const BLOCKED_PLATFORM_PATTERNS: RegExp[] = [
  /(?:^|\.)rutube\.ru(?:\/|$)/i,
  /(?:^|\.)(?:likee\.video|likee\.com|like\.video)(?:\/|$)/i,
  /(?:^|\.)(?:pinterest\.[a-z.]+|pin\.it)(?:\/|$)/i,
];

function extractHostname(rawInput: string): string {
  const trimmed = rawInput.trim();
  try {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    return new URL(normalized).hostname;
  } catch {
    return trimmed;
  }
}

export function isBlockedPlatform(rawInput: string): boolean {
  const trimmed = rawInput.trim();
  if (!trimmed) return false;
  const hostname = extractHostname(trimmed);
  return BLOCKED_PLATFORM_PATTERNS.some(
    (pattern) => pattern.test(hostname) || pattern.test(trimmed)
  );
}

export function detectPlatform(rawInput: string): PlatformInfo | null {
  const trimmed = rawInput.trim();
  if (!trimmed || isBlockedPlatform(trimmed)) return null;

  const hostname = extractHostname(trimmed);

  for (const matcher of PLATFORM_MATCHERS) {
    if (matcher.pattern.test(hostname) || matcher.pattern.test(trimmed)) {
      return SUPPORTED_PLATFORMS.find((p) => p.id === matcher.id) ?? null;
    }
  }

  return null;
}
