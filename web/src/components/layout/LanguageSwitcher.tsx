import { ChevronDown, Globe } from "lucide-react";
import { LOCALE_NAMES, LOCALES } from "@/i18n/config";
import { chooseLocale, preloadLocales, useI18n } from "@/i18n/useI18n";

/**
 * The language menu: a native select under a short label, so that its width never changes with the language. The
 * other languages load when a pointer or the keyboard reaches it, before one is chosen.
 */
export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const { locale, t } = useI18n();
  return (
    <span
      title={t.language}
      className={`relative flex shrink-0 items-center gap-1 text-soft transition-colors duration-120 hover:bg-raised hover:text-ink active:bg-raised has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink ${className}`}
    >
      <Globe aria-hidden className="size-3.5 text-muted" />
      <span aria-hidden className="w-5 text-center font-medium">
        {locale.toUpperCase()}
      </span>
      <ChevronDown aria-hidden className="size-3.5 text-muted" />
      <select
        aria-label={t.language}
        value={locale}
        onPointerEnter={preloadLocales}
        onFocus={preloadLocales}
        onChange={(event) => void chooseLocale(LOCALES.find((id) => id === event.target.value)!)}
        // At least 16px on phones, or Safari zooms the page.
        className="absolute inset-0 size-full cursor-pointer appearance-none text-base opacity-0"
      >
        {LOCALES.map((id) => (
          <option key={id} value={id} lang={id} className="bg-panel text-ink">
            {LOCALE_NAMES[id]}
          </option>
        ))}
      </select>
    </span>
  );
}
