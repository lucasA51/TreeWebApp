"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { getHexagonAreaAvg } from "h3-js";
import { BookOpen, X } from "lucide-react";
import type { ReactNode } from "react";
import { METRIC_TEXT } from "@/components/map/layers";
import { ProvenanceBadges } from "@/components/map/MapLegend";
import type { CityData } from "@/lib/data";
import { selectActiveCity, useMapStore } from "@/store/useMapStore";
import type { ClimateSeries, H3CellRecord } from "@/types/spatial";

const TITLE = "Methodology and data sources";

/** Opens a drawer with the methods and the active city's sources. */
export function MethodologyButton({ compact = false }: { compact?: boolean }) {
  return (
    <Dialog.Root>
      {compact ? (
        <Dialog.Trigger aria-label={TITLE} title={TITLE} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-raised hover:text-ink">
          <BookOpen aria-hidden className="size-4" />
        </Dialog.Trigger>
      ) : (
        <Dialog.Trigger className="flex h-12 w-full items-center gap-2 border-t border-line px-5 text-sm text-ink hover:bg-raised">
          <BookOpen aria-hidden className="size-4 text-muted" />
          {TITLE}
        </Dialog.Trigger>
      )}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Dialog.Content
          aria-describedby={undefined}
          className="drawer fixed inset-x-0 bottom-0 z-50 flex h-[92dvh] flex-col rounded-t-2xl border-t border-line bg-panel shadow-2xl outline-none lg:inset-y-0 lg:left-auto lg:right-0 lg:h-auto lg:w-120 lg:rounded-none lg:border-l lg:border-t-0"
        >
          <div className="flex shrink-0 items-center border-b border-line py-1 pl-5 pr-1">
            <Dialog.Title className="flex-1 text-base font-semibold text-ink">{TITLE}</Dialog.Title>
            <Dialog.Close aria-label="Close" className="grid size-11 place-items-center rounded-lg text-muted hover:bg-raised hover:text-ink">
              <X aria-hidden className="size-5" />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">
            <Content />
          </div>
          {/* The one at the top is out of a thumb's reach on a phone. */}
          <div className="shrink-0 border-t border-line p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden">
            <Dialog.Close className="h-11 w-full rounded-lg bg-raised text-sm font-medium text-ink">Close</Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-b border-line py-4 last:border-b-0">
      <h3 className="font-serif text-finding text-ink">{title}</h3>
      <div className="mt-1.5 space-y-2 text-sm leading-relaxed text-muted [&_strong]:font-medium [&_strong]:text-ink">{children}</div>
    </section>
  );
}

