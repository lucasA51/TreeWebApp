import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { sans, serif } from "./fonts";
import "./globals.css";
import { DEFAULT_LOCALE, LOCALE_SCRIPT } from "@/i18n/config";
import { BASE_PATH } from "@/lib/basePath";

export const metadata: Metadata = {
  title: "Arbor Dashboard",
  description: "Urban tree coverage and heat, mapped block by block",
  manifest: `${BASE_PATH}/manifest.json`,
  icons: { icon: `${BASE_PATH}/icon.svg`, apple: `${BASE_PATH}/apple-touch-icon.png` },
};

export const viewport: Viewport = { themeColor: "#0c1014", colorScheme: "dark", viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The script below sets the language before React hydrates.
    <html lang={DEFAULT_LOCALE} suppressHydrationWarning className={`${sans.variable} ${serif.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LOCALE_SCRIPT }} />
        {/* The page is already dark. Dark Reader would recolor the map legends and edit inline styles before React hydrates. */}
        <meta name="darkreader-lock" />
      </head>
      <body>{children}</body>
    </html>
  );
}
