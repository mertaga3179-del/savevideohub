import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SaveVideoHub — Multi-Platform Video, MP3 & Steam Trailer Downloader",
    short_name: "SaveVideoHub",
    description:
      "SaveVideoHub lets you download 4K/1080p MP4 videos, 320kbps MP3 audio, and Steam game trailers & HD screenshots in one click.",
    start_url: "/",
    display: "standalone",
    background_color: "#07070D",
    theme_color: "#8B5CF6",
    orientation: "portrait-primary",
    categories: ["utilities", "multimedia"],
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon.svg",
        sizes: "512x512",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
