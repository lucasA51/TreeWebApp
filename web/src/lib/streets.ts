import type { LngLat } from "@/lib/treeTiles";
import type { StreetsFile } from "@/types/spatial";

/** A street, or the part of a longer one that runs through one neighborhood. */
export interface Street {
  /** Its name and place without accents, for links. It stays the same when the data is rebuilt. */
  id: string;
  name: string;
  /** The neighborhood that its addresses give, which is not always one that the map knows. */
  place: string;
  /** One address in each hexagon that the street crosses. The hexagon with the most addresses comes first. */
  points: readonly LngLat[];
}

/** What the search compares, with a space around every word. */
interface Entry {
  name: string;
  place: string;
  street: Street;
}

export type StreetIndex = readonly Entry[];

const ABBREVIATIONS: ReadonlyMap<string, string> = new Map(
  Object.entries({
    tv: "travessa", pca: "praca", rod: "rodovia", jd: "jardim", pq: "parque", vl: "vila", cj: "conjunto",
    dr: "doutor", dra: "doutora", sr: "senhor", sra: "senhora", st: "santo", sta: "santa", sto: "santo", pe: "padre",
    cel: "coronel", gal: "general", mal: "marechal", sgt: "sargento",
  }),
);

const NUMBERS = new Map(
  Object.entries({ um: 1, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13 })
    .concat(Object.entries({ quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20 }))
    .concat(Object.entries({ trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 })),
);

/** Words that people leave out or add without noticing. */
const FILLERS = new Set(["de", "da", "do", "das", "dos"]);

/** Lowercase words without accents. */
function wordsOf(text: string): string[] {
  const folded = text.normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase();
  return folded.match(/[a-z0-9]+/g) ?? [];
}

const isNumber = (word: string) => /^\d+$/.test(word);

/** Words as they sound, because the same name is written Luiz or Luís, Thereza or Teresa. */
const soundsLike = (word: string) => word.replace(/ph/g, "f").replace(/th/g, "t").replace(/y/g, "i").replace(/z/g, "s").replace(/([a-z])\1/g, "$1");

/** The numbers in a name as digits: "vinte e três" is 23, and "06" is 6. */
function digitsIn(words: readonly string[]): string[] {
  const digits: string[] = [];
  words.forEach((word, i) => {
    const value = isNumber(word) ? Number(word) : NUMBERS.get(word);
    if (value === undefined) return;
    const tens = words[i - 1] === "e" ? (NUMBERS.get(words[i - 2] ?? "") ?? 0) : 0;
    if (tens >= 20 && value < 10) digits[digits.length - 1] = String(tens + value);
    else digits.push(String(value));
  });
  return digits;
}

const searchable = (text: string): string => {
  const words = wordsOf(text);
  const known = words.flatMap((word) => ABBREVIATIONS.get(word) ?? []);
  return ` ${[...words.map(soundsLike), ...known.map(soundsLike), ...digitsIn(words)].join(" ")} `;
};

export function decodeStreets({ precision, places, columns }: StreetsFile): StreetIndex {
  const scale = 10 ** precision;
  const slugs = places.map((place) => wordsOf(place).join("-"));
  const searchablePlaces = places.map(searchable);
  const uses = new Map<string, number>();
  return columns.name.map((name, i) => {
    const placeIndex = columns.place[i]!;
    const steps = columns.points[i]!;
    const points: LngLat[] = [];
    let x = 0;
    let y = 0;
    for (let k = 0; k < steps.length; k += 2) {
      x += steps[k]!;
      y += steps[k + 1]!;
      points.push([x / scale, y / scale]);
    }
    const slug = `${wordsOf(name).join("-")}~${slugs[placeIndex]!}`;
    const use = (uses.get(slug) ?? 0) + 1; // namesakes far apart in one neighborhood
    uses.set(slug, use);
    const street = { id: use === 1 ? slug : `${slug}~${use}`, name, place: places[placeIndex]!, points };
    return { name: searchable(name), place: searchablePlaces[placeIndex]!, street };
  });
}

export const findStreet = (index: StreetIndex, id: string): Street | undefined => index.find(({ street }) => street.id === id)?.street;

/** The streets that hold every word of the query, or the start of it, in their name or place. The best match comes first. */
function match(index: StreetIndex, words: readonly string[], limit: number): Street[] {
  const alternatives = words.map((word) =>
    [soundsLike(word), ABBREVIATIONS.get(word), NUMBERS.get(word), isNumber(word) ? Number(word) : undefined].flatMap((form) =>
      form === undefined ? [] : [typeof form === "string" ? ` ${soundsLike(form)}` : ` ${form} `], // a number only as a whole
    ),
  );
  const phrase = ` ${words.map(soundsLike).join(" ")}`;
  const found: { street: Street; score: number }[] = [];
  for (const { name, place, street } of index) {
    let score = 0;
    const matches = alternatives.every((forms) => {
      const inName = forms.some((form) => name.includes(form));
      if (!inName && !forms.some((form) => place.includes(form))) return false;
      if (inName) score += 10;
      const whole = forms.map((form) => `${form.trimEnd()} `);
      if (whole.some((form) => name.includes(form) || place.includes(form))) score += 4;
      return true;
    });
    if (matches) found.push({ street, score: score + (name === `${phrase} ` ? 4 : name.includes(phrase) ? 3 : 0) });
  }
  // The file lists streets with the most addresses first, and sorting keeps that order among equals.
  return found.sort((a, b) => b.score - a.score).slice(0, limit).map(({ street }) => street);
}

export function searchStreets(index: StreetIndex, query: string, limit: number): Street[] {
  const typed = wordsOf(query);
  const words = typed.filter((word, i) => i === typed.length - 1 || !FILLERS.has(word));
  if (words.join("").length < 2) return [];
  const names = words.filter((word) => !isNumber(word));
  const attempts = [
    words,
    [...names.filter((word) => !NUMBERS.has(word) && word !== "e"), ...digitsIn(typed)], // "Rua vinte e três" for Rua 23
    names, // an address with its house number or postal code, which the index does not have
  ];
  for (const attempt of attempts) {
    const found = attempt.length > 0 ? match(index, attempt, limit) : [];
    if (found.length > 0) return found;
  }
  return [];
}
