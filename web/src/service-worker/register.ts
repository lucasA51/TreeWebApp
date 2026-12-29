import { FetchSource } from "pmtiles";
import { BASE_PATH } from "@/lib/basePath";

const supported = process.env.NODE_ENV === "production" && typeof navigator !== "undefined" && "serviceWorker" in navigator;

/**
 * What the page fetched before the worker took over, on the first visit. Asking for it again, mostly
 * from the browser's own cache, stores it, so the app works offline from the second visit on.
 */
let missed: Request[] | null = supported && !navigator.serviceWorker.controller ? [] : null;

export function noteFetch(url: string, headers?: HeadersInit): void {
  missed?.push(new Request(url, { headers }));
}

/** PMTiles' reader, noting each byte range. */
export class NotedSource extends FetchSource {
  override getBytes(...[offset, length, ...rest]: Parameters<FetchSource["getBytes"]>) {
    noteFetch(this.url, { range: `bytes=${offset}-${offset + length - 1}` });
    return super.getBytes(offset, length, ...rest);
  }
}

export function registerServiceWorker(): void {
  if (!supported) return;
  navigator.serviceWorker.addEventListener(
    "controllerchange",
    () => {
      const requests = missed ?? [];
      missed = null;
      for (const request of requests) fetch(request).catch(console.warn);
    },
    { once: true },
  );
  navigator.serviceWorker.register(`${BASE_PATH}/sw.js`).catch(console.error);
}
