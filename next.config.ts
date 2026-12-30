import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    return [
      { source: "/tr/dailymotion-video-indir", destination: "/tr", permanent: true },
      { source: "/en/dailymotion-video-downloader", destination: "/en", permanent: true },
      { source: "/dailymotion-video-indir", destination: "/tr", permanent: true },
      { source: "/dailymotion-video-downloader", destination: "/en", permanent: true },
      { source: "/tr/vimeo-video-indir", destination: "/tr", permanent: true },
      { source: "/en/vimeo-video-downloader", destination: "/en", permanent: true },
      { source: "/vimeo-video-indir", destination: "/tr", permanent: true },
      { source: "/vimeo-video-downloader", destination: "/en", permanent: true },
      {
        source: "/tr/blog/dailymotion-videolari-programsiz-nasil-indirilir",
        destination: "/tr/blog",
        permanent: true,
      },
      {
        source: "/tr/blog/dailymotion-video-indirme-rehberi-ucretsiz-mp4",
        destination: "/tr/blog",
        permanent: true,
      },
      {
        source: "/tr/blog/vimeo-video-indirme-rehberi-herkese-acik-videolar",
        destination: "/tr/blog",
        permanent: true,
      },
      {
        source: "/en/blog/download-dailymotion-videos-without-any-app",
        destination: "/en/blog",
        permanent: true,
      },
      {
        source: "/en/blog/download-dailymotion-videos-free-mp4-guide",
        destination: "/en/blog",
        permanent: true,
      },
      {
        source: "/en/blog/how-to-download-public-vimeo-videos-1080p-mp4",
        destination: "/en/blog",
        permanent: true,
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
