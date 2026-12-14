import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@nexora/shared"],
  devIndicators: false,
};

export default nextConfig;

