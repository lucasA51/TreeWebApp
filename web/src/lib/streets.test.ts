import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { decodeStreets, findStreet, searchStreets } from "@/lib/streets";
import type { CityIndex, StreetsFile } from "@/types/spatial";

const file = (streets: [name: string, place: string, points?: number[]][]): StreetsFile => {
  const places = [...new Set(streets.map(([, place]) => place))];
  return {
    schema_version: 2,
    city_id: "test",
    provenance: { source: "", url: null, license: null, capture_date: null, retrieved_at: "", is_fixture: false },
    precision: 4,
    places,
    columns: {
      name: streets.map(([name]) => name),
      place: streets.map(([, place]) => places.indexOf(place)),
      points: streets.map(([, , points]) => points ?? [-443000, -25300]),
    },
  };
};

const index = decodeStreets(
  file([
    ["Rua São João", "Centro", [-443000, -25300, 100, 0, 0, -50]],
    ["Avenida Doutor João Pessoa", "Jd América"],
    ["Rua Luís de Camões", "Centro"],
    ["Rua 23", "Turu"],
    ["Rua Vinte e Três", "Cohab"],
    ["Rua Dois", "Turu"],
    ["Rua 21", "Turu"],
    ["Rua 2", "Cohab"],
    ["2ª Travessa São João", "Centro"],
    ["Rua Constructor", "Turu"],
    ["Rua Bela", "Turu"],
    ["Rua Bela", "Turu"],
  ]),
);
const search = (query: string) => searchStreets(index, query, 10).map(({ name, place }) => `${name}, ${place}`);

describe("searchStreets", () => {
  it("ignores accents, capitals, small words and the order of the words", () => {
    expect(search("SAO JOAO")[0]).toBe("Rua São João, Centro");
    expect(search("rua de são joão")[0]).toBe("Rua São João, Centro");
    expect(search("camoes luis")).toEqual(["Rua Luís de Camões, Centro"]);
    expect(search("constructor")).toEqual(["Rua Constructor, Turu"]);
  });

  it("finds names from their beginnings, abbreviations and other spellings", () => {
    expect(search("av dr joao pes")).toEqual(["Avenida Doutor João Pessoa, Jd América"]);
    expect(search("joao pessoa jardim america")).toEqual(["Avenida Doutor João Pessoa, Jd América"]);
    expect(search("luiz de camoens")).toEqual([]);
    expect(search("Luiz de Camões")).toEqual(["Rua Luís de Camões, Centro"]);
    expect(search("2a travessa")).toEqual(["2ª Travessa São João, Centro"]);
  });

  it("reads numbers in words and in digits, and puts the exact one first", () => {
    expect(search("rua 23")).toEqual(["Rua 23, Turu", "Rua Vinte e Três, Cohab"]);
    expect(search("rua vinte e tres turu")).toEqual(["Rua 23, Turu"]);
    expect(search("rua 02").slice(0, 2).sort()).toEqual(["Rua 2, Cohab", "Rua Dois, Turu"]);
    expect(search("rua dois cohab")).toEqual(["Rua 2, Cohab"]);
  });

  it("uses the neighborhood, and drops a house number that no street has", () => {
    expect(search("bela turu")).toEqual(["Rua Bela, Turu", "Rua Bela, Turu"]);
    expect(search("Rua Bela, 1450")).toHaveLength(2);
    expect(search("rua que nao existe")).toEqual([]);
    expect(search("r")).toEqual([]);
  });
});

describe("decodeStreets", () => {
  it("adds up the steps between points", () => {
    expect(index[0]!.street.points).toEqual([[-44.3, -2.53], [-44.29, -2.53], [-44.29, -2.535]]);
  });

  it("gives namesakes their own ids, which find them again", () => {
    expect(new Set(index.map(({ street }) => street.id)).size).toBe(index.length);
    expect(findStreet(index, "rua-bela~turu~2")).toBe(index[11]!.street);
    expect(findStreet(index, "rua-feia~turu")).toBeUndefined();
  });

  const read = <T>(path: string) => JSON.parse(readFileSync(new URL(`../../public/data/${path}`, import.meta.url), "utf8")) as T;

  it.each(read<CityIndex>("cities.json").cities.map(({ id }) => id))("reads the published file of %s", (city) => {
    const streets = decodeStreets(read<StreetsFile>(`${city}/${city}_streets.json`));
    const { name } = streets[0]!.street; // the street with the most addresses
    const typed = name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    expect(searchStreets(streets, typed, 5)[0]!.name).toBe(name);
  });
});
