import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/share/*": ["./public/scenes/*.jpg", "./src/assets/fonts/*.ttf"],
  },
  async rewrites() {
    return [
      { source: "/favicon.ico", destination: "/icon" },
      { source: "/apple-touch-icon.png", destination: "/apple-icon" },
      { source: "/apple-touch-icon-precomposed.png", destination: "/apple-icon" },
    ];
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "upload.wikimedia.org" },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "*.wikimedia.org" }, // commons.wikimedia.org, etc.
      { protocol: "https", hostname: "*.wikipedia.org" }, // en.wikipedia.org FilePath URLs
    ],
  },
};

export default nextConfig;
