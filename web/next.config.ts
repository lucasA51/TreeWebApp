import type { NextConfig } from "next";

const config: NextConfig = {
  output: "export", // static files only: no server at runtime
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? "", // see src/lib/basePath.ts
  reactStrictMode: true,
};

export default config;
