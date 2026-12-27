"use client";

import { Search, X } from "lucide-react";
import { type KeyboardEvent, useDeferredValue, useId, useMemo, useRef, useState } from "react";
import { useI18n } from "@/i18n/useI18n";
import { loadStreets } from "@/lib/data";
import { searchStreets, type Street, type StreetIndex } from "@/lib/streets";
import { cellsOfStreet, useMapStore } from "@/store/useMapStore";

const MAX_RESULTS = 20;

/** The streets of the active city, once `load` has been called. */
function useStreetIndex() {
  const cityId = useMapStore((state) => state.activeCityId);
  const [answer, setAnswer] = useState<{ cityId: string; index: StreetIndex | null } | null>(null);
  const current = answer?.cityId === cityId ? answer : null;
  const load = () => {
    if (cityId === null || current?.index) return;
    loadStreets(cityId).then(
      (index) => setAnswer({ cityId, index }),
      (error: unknown) => {
        console.error(error);
        setAnswer({ cityId, index: null });
      },
    );
  };
  return { index: current?.index ?? null, failed: current !== null && current.index === null, load };
}

/**
 * A search field with its results in a list under it. The streets are loaded when it is first used, and the search runs
 * on the device: what is typed is never sent anywhere.
 */
export function StreetSearch({ floating, onChosen }: { /** The list lies over what follows, instead of filling the rest of the page. */ floating: boolean; onChosen?: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(!floating);
  const [active, setActive] = useState(0);
  const { index, failed, load } = useStreetIndex();
  const ready = useMapStore((state) => state.cityData !== null);
  const searched = useDeferredValue(query);
  const results = useMemo(() => (index ? searchStreets(index, searched, MAX_RESULTS) : []), [index, searched]);
  const isTyped = query.trim().length > 1;
  const isListed = open && isTyped && results.length > 0;

  const choose = (street: Street) => {
    useMapStore.getState().showStreet(street);
    setQuery("");
    if (floating) setOpen(false);
    inputRef.current?.blur();
    onChosen?.();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && floating) {
      setOpen(false);
      setQuery("");
      return;
    }
    if (!isListed || event.nativeEvent.isComposing) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      const next = (active + step + results.length) % results.length;
      setActive(next);
      document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter") {
      event.preventDefault();
      // While the list still answers an earlier query, its first line may not be what was asked for.
      const street = searched === query ? results[active] : undefined;
      if (street) choose(street);
    }
  };

  const message = failed ? t.street.failed : !isTyped ? t.street.hint : !index ? t.street.loading : results.length === 0 ? t.street.none : null;

  return (
    <div
      role="search"
      className={floating ? "relative" : "flex min-h-0 flex-1 flex-col"}
      onBlur={(event) => {
        if (floating && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <div className={`flex items-center gap-2 px-3 has-focus-visible:border-ink ${floating ? "glass h-10 rounded-xl" : "mx-3 h-12 shrink-0 rounded-lg border border-edge bg-surface"}`}>
        <Search aria-hidden className="size-4 shrink-0 text-muted" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label={t.street.find}
          aria-expanded={isListed}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={isListed ? `${id}-${active}` : undefined}
          placeholder={t.street.find}
          autoFocus={!floating}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          disabled={!ready}
          value={query}
          onFocus={() => {
            setOpen(true);
            load();
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            setOpen(true);
            load();
          }}
          onKeyDown={onKeyDown}
          // 16px text on phones: Safari zooms the page into anything smaller.
          className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none! placeholder:text-muted disabled:opacity-50 lg:text-ui"
        />
        {query && (
          <button
            type="button"
            aria-label={t.street.clearSearch}
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className="-mr-2 grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:text-ink max-lg:size-11"
          >
            <X aria-hidden className="size-4" />
          </button>
        )}
      </div>
      <div
        className={
          floating
            ? `absolute inset-x-0 top-full z-10 mt-1.5 max-h-80 overflow-y-auto overscroll-contain rounded-xl border border-edge bg-panel shadow-float ${open ? "" : "hidden"}`
            : "mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain"
        }
        // Keep the focus in the field, so that a click on the list or its scrollbar does not close it.
        onMouseDown={(event) => event.preventDefault()}
      >
        <p role="status" className={message ? "text-pretty px-3.5 py-2.5 text-xs text-muted max-lg:px-5 max-lg:text-sm" : "sr-only"}>
          {message ?? t.street.found(results.length, String(results.length))}
        </p>
        <ul id={`${id}-list`} role="listbox" aria-label={t.street.results} className={isTyped && results.length > 0 ? "p-1.5" : "hidden"}>
          {results.map((street, i) => (
            <li
              key={street.id}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              onClick={() => choose(street)}
              onPointerMove={() => setActive(i)}
              className="flex cursor-pointer flex-col justify-center rounded-lg px-2 py-1.5 aria-selected:bg-raised max-lg:min-h-14 max-lg:px-3.5"
            >
              <span className="text-ui text-ink max-lg:text-base">{street.name}</span>
              <StreetPlace street={street} hasNamesake={results.some((other) => other !== street && other.name === street.name && other.place === street.place)} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Its neighborhood, and for one of two namesakes there also the nearest place that the map knows. */
function StreetPlace({ street, hasNamesake }: { street: Street; hasNamesake: boolean }) {
  const { t, data } = useI18n();
  const cityData = useMapStore((state) => state.cityData);
  const area = hasNamesake && cityData ? cityData.cells.get(cellsOfStreet(street, cityData)[0]!)?.neighborhood_name : undefined;
  return (
    <span className="text-xs text-muted max-lg:text-sm">
      {street.place}
      {area && area !== street.place && ` (${t.street.near(data(area))})`}
    </span>
  );
}
