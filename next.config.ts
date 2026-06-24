import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // Allow cross-origin dev requests from the preview proxy / sandbox gateway.
  // Without this, Next.js 16 Turbopack rejects RSC payload fetches and chunk
  // requests from non-localhost origins (e.g. the space-z.ai preview domain),
  // producing "Failed to fetch RSC payload" + ChunkLoadError + 502 Bad Gateway
  // on /_next/static/chunks/* requests in the browser.
  allowedDevOrigins: ["*.space-z.ai", "*.z.ai", "localhost", "127.0.0.1"],
};

export default nextConfig;
