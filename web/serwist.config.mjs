// Read by `serwist build`, which runs after `next build` and writes the service worker into the export.
import { serwist } from "@serwist/next/config";

export default await serwist({
  swSrc: "src/service-worker/sw.ts",
  swDest: "out/sw.js",
  globPatterns: [
    ".next/static/chunks/**/*.{js,css}",
    // MapLibre's other files in this folder are never loaded.
    ".next/static/media/maplibre-gl-worker.*.mjs",
    // The preloaded fonts. Alphabets that no page needs stay out.
    ".next/static/media/*.p.*.woff2",
    "public/*",
  ],
  // Above the 2 MB default, which would leave out a large chunk without failing the build.
  maximumFileSizeToCacheInBytes: 5_000_000,
});
