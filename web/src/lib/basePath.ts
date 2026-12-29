/**
 * The folder that the site is served from, such as "/arbor" on GitHub Pages, or "" at the root of a domain.
 * Next.js adds it to the files that it builds, but not to the addresses of files in public/.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
