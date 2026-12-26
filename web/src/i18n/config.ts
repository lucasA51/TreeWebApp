export const LOCALES = ["en", "pt", "es"] as const;
export type Locale = (typeof LOCALES)[number];

/** The page is prerendered in this language, so its text is part of the first download. */
export const DEFAULT_LOCALE: Locale = "en";

/** Each in its own language, for the people who are looking for it. */
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", pt: "Português", es: "Español" };

export const LOCALE_STORAGE_KEY = "arbor-locale";

/**
 * Runs in the page's head, before anything is painted. It takes the saved language, or else the browser's, or
 * else English, and writes it to <html lang>, where the app reads it. In any other language than that of the
 * prerendered text, the page stays hidden (see globals.css) until the translation is there.
 */
export const LOCALE_SCRIPT = `(function(){
var root=document.documentElement,known=${JSON.stringify(LOCALES)},locale;
try{locale=localStorage.getItem("${LOCALE_STORAGE_KEY}")}catch(error){}
if(known.indexOf(locale)<0)locale=(navigator.language||"").toLowerCase().split("-")[0];
if(known.indexOf(locale)<0)locale="${DEFAULT_LOCALE}";
root.lang=locale;
if(locale!=="${DEFAULT_LOCALE}")root.setAttribute("data-locale-pending","");
})()`;
