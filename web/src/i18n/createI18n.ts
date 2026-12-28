import type { Locale } from "@/i18n/config";
import { en, type Messages } from "@/i18n/locales/en";

/** The metrics that the app names. */
export type NamedMetric = keyof Messages["metrics"];

/** Which regional number and month formats each language uses. */
const FORMAT_LOCALES: Record<Locale, string> = { en: "en", pt: "pt-BR", es: "es" };

/** A language's text, and numbers and dates written its way. */
export interface I18n {
  locale: Locale;
  t: Messages;
  /** Whole numbers, with their thousands grouped. */
  integer: (value: number) => string;
  fixed: (value: number, digits: number) => string;
  /** With a sign, except for zero. */
  signed: (value: number, digits: number) => string;
  significant: (value: number, digits: number) => string;
  /** A metric's value with its unit. */
  metric: (metric: NamedMetric, value: number) => string;
  /** The month's name, from 1 for January. */
  month: (month: number, width: "short" | "long") => string;
  /** The weekday of a date such as "2026-01-31": in full, or short with the day of the month. */
  day: (date: string, width: "short" | "long") => string;
  /** An hour of the day, from 0 to 23. */
  hour: (hour: number) => string;
  /** Text that comes in English with the city data. Names, and text that the app does not know, stay as they are. */
  data: (text: string) => string;
  /** A capture date or period from the city data, such as "2024-07-02 to 2026-08-26". */
  period: (dates: string) => string;
}

const NUMBERS = /\d+(?:\.\d+)?/g;
/** The English phrases that the data can hold, with # for each number. */
const DATA_PHRASES = new Map(Object.entries(en.data).map(([key, phrase]) => [phrase.replace(NUMBERS, "#"), key as keyof Messages["data"]]));

export function createI18n(locale: Locale, t: Messages): I18n {
  const region = FORMAT_LOCALES[locale];
  const formats = new Map<string, Intl.NumberFormat>();
  const format = (value: number, options: Intl.NumberFormatOptions) => {
    const key = JSON.stringify(options);
    const known = formats.get(key) ?? new Intl.NumberFormat(region, options);
    formats.set(key, known);
    return known.format(value).replace("-", "−"); // a real minus, as wide as the plus
  };
  const integer = (value: number) => format(value, { maximumFractionDigits: 0 });
  const fixed = (value: number, digits: number) => format(value, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const signed = (value: number, digits: number) => {
    const rounded = Number(value.toFixed(digits));
    return `${rounded < 0 ? "−" : rounded > 0 ? "+" : ""}${fixed(Math.abs(rounded), digits)}`;
  };

  const metrics: Record<NamedMetric, (value: number) => string> = {
    street_arborization_pct: (value) => `${fixed(value, 0)}%`,
    canopy_cover_pct: (value) => `${fixed(value, 0)}%`,
    ndvi_mean: (value) => fixed(value, 2),
    uhi_anomaly_delta_t: (value) => `${signed(value, 1)}\u00a0°C`,
    lst_celsius: (value) => `${fixed(value, 1)}\u00a0°C`,
    income_tier: (value) => t.ofFive(fixed(value, 0)),
    priority_planting_score: (value) => t.ofHundred(fixed(value, 0)),
    green_change_pct: (value) => t.planting.points(Math.abs(Math.round(value)), signed(value, 0)),
    heat_change_delta_t: (value) => `${signed(value, 1)}\u00a0°C`,
  };

  const phrase = (text: string): string | undefined => {
    const key = DATA_PHRASES.get(text.replace(NUMBERS, "#"));
    if (!key) return undefined;
    const numbers = (text.match(NUMBERS) ?? []).values();
    return t.data[key].replace(/#/g, () => {
      const number = numbers.next().value ?? "";
      const decimals = number.split(".")[1];
      return decimals ? fixed(Number(number), decimals.length) : number;
    });
  };

  return {
    locale,
    t,
    integer,
    fixed,
    signed,
    significant: (value, digits) => format(value, { minimumSignificantDigits: digits, maximumSignificantDigits: digits }),
    metric: (metric, value) => metrics[metric](value),
    month: (month, width) => new Date(Date.UTC(2000, month - 1)).toLocaleString(region, { month: width, timeZone: "UTC" }),
    day: (date, width) => {
      const weekday = new Date(date).toLocaleString(region, { weekday: width, timeZone: "UTC" });
      return width === "long" ? weekday : `${weekday} ${Number(date.slice(8))}`;
    },
    hour: (hour) => (locale === "en" ? new Date(Date.UTC(2000, 0, 1, hour)).toLocaleString(region, { hour: "numeric", timeZone: "UTC" }) : `${hour}h`),
    // A note can be several sentences, each with its own translation.
    data: (text) =>
      phrase(text) ??
      text
        .split(/(?<=\.) /)
        .map((sentence) => phrase(sentence) ?? sentence)
        .join(" "),
    period: (dates) => {
      const [from, to] = dates.split(" to ");
      return from && to ? t.range(from, to) : dates;
    },
  };
}
