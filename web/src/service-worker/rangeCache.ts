/**
 * Offline copies of the byte ranges that PMTiles reads. The Cache API refuses partial (206)
 * responses, so each range is stored as a complete response under the file's URL plus the range.
 */

export const RANGE_CACHE = "map-ranges";
const MAX_RANGES = 500; // most are under 100 KB
const PATIENCE_MS = 5000;
const RANGE_PARAM = "range";

type RangeStore = Pick<Cache, "keys" | "match" | "put" | "delete">;

export function rangeKey(request: Request): string {
  const url = new URL(request.url);
  url.searchParams.set(RANGE_PARAM, request.headers.get("range") ?? "");
  return url.href;
}

const fileOf = (key: string) => key.slice(0, key.lastIndexOf(`${RANGE_PARAM}=`));
/** A file starts with its header and directory, without which no other range can be found. */
const isStart = (key: string) => new URL(key).searchParams.get(RANGE_PARAM)?.startsWith("bytes=0-") ?? false;

export async function storeRange(cache: RangeStore, key: string, response: Response, maxRanges = MAX_RANGES): Promise<void> {
  const complete = new Response(await response.arrayBuffer(), { status: 200, headers: response.headers });
  const stored = (await cache.keys()).map(({ url }) => url); // oldest first

  // Ranges from two versions of a file do not fit together.
  const sameFile = stored.filter((url) => fileOf(url) === fileOf(key));
  const previous = sameFile.length > 0 ? await cache.match(sameFile.at(-1)!) : undefined;
  const replaced = previous !== undefined && previous.headers.get("etag") !== response.headers.get("etag") ? sameFile : [];

  const kept = stored.filter((url) => url !== key && !replaced.includes(url));
  const surplus = kept.filter((url) => !isStart(url)).slice(0, Math.max(0, kept.length + 1 - maxRanges));

  // Deleting the old entry first moves the range to the end of the line.
  await Promise.all([key, ...replaced, ...surplus].map((url) => cache.delete(url)));
  await cache.put(key, complete);
}

const asPartial = (stored: Response) => new Response(stored.body, { status: 206, statusText: "Partial Content", headers: stored.headers });

let writes: Promise<void> = Promise.resolve();

/** The network's answer, or the stored range when the network fails or takes too long. */
export async function respondWithRange(event: ExtendableEvent, request: Request): Promise<Response> {
  const cache = await caches.open(RANGE_CACHE);
  const key = rangeKey(request);
  const network = fetch(request).then((response) => {
    if (response.status === 206) {
      const copy = response.clone();
      // One at a time: each write looks at what the others stored.
      writes = writes.then(() => storeRange(cache, key, copy)).catch(console.error);
      event.waitUntil(writes);
    }
    return response;
  });
  const stored = await cache.match(key);
  if (!stored) return network;
  const tooSlow = new Promise<null>((resolve) => setTimeout(resolve, PATIENCE_MS, null));
  return (await Promise.race([network.catch(() => null), tooSlow])) ?? asPartial(stored);
}
