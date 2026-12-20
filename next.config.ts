import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_BUILD_DIR || ".next",
  // react-leaflet 5 keeps its MapContainer instance ref through React's dev-only
  // Strict Mode effect replay; the first cleanup removes that map and the replay
  // reuses the destroyed instance, leaving Leaflet panes unavailable.
  reactStrictMode: false,
  // Izinkan laptop lain di jaringan lokal memuat resource development Next.js.
  allowedDevOrigins: ["192.168.1.2"],
  // Externalization alone does not guarantee that compressed Chromium assets are traced.
  outputFileTracingIncludes: {
    "/*": ["./node_modules/@sparticuz/chromium/bin/**/*", "./public/fonts/liberation-serif/**/*"],
  },
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
};

export default nextConfig;
