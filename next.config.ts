import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Reference images are uploaded one file per request (max 4 MB); keep the limit under common platform caps (4.5 MB).
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  // The curriculum PDF reads fonts and the logo from ./assets at runtime.
  outputFileTracingIncludes: {
    "/courses/export": ["./assets/**/*"],
    "/courses/[id]/curriculum/export": ["./assets/**/*"],
  },
};
export default nextConfig;
