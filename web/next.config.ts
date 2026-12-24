import type { NextConfig } from "next";

const config: NextConfig = {
  output: "export", // static files only: no server at runtime
  reactStrictMode: true,
};

export default config;
