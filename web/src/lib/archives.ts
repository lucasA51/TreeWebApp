import { PMTiles, Protocol } from "pmtiles";
import { NotedSource } from "@/service-worker/register";

/** Serves MapLibre's `pmtiles://` addresses. */
export const pmtilesProtocol = new Protocol();

/** The PMTiles file at this URL. Everyone who reads it shares one copy of its directory. */
export function openArchive(url: string): PMTiles {
  const opened = pmtilesProtocol.get(url);
  if (opened) return opened;
  const archive = new PMTiles(new NotedSource(url));
  pmtilesProtocol.add(archive);
  return archive;
}

/** The same file as the address of a MapLibre source. */
export function archiveSourceUrl(url: string): string {
  return `pmtiles://${openArchive(url).source.getKey()}`;
}
