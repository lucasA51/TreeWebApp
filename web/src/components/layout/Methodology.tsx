"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { getHexagonAreaAvg } from "h3-js";
import { BookOpen, X } from "lucide-react";
import type { ReactNode } from "react";
import { ProvenanceBadges } from "@/components/map/MapLegend";
import { RichText } from "@/i18n/RichText";
import { useI18n } from "@/i18n/useI18n";
import type { CityData } from "@/lib/data";
import { selectActiveCity, useMapStore } from "@/store/useMapStore";
import type { ClimateSeries, H3CellRecord } from "@/types/spatial";

/** Under the AGPL, whoever puts a changed version online must offer its source: link to that version's code here. */
const SOURCE_URL = "https://github.com/lucasA51/arbor";

/** Opens a drawer with the methods and the active city's sources. */
export function MethodologyButton({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  const { title } = t.methodology;
  return (
    <Dialog.Root>
      {compact ? (
        <Dialog.Trigger aria-label={title} title={title} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-raised hover:text-ink">
          <BookOpen aria-hidden className="size-4" />
        </Dialog.Trigger>
      ) : (
        <Dialog.Trigger className="flex h-12 w-full items-center gap-2 border-t border-line px-5 text-sm text-ink hover:bg-raised">
          <BookOpen aria-hidden className="size-4 text-muted" />
          {title}
        </Dialog.Trigger>
      )}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Dialog.Content
          aria-describedby={undefined}
          className="drawer fixed inset-x-0 bottom-0 z-50 flex h-[92dvh] flex-col rounded-t-2xl border-t border-line bg-panel shadow-2xl outline-none lg:inset-y-0 lg:left-auto lg:right-0 lg:h-auto lg:w-120 lg:rounded-none lg:border-l lg:border-t-0"
        >
          <div className="flex shrink-0 items-center border-b border-line py-1 pl-5 pr-1">
            <Dialog.Title className="flex-1 text-base font-semibold text-ink">{title}</Dialog.Title>
            <Dialog.Close aria-label={t.close} className="grid size-11 place-items-center rounded-lg text-muted hover:bg-raised hover:text-ink">
              <X aria-hidden className="size-5" />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">
            <Content />
          </div>
          {/* The one at the top is out of a thumb's reach on a phone. */}
          <div className="shrink-0 border-t border-line p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden">
            <Dialog.Close className="h-11 w-full rounded-lg bg-raised text-sm font-medium text-ink">{t.close}</Dialog.Close>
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
  const { t, integer, fixed, significant } = useI18n();
  const { temperature, hexagons, priority, care, sources, code } = t.methodology;
  const city = useMapStore(selectActiveCity);
  const cityData = useMapStore((state) => state.cityData);
  const climate = useMapStore((state) => state.climate);
  const grid = useMapStore((state) => state.cityIndex?.grid) ?? [];
  const goal = useMapStore((state) => state.cityIndex?.tree_goal);
  if (!city || !cityData) return <p className="py-4 text-sm text-muted">{t.loading}</p>;
  const { metrics } = cityData;
  const periods = metrics.provenance.green_change_pct?.capture_date?.split(" to ");
  const { green_change_pct: greenLimits, heat_change_delta_t: heatLimits } = metrics.tercile_breaks;
  const change = periods?.[1] && greenLimits && heatLimits ? [care.change(periods[0]!, periods[1], integer(greenLimits[1]), fixed(heatLimits[1], 1))] : [];
  const sizes = grid.map(({ resolution }) => hexagons.size(significant(getHexagonAreaAvg(resolution, "km2"), 2), integer(resolution)));

  return (
    <>
      <Section title={temperature.title}>
        <p>
          <RichText>{temperature.body}</RichText>
        </p>
        <TemperatureExample cityName={city.name} cityData={cityData} climate={climate} />
        <p>{temperature.layer}</p>
      </Section>

      <Section title={hexagons.title}>
        <p>
          <RichText>{hexagons.body(sizes.join(", "))}</RichText>
        </p>
        <ul className="list-disc space-y-1 pl-4">
          <li>{hexagons.satellite}</li>
          <li>{hexagons.census}</li>
          <li>{hexagons.trees}</li>
        </ul>
        <p>{hexagons.empty}</p>
      </Section>

      <Section title={priority.title}>
        <p>{priority.body}</p>
        <p className="rounded-lg border border-line bg-surface px-3 py-2 text-ink">{priority.formula}</p>
        <p>{priority.scale}</p>
        <PriorityExample cityData={cityData} />
        <p>{priority.limits}</p>
      </Section>

      <Section title={care.title}>
        <ul className="list-disc space-y-1 pl-4">
          {[...(goal ? [care.goal(integer(goal.min_trees), integer(goal.target_pct))] : []), ...(metrics.income_groups?.length ? [care.income] : []), care.cities, care.correlation, ...(metrics.canopy_cooling ? [care.planting] : []), ...(goal ? [care.week(integer(goal.min_trees))] : []), ...change, care.canopy].map((text) => (
            <li key={text}>
              <RichText>{text}</RichText>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={sources(city.name)}>
        <ProvenanceBadges provenance={[...Object.values(metrics.provenance), ...Object.values(metrics.context_provenance)]} />
      </Section>

      <Section title={code.title}>
        <p>
          <RichText>{code.body}</RichText>
        </p>
        <p>{code.data}</p>
        <p className="flex flex-wrap items-center gap-x-3">
          <span>© 2026 Lucas Santos</span>
          <OutsideLink href={SOURCE_URL}>{code.source}</OutsideLink>
          <OutsideLink href={`${SOURCE_URL}/blob/main/LICENSE`}>{code.license}</OutsideLink>
        </p>
      </Section>
    </>
  );
}

function OutsideLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="py-2 text-soft underline decoration-edge underline-offset-2 hover:text-ink">
      {children}
    </a>
  );
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** The city's own figures, to show how far apart the two temperatures are. */
function TemperatureExample({ cityName, cityData, climate }: { cityName: string; cityData: CityData; climate: ClimateSeries | null }) {
  const { t, fixed } = useI18n();
  const builtUp = [...cityData.cells.values()].flatMap(({ resolution, impervious_pct, lst_celsius }) =>
    resolution === cityData.finestResolution && lst_celsius !== null && (impervious_pct ?? 0) >= 50 ? [lst_celsius] : [],
  );
  if (builtUp.length === 0 || !climate) return null;
  const air = mean(climate.climatology.map((month) => month.temperature_max_c));
  return (
    <p>
      <RichText>{t.methodology.temperature.example(cityName, fixed(mean(builtUp), 0), fixed(air, 0))}</RichText>
    </p>
  );
}

const byPriority = (a: H3CellRecord, b: H3CellRecord) => (b.priority_planting_score ?? -1) - (a.priority_planting_score ?? -1);

/** The formula worked through for the city's top hexagon. */
function PriorityExample({ cityData }: { cityData: CityData }) {
  const { t, data, fixed, integer, metric } = useI18n();
  const [top] = [...cityData.cells.values()].filter((cell) => cell.resolution === cityData.finestResolution).sort(byPriority);
  if (!top?.priority_planting_score || top.uhi_anomaly_delta_t === null || top.population_density === null || top.canopy_cover_pct === null) {
    return null;
  }
  const heat = metric("uhi_anomaly_delta_t", top.uhi_anomaly_delta_t);
  const bare = fixed(100 - top.canopy_cover_pct, 0);
  return (
    <p>
      <RichText>{t.methodology.priority.example(data(top.neighborhood_name), heat, integer(top.population_density), bare)}</RichText>
    </p>
  );
}
