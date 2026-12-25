import { NetworkFirst, type PrecacheEntry, Serwist, type SerwistPlugin } from "serwist";
import { respondWithRange } from "@/service-worker/rangeCache";

declare const self: ServiceWorkerGlobalScope & { __SW_MANIFEST: (PrecacheEntry | string)[] };

/**
 * Next.js passes a web worker its start-up settings after the # of its address. A stored response
 * brings its own address, without that part, but a new one takes the address that was asked for.
 */
const keepWorkerAddress: SerwistPlugin["cachedResponseWillBeUsed"] = async ({ event, cachedResponse }) =>
  cachedResponse && event instanceof FetchEvent && event.request.destination === "worker" ? new Response(cachedResponse.body, cachedResponse) : cachedResponse;

/**
 * The app itself is stored on the first visit. City data comes from the network whenever there is
 * one, so that metrics and map tiles always belong together, and from the last visit otherwise.
 */
new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  precacheOptions: { plugins: [{ cachedResponseWillBeUsed: keepWorkerAddress }] },
  // Start with the visit that installs the worker. An update waits until every tab is closed:
  // an open page still needs the files it was built with.
  clientsClaim: true,
  skipWaiting: false,
  runtimeCaching: [
    {
      matcher: ({ request }) => request.headers.has("range") && new URL(request.url).pathname.endsWith(".pmtiles"),
      handler: ({ event, request }) => respondWithRange(event, request),
    },
    {
      matcher: ({ url }) => url.pathname.endsWith(".json"),
      handler: new NetworkFirst({ cacheName: "city-data", networkTimeoutSeconds: 5 }),
    },
  ],
}).addEventListeners();
