import { Inter, Source_Serif_4 } from "next/font/google";

/** Interface and numbers. The Greek file, for ρ, loads only when a glyph needs it. */
export const sans = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
/** The city's name and the findings, in one weight. */
export const serif = Source_Serif_4({ subsets: ["latin"], weight: "600", variable: "--font-source-serif", display: "swap" });
