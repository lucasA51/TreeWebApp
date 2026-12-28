import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type Locale, LOCALE_SCRIPT } from "@/i18n/config";
import { createI18n } from "@/i18n/createI18n";
import { en, type Messages } from "@/i18n/locales/en";
import { es } from "@/i18n/locales/es";
import { pt } from "@/i18n/locales/pt";
import type { ClimateSeries, MetricsFile, Provenance } from "@/types/spatial";

const LANGUAGES: Record<Locale, Messages> = { en, pt, es };
const TRANSLATIONS = [
  ["pt", pt],
  ["es", es],
] as const;

type Entry = string | ((...values: unknown[]) => string);

/** Every text by its path, such as "map.zoomIn". */
function flatten(messages: object, path = ""): Map<string, Entry> {
  return new Map(
    Object.entries(messages).flatMap(([key, value]: [string, Entry | object]) =>
      typeof value === "object" ? [...flatten(value, `${path}${key}.`)] : [[`${path}${key}`, value] as const],
    ),
  );
}

const english = flatten(en);

describe.each(TRANSLATIONS)("the %s locale", (_, messages) => {
  const entries = flatten(messages);

  it("has the keys of the English one, in the same order", () => {
    expect([...entries.keys()]).toEqual([...english.keys()]);
  });

  it("has a text for each key, with the same values, bold parts and numbers of the data", () => {
    for (const [path, entry] of entries) {
      const source = english.get(path)!;
      expect(typeof entry, path).toBe(typeof source);
      if (typeof entry === "string" || typeof source === "string") {
        expect(String(entry).trim(), path).not.toBe("");
        expect(String(entry).split("#").length, path).toBe(String(source).split("#").length);
        expect(String(entry).split("**").length, path).toBe(String(source).split("**").length);
        continue;
      }
      expect(entry.length, path).toBe(source.length);
      for (const count of [1, 2]) {
        const values = Array.from({ length: source.length }, (_, index) => `<${index}>`);
        const shown = (text: string) => values.filter((value) => text.includes(value));
        // A leading `count` only picks the plural, so it is not in the text.
        expect(shown(entry(...values)), path).toEqual(shown(source(...values)));
        expect(entry(count, ...values.slice(1)).split("**").length, path).toBe(source(count, ...values.slice(1)).split("**").length);
      }
    }
  });
});

describe("numbers", () => {
  it("follow the language", () => {
    const [english, portuguese, spanish] = (["en", "pt", "es"] as const).map((locale) => createI18n(locale, LANGUAGES[locale]));
    expect(english!.metric("uhi_anomaly_delta_t", -1.25)).toBe("−1.3\u00a0°C");
    expect(portuguese!.metric("uhi_anomaly_delta_t", 2.5)).toBe("+2,5\u00a0°C");
    expect(spanish!.fixed(-0.456, 2)).toBe("−0,46");
    expect(english!.integer(20655)).toBe("20,655");
    expect(portuguese!.integer(20655)).toBe("20.655");
    expect(portuguese!.metric("priority_planting_score", 41.6)).toBe("42 de 100");
    expect(spanish!.month(1, "long")).toBe("enero");
    expect(english!.day("2026-01-31", "short")).toBe("Sat 31");
    expect(portuguese!.day("2026-01-31", "long")).toBe("sábado");
    expect([english!.hour(14).replace(/\s/, " "), portuguese!.hour(14)]).toEqual(["2 PM", "14h"]); // the space depends on the browser
  });
});

describe("text from the city data", () => {
  const read = <T>(path: string) => JSON.parse(readFileSync(new URL(`../../public/data/${path}`, import.meta.url), "utf8")) as T;
  const cities = readdirSync(new URL("../../public/data", import.meta.url), { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? entry.name : []));
  const provenance: Provenance[] = cities.flatMap((city) => {
    const { provenance, context_provenance } = read<MetricsFile>(`${city}/${city}_metrics.json`);
    return [...Object.values(provenance), ...Object.values(context_provenance), read<ClimateSeries>(`${city}/${city}_climate_series.json`).provenance];
  });
  /** Names and measures that read the same in every language. */
  const NEUTRAL = /^(IBGE, .+|Copernicus Sentinel-2 L2A|USGS Landsat .+|ESA WorldCover .+|\d+ m)$/;

  it.each(TRANSLATIONS)("is translated in full to %s", (locale, messages) => {
    const { data } = createI18n(locale, messages);
    const texts = provenance.flatMap(({ source, spatial_resolution, note }) => [source, spatial_resolution, ...(note?.split(/(?<=\.) /) ?? [])]);
    const missing = new Set(texts.filter((text) => text && !NEUTRAL.test(text) && data(text) === text));
    expect([...missing]).toEqual([]);
  });

  it("keeps its numbers, and stays as it is in English", () => {
    const note = "Share of land with NDVI of 0.6 or more. Dry-season median of 15 images.";
    expect(createI18n("pt", pt).data(note)).toBe("Proporção da área com NDVI igual ou superior a 0,6. Mediana de 15 imagens da estação seca.");
    expect(createI18n("en", en).data(note)).toBe(note);
    expect(createI18n("es", es).data("Cohab 2. Anil")).toBe("Cohab 2. Anil");
    expect(createI18n("es", es).period("2024-07 to 2026-08")).toBe("2024-07 a 2026-08");
  });
});

describe("the first language", () => {
  function detect(saved: string | null | Error, browser: string) {
    const root = { lang: "en", pending: false, setAttribute: () => void (root.pending = true) };
    const storage = {
      getItem: () => {
        if (saved instanceof Error) throw saved;
        return saved;
      },
    };
    new Function("document", "localStorage", "navigator", LOCALE_SCRIPT)({ documentElement: root }, storage, { language: browser });
    return [root.lang, root.pending];
  }

  it("is the saved one, then the browser's, then English", () => {
    expect(detect("es", "pt-BR")).toEqual(["es", true]);
    expect(detect("en", "pt-BR")).toEqual(["en", false]);
    expect(detect(null, "pt-BR")).toEqual(["pt", true]);
    expect(detect(null, "ES-419")).toEqual(["es", true]);
    expect(detect(null, "fr-FR")).toEqual(["en", false]);
    expect(detect("fr", "")).toEqual(["en", false]);
    expect(detect(new Error("blocked"), "pt")).toEqual(["pt", true]);
  });
});
