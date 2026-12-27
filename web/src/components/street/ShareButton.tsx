import { Check, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/useI18n";
import { selectLink, useMapStore } from "@/store/useMapStore";

const FEEDBACK_MS = 2500;

/** Shares a link to what the map shows: through the system's own menu on touch screens, and by copying it elsewhere. */
export function ShareButton({ className = "" }: { className?: string }) {
  const { t } = useI18n();
  const [outcome, setOutcome] = useState<"copied" | "copyFailed" | null>(null);

  useEffect(() => {
    if (!outcome) return;
    const timer = setTimeout(() => setOutcome(null), FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [outcome]);

  const share = async () => {
    const url = new URL(selectLink(useMapStore.getState()), window.location.href).href;
    if ("share" in navigator && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return; // closed without sharing
        console.warn(error);
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setOutcome("copied");
    } catch (error) {
      console.warn(error);
      window.history.replaceState(window.history.state, "", url); // so that it can be copied from there
      setOutcome("copyFailed");
    }
  };

  const Icon = outcome === "copied" ? Check : Share2;
  return (
    <span className="relative block shrink-0">
      <button
        type="button"
        aria-label={t.street.share}
        title={t.street.share}
        onClick={() => void share()}
        className={`grid size-9 place-items-center rounded-lg text-muted hover:bg-raised hover:text-ink ${className}`}
      >
        <Icon aria-hidden className="size-4" />
      </button>
      <span
        role="status"
        className={`pointer-events-none absolute right-0 top-full z-20 mt-1 whitespace-nowrap rounded-lg border border-edge bg-raised px-2.5 py-1.5 text-xs text-ink shadow-float ${outcome ? "" : "invisible"}`}
      >
        {outcome && t.street[outcome]}
      </span>
    </span>
  );
}
