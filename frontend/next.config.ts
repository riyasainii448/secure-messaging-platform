import type { NextConfig } from "next";

// Optional external reverse proxy for the split Railway/Vercel deployment.
// Local and Compose builds remain unchanged when the variable is unset.
const origin = process.env.PINGNAL_BACKEND_ORIGIN;
const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_WS_ORIGIN: origin ?? "" },
  async rewrites() {
    if (!origin) return [];
    const url = new URL(origin);
    if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
      throw new Error("PINGNAL_BACKEND_ORIGIN must be an HTTPS origin without a path");
    }
    return [
      { source: "/api/:path*", destination: url.origin + "/api/:path*" },
      { source: "/health", destination: url.origin + "/health" },
    ];
  },
};
export default nextConfig;
