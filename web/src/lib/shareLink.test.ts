import { describe, expect, it } from "vitest";
import { formatLink, parseLink, type SharedView } from "@/lib/shareLink";

const NOTHING: SharedView = { city: null, layers: null, camera: null, neighborhoodId: null, streetId: null };

describe("share links", () => {
  it("open what they were made from", () => {
    const view: SharedView = {
      city: "test-city",
      layers: ["change", "trees"],
      camera: { center: [-44.30012, -2.53001], zoom: 14.25 },
      neighborhoodId: "centro",
      streetId: "rua-bela~turu~2",
    };
    const link = formatLink(view);
    expect(link).toBe("#city=test-city&layers=change,trees&at=-2.53001,-44.30012,14.25&area=centro&street=rua-bela~turu~2");
    expect(parseLink(link)).toEqual(view);
  });

  it("can hide every layer", () => {
    expect(parseLink(formatLink({ ...NOTHING, layers: [] })).layers).toEqual([]);
  });

  it("ignore what they cannot use", () => {
    expect(parseLink("")).toEqual(NOTHING);
    expect(parseLink("#layers=heat,nonsense").layers).toEqual(["heat"]);
    for (const at of ["1,2", "a,b,c", "95,0,3", "1,2,", "1,2,99", "Infinity,0,3"]) expect(parseLink(`#at=${at}`).camera).toBeNull();
  });
});
