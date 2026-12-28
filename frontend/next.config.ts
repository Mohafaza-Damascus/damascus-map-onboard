import type { NextConfig } from "next";
import path from "path/win32";

// بتنقرأ وقت الـ build، فأي تغيير عليها بيحتاج Redeploy.
const backend = (process.env.BACKEND_ORIGIN || "http://127.0.0.1:8000").replace(/\/+$/, "");

if (process.env.RAILWAY_ENVIRONMENT_NAME && !process.env.BACKEND_ORIGIN) {
  throw new Error("BACKEND_ORIGIN is not set on Railway");
}

const nextConfig: NextConfig = {
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
  allowedDevOrigins: ["*.ngrok-free.dev", "*.ngrok-free.app", "192.168.1.75"],
  devIndicators: false,
  skipTrailingSlashRedirect: true,
  async rewrites() {
    // المسارات العامة فقط. /api/admin ما بينفتح أبداً من موقع الخريطة.
    const publicApi = "admin-areas|streets|categories|places|transit|routing|search|fonts";
    return [
      { source: `/api/:resource(${publicApi})`, destination: `${backend}/api/:resource` },
      { source: `/api/:resource(${publicApi})/:path*`, destination: `${backend}/api/:resource/:path*` },
      { source: "/storage/:path*", destination: `${backend}/storage/:path*` },
    ];
  },
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    root: path.resolve("."),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
