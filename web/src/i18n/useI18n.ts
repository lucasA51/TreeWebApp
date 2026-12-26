import { create } from "zustand";
import { DEFAULT_LOCALE, type Locale, LOCALE_STORAGE_KEY, LOCALES } from "@/i18n/config";
import { createI18n, type I18n } from "@/i18n/createI18n";
import { en } from "@/i18n/locales/en";

interface LocaleState {
  i18n: I18n;
  /** False until the language that the page opened in has loaded. */
  ready: boolean;
  /** Whether the language chosen last could not be loaded. */
  failed: boolean;
}

/** Hydration starts from this state too, so it always matches the prerendered page. */
export const useLocaleStore = create<LocaleState>()(() => ({ i18n: createI18n(DEFAULT_LOCALE, en), ready: false, failed: false }));

/** The active language, for components. */
export const useI18n = (): I18n => useLocaleStore((state) => state.i18n);
/** The same outside of rendering, for callbacks of the map and the charts. */
export const getI18n = (): I18n => useLocaleStore.getState().i18n;

/** Every language but the default is a file of its own. */
const LOADERS: Record<Locale, () => Promise<I18n>> = {
  en: async () => useLocaleStore.getInitialState().i18n,
  pt: async () => createI18n("pt", (await import("@/i18n/locales/pt")).pt),
  es: async () => createI18n("es", (await import("@/i18n/locales/es")).es),
};
const loading = new Map<Locale, Promise<I18n>>();

function loadLocale(locale: Locale): Promise<I18n> {
  const known = loading.get(locale);
  if (known) return known;
  const request = LOADERS[locale]();
  loading.set(locale, request);
  request.catch(() => loading.delete(locale)); // so that the next attempt asks again
  return request;
}

/** Fetch the languages that are not here yet, so that choosing one takes effect at once. */
export function preloadLocales(): void {
  for (const locale of LOCALES) loadLocale(locale).catch(console.warn);
}

let requested: Locale | null = null;

/** Show the page in this language, once its text is here. Of several calls, the last one counts. */
async function showLocale(locale: Locale): Promise<boolean> {
  requested = locale;
  try {
    const i18n = await loadLocale(locale);
    if (requested !== locale) return false;
    document.documentElement.lang = locale;
    useLocaleStore.setState({ i18n, ready: true, failed: false });
    return true;
  } catch (error) {
    console.error(error);
    if (requested !== locale) return false;
    document.documentElement.lang = getI18n().locale;
    useLocaleStore.setState({ ready: true, failed: true });
    return false;
  }
}

/** Change the language and remember it for the next visit. */
export async function chooseLocale(locale: Locale): Promise<void> {
  if (!(await showLocale(locale))) return;
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch (error) {
    console.warn(error); // storage can be blocked: the choice then lasts for this visit
  }
}

// Start with the page's other scripts instead of after hydration. LOCALE_SCRIPT has already decided on the language.
if (typeof document !== "undefined") {
  const { lang } = document.documentElement;
  void showLocale(LOCALES.find((locale) => locale === lang) ?? DEFAULT_LOCALE);
}