function Content() {
  const city = useMapStore(selectActiveCity);
  const cityData = useMapStore((state) => state.cityData);
  const climate = useMapStore((state) => state.climate);
  const grid = useMapStore((state) => state.cityIndex?.grid) ?? [];
  if (!city || !cityData) return <p className="py-4 text-sm text-muted">Loading data…</p>;
  const { metrics } = cityData;

  return (
    <>
      <Section title="Ground temperature is not air temperature">
        <p>
          A weather station measures the <strong>air</strong>, in the shade, about 1.5 m above the ground. The satellite
          measures the <strong>surface</strong> it sees: roofs, asphalt, soil and treetops. In the sun, bare surfaces get far
          hotter than the air, so the two numbers can’t be swapped.
        </p>
        <TemperatureExample cityName={city.name} cityData={cityData} climate={climate} />
        <p>
          The heat layer shows how each hexagon differs from the mean of all land in the municipality, including forest and
          farmland. It comes from cloud-free mornings in the dry season and says nothing about nights.
        </p>
      </Section>

      <Section title="Why hexagons">
        <p>
          Census tracts, satellite pixels and mapped trees have different shapes and sizes. Everything is joined onto one grid,
          Uber’s <strong>H3</strong>, so that it can be compared. Zooming in switches to smaller hexagons:{" "}
          {grid.map(({ resolution }) => `about ${getHexagonAreaAvg(resolution, "km2").toPrecision(2)} km² at level ${resolution}`).join(", ")}.
        </p>
        <ul className="list-disc space-y-1 pl-4">
          <li>Satellite values are the average of the pixels on dry land inside the hexagon.</li>
          <li>
            Census counts are shared out by area: a hexagon that covers a third of a tract gets a third of its people and block
            faces.
          </li>
          <li>Each mapped tree is counted in the hexagon it stands in.</li>
        </ul>
        <p>Hexagons with too little land, or too few block faces, are left empty instead of showing an unreliable number.</p>
      </Section>

      <Section title="Planting priority">
        <p>The score is high where the ground is hot, many people live, and there is little canopy to protect them:</p>
        <p className="rounded-lg border border-line bg-surface px-3 py-2 text-ink">
          heat above the city mean × residents per km² × share of land without canopy
        </p>
        <p>
          The highest hexagon of each size is set to 100 and the others are scaled to it. Hexagons cooler than the mean score 0.
        </p>
        <PriorityExample cityData={cityData} />
        <p>
          It does not know whether there is room to plant, who owns the land, or what is under the pavement. Use it to decide
          where to look first.
        </p>
      </Section>

      <Section title="Reading the numbers with care">
        <ul className="list-disc space-y-1 pl-4">
          <li>
            <strong>Between cities:</strong> heat is relative to each city’s own mean and priority to its own top hexagon, so
            neither says which city is hotter or needs trees more. The satellite images can also be from different months.
          </li>
          <li>
            <strong>Correlation:</strong> a strong link between canopy and cooler ground doesn’t prove that trees are the only
            cause. Built-up areas have both fewer trees and more asphalt.
          </li>
          <li>
            <strong>Canopy cover</strong> is any dense green vegetation, so it can include tall grass and crops, and misses trees that
            have dropped their leaves.
          </li>
        </ul>
      </Section>

      <Section title={`Data sources for ${city.name}`}>
        <ProvenanceBadges provenance={[...Object.values(metrics.provenance), ...Object.values(metrics.context_provenance)]} />
      </Section>
    </>
  );
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** The city's own figures, to show how far apart the two temperatures are. */
function TemperatureExample({ cityName, cityData, climate }: { cityName: string; cityData: CityData; climate: ClimateSeries | null }) {
  const builtUp = [...cityData.cells.values()].flatMap(({ resolution, impervious_pct, lst_celsius }) =>
    resolution === cityData.finestResolution && lst_celsius !== null && (impervious_pct ?? 0) >= 50 ? [lst_celsius] : [],
  );
  if (builtUp.length === 0 || !climate) return null;
  return (
    <p>
      In {cityName}, the ground in mostly built-up hexagons averaged <strong>{mean(builtUp).toFixed(0)}&nbsp;°C</strong> when the
      satellite passed, in the middle of the morning. The air’s daily high, reached in the afternoon, averages{" "}
      <strong>{mean(climate.climatology.map((month) => month.temperature_max_c)).toFixed(0)}&nbsp;°C</strong> over the year.
    </p>
  );
}

const byPriority = (a: H3CellRecord, b: H3CellRecord) => (b.priority_planting_score ?? -1) - (a.priority_planting_score ?? -1);

/** The formula worked through for the city's top hexagon. */
function PriorityExample({ cityData }: { cityData: CityData }) {
  const [top] = [...cityData.cells.values()].filter((cell) => cell.resolution === cityData.finestResolution).sort(byPriority);
  if (!top?.priority_planting_score || top.uhi_anomaly_delta_t === null || top.population_density === null || top.canopy_cover_pct === null) {
    return null;
  }
  return (
    <p>
      The top hexagon here is in <strong>{top.neighborhood_name}</strong>:{" "}
      {METRIC_TEXT.uhi_anomaly_delta_t!.format(top.uhi_anomaly_delta_t)} × {top.population_density.toLocaleString("en")} residents per km² ×{" "}
      {(100 - top.canopy_cover_pct).toFixed(0)}% without canopy.
    </p>
  );
}
