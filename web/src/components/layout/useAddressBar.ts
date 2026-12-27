import { useEffect } from "react";
import { selectLink, useMapStore } from "@/store/useMapStore";

/** Safari allows a page only 100 changes of its address in 30 seconds. */
const DELAY_MS = 400;

/** Keep the page's address up to date with what it shows, so that it can be copied, bookmarked and reloaded. */
export function useAddressBar() {
  useEffect(() => {
    let written: string | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const write = () => {
      const state = useMapStore.getState();
      if (!state.cityData) return;
      const link = selectLink(state);
      // The view that the page opens with needs no address of its own.
      if (written !== null && link !== written) window.history.replaceState(window.history.state, "", link);
      written = link;
    };
    const unsubscribe = useMapStore.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(write, DELAY_MS);
    });
    // Another link pasted into the same tab. Our own changes do not fire this.
    const open = () => window.location.reload();
    window.addEventListener("hashchange", open);
    return () => {
      clearTimeout(timer);
      unsubscribe();
      window.removeEventListener("hashchange", open);
    };
  }, []);
}
