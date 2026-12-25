import { describe, expect, it } from "vitest";
import { rangeKey, storeRange } from "./rangeCache";

/** Keeps entries in the order they were stored, as the Cache API does. */
function memoryCache() {
  const entries = new Map<string, Response>();
  return {
    entries,
    keys: async () => [...entries.keys()].map((url) => new Request(url)),
    match: async (url: RequestInfo | URL) => entries.get(String(url))?.clone(),
    put: async (url: RequestInfo | URL, response: Response) => void entries.set(String(url), response),
    delete: async (url: RequestInfo | URL) => entries.delete(String(url)),
  };
}

const FILE = "https://example.org/city_h3.pmtiles";
const key = (range: string, url = FILE) => rangeKey(new Request(url, { headers: { range: `bytes=${range}` } }));
const partial = (body: string, etag: string) => new Response(body, { status: 206, headers: { etag, "content-range": "bytes 0-3/9" } });

describe("storeRange", () => {
  it("stores a partial response as a complete one, headers included", async () => {
    const cache = memoryCache();
    await storeRange(cache, key("0-3"), partial("abcd", '"1"'));
    const stored = cache.entries.get(key("0-3"))!;
    expect(stored.status).toBe(200);
    expect(stored.headers.get("content-range")).toBe("bytes 0-3/9");
    expect(await stored.text()).toBe("abcd");
  });

  it("drops the other ranges of a file that changed, and no other file's", async () => {
    const cache = memoryCache();
    const other = key("0-3", "https://example.org/other.pmtiles");
    await storeRange(cache, other, partial("x", '"1"'));
    await storeRange(cache, key("0-3"), partial("a", '"1"'));
    await storeRange(cache, key("4-7"), partial("b", '"1"'));
    await storeRange(cache, key("0-3"), partial("c", '"2"'));
    expect([...cache.entries.keys()]).toEqual([other, key("0-3")]);
  });

  it("drops the oldest ranges beyond the limit but keeps the start of each file", async () => {
    const cache = memoryCache();
    for (const range of ["0-3", "4-5", "6-7"]) await storeRange(cache, key(range), partial("a", '"1"'), 3);
    await storeRange(cache, key("4-5"), partial("a", '"1"'), 3); // seen again, so no longer the oldest
    await storeRange(cache, key("8-9"), partial("a", '"1"'), 3);
    expect([...cache.entries.keys()]).toEqual([key("0-3"), key("4-5"), key("8-9")]);
  });
});
