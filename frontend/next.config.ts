import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output:
    process.env.VERCEL || process.env.NEXT_DISABLE_STANDALONE === "true"
      ? undefined
      : "standalone",
  // The development indicator is useful to developers, but it obscures the
  // interface and can be mistaken for an application loading problem.
  devIndicators: false,
  allowedDevOrigins: [
    "*"
  ],
};

export default nextConfig;
