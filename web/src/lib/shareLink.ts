import type { LayerId } from "@/components/map/layers";
import type { Camera } from "@/lib/geometry";

/** What a link opens. It stands after the # of the address, which browsers never send to a server. */
export interface SharedView {
  city: string | null;
  layers: LayerId[] | null;
  camera: Camera | null;
  neighborhoodId: string | null;
  streetId: string | null;
}

const LAYER_IDS: readonly LayerId[] = ["arborization", "canopy", "heat", "bivariate", "incomeHeat", "priority", "change", "trees"];

/** "-2.53,-44.3,14.2" as a camera, or null for anything that is not a place on Earth. */
function parseCamera(text: string | null): Camera | null {
  const numbers = text?.split(",").map((part) => (part.trim() === "" ? NaN : Number(part))) ?? [];
  if (numbers.length !== 3 || !numbers.every(Number.isFinite)) return null;
  const [lat, lng, zoom] = numbers as [number, number, number];
  return Math.abs(lat) <= 85 && Math.abs(lng) <= 180 && zoom >= 0 && zoom <= 24 ? { center: [lng, lat], zoom } : null;
}

export function parseLink(hash: string): SharedView {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const layers = params.get("layers")?.split(",");
  return {
    city: params.get("city"),
    layers: layers ? LAYER_IDS.filter((id) => layers.includes(id)) : null,
    camera: parseCamera(params.get("at")),
    neighborhoodId: params.get("area"),
    streetId: params.get("street"),
  };
}

export function formatLink({ city, layers, camera, neighborhoodId, streetId }: SharedView): string {
  const parts: [string, string | null | undefined][] = [
    ["city", city],
    ["layers", layers?.join(",")],
    ["at", camera && [camera.center[1].toFixed(5), camera.center[0].toFixed(5), camera.zoom.toFixed(2)].join(",")],
    ["area", neighborhoodId],
    ["street", streetId],
  ];
  // Commas and tildes are fine after the #, and easier to read than their codes.
  const encode = (value: string) => encodeURIComponent(value).replaceAll("%2C", ",");
  return `#${parts.flatMap(([key, value]) => (value === null || value === undefined ? [] : [`${key}=${encode(value)}`])).join("&")}`;
}
