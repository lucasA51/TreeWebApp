import { useEffect, useMemo, useState } from "react";
import { COLORS } from "@/components/charts/echarts";
import { NeighborhoodSelect } from "@/components/panels/NeighborhoodSelect";
import { useI18n } from "@/i18n/useI18n";
import { type ForecastDay, loadForecast } from "@/lib/forecast";
import { boundsOf, type Point } from "@/lib/geometry";
import { selectActiveCity, useMapStore } from "@/store/useMapStore";

/** Below this, the sun is too weak for shade to be felt. */
const SMALL_GAIN = 0.5;

const COLUMNS = "grid grid-cols-[4.5rem_minmax(0,1fr)_3rem_3rem] items-center gap-x-2.5";

type Answer = { place: Point; days: ForecastDay[] | null };

/** The coming week at a place. Undefined while it loads, null if it cannot be had. */
function useForecast(place: Point | null, attempt: number): ForecastDay[] | null | undefined {
  const [answer, setAnswer] = useState<Answer | null>(null);
  useEffect(() => {
    if (!place) return;
    let isCurrent = true;
    const show = (days: ForecastDay[] | null) => {
      if (isCurrent) setAnswer({ place, days });
    };
    loadForecast(place).then(show, (error: unknown) => {
      console.warn(error);
      show(null);
    });
    return () => {
      isCurrent = false;
    };
  }, [place, attempt]);
  return answer?.place === place ? answer?.days : undefined;
}

/** The middle of the street found last, or else of the chosen neighborhood or the city. */
function usePlace(): Point | null {
  const city = useMapStore(selectActiveCity);
  const cityData = useMapStore((state) => state.cityData);
  const neighborhoodId = useMapStore((state) => state.neighborhoodId);
  const street = useMapStore((state) => state.street);
  return useMemo(() => {
    if (!city || !cityData) return null;
    if (neighborhoodId === null) return street?.points[Math.floor(street.points.length / 2)] ?? city.center;
    const cells = [...cityData.cells.values()].filter((cell) => cell.neighborhood_id === neighborhoodId);
    const bounds = boundsOf(cells.map((cell) => cell.h3_index));
    return bounds ? [(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2] : city.center;
  }, [city, cityData, neighborhoodId, street]);
}

/** How hot this week feels in the sun, beside how it would feel under the trees that the national goal asks for. */
export function WeekForecast() {
  const i18n = useI18n();
  const { week: t, heat, reload } = i18n.t;
  const [attempt, setAttempt] = useState(0);
  const place = usePlace();
  const days = useForecast(place, attempt);
  const city = useMapStore(selectActiveCity);
  const goal = useMapStore((state) => state.cityIndex?.tree_goal);
  const neighborhoodId = useMapStore((state) => state.neighborhoodId);
  const neighborhood = useMapStore((state) => state.cityData?.neighborhoods.find(({ id }) => id === neighborhoodId));
  const street = useMapStore((state) => state.street);
  const { setNeighborhood } = useMapStore.getState();
  if (!goal || !city) return null;

  const percent = (value: number) => `${i18n.fixed(value, 0)}%`;
  const trees = i18n.integer(goal.min_trees);
  const share = neighborhood ? neighborhood.residents_near_trees_pct : goal.cities[city.id]?.pct;
  return (
    <section aria-label={t.title} className="space-y-3 border-b border-line px-5 pb-5 pt-4" data-testid="week-forecast">
      <h2 className="text-xs font-medium text-muted">{t.title}</h2>
      <div className="flex">
        <NeighborhoodSelect label={heat.area} emptyLabel={street?.name ?? city.name} value={neighborhoodId} onChange={setNeighborhood} />
      </div>
      {days === undefined && (
        <div aria-hidden>
          <div className="skeleton h-12" />
          <div className="skeleton mt-3 h-24" />
          <div className="skeleton mt-3 h-54" />
        </div>
      )}
      {days === null && (
        <div className="flex items-center justify-between gap-3 text-ui text-muted">
          <p>{t.failed}</p>
          <button type="button" onClick={() => setAttempt(attempt + 1)} className="h-11 shrink-0 rounded-lg bg-raised px-3 font-medium text-ink hover:bg-edge lg:h-9">
            {reload}
          </button>
        </div>
      )}
      {days && <Week days={days} trees={trees} />}
      <p className="text-pretty text-xs text-muted">
        {share != null && <span className="text-soft">{t.share(percent(share), trees, percent(goal.target_pct))} </span>}
        {t.caveat}{" "}
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="text-soft underline decoration-edge underline-offset-2 hover:text-ink">
          {t.source}
        </a>
      </p>
    </section>
  );
}

function Week({ days, trees }: { days: readonly ForecastDay[]; trees: string }) {
  const { t: { week: t }, fixed, day, hour } = useI18n();
  const today = days[0]!;
  const hottest = days.reduce((top, each) => (each.sun > top.sun ? each : top));
  // Rounded before the difference is taken, so that it agrees with the two numbers as shown.
  const gain = ({ sun, shade }: ForecastDay) => Number((Number(sun.toFixed(1)) - Number(shade.toFixed(1))).toFixed(1));
  const best = days.reduce((top, each) => (gain(each) > gain(top) ? each : top));
  const degrees = (value: number) => `${fixed(value, 1)}°`;

  const low = Math.floor(Math.min(...days.map(({ shade }) => shade))) - 0.5;
  const high = Math.ceil(Math.max(...days.map(({ sun }) => sun))) + 0.5;
  const position = (value: number) => (100 * (value - low)) / (high - low);
  const tiles = [
    { key: "sun", label: t.sun, note: t.sunNote, value: today.sun, color: COLORS.warm },
    { key: "shade", label: t.shade, note: t.shadeNote(trees), value: today.shade, color: COLORS.shade },
  ];

  return (
    <>
      <p className="text-pretty font-serif text-finding text-ink">
        {gain(best) < SMALL_GAIN
          ? t.cloudy(fixed(hottest.sun, 0))
          : t.finding(day(best.date, "long"), fixed(gain(best), 1))}
      </p>
      <div>
        <p className="text-xs text-muted">{t.today(hour(today.hour))}</p>
        <dl className="mt-1.5 grid grid-cols-2 gap-2">
          {tiles.map(({ key, label, note, value, color }) => (
            <div key={key} className="rounded-lg border-t-2 bg-raised px-3 pb-2.5 pt-2" style={{ borderColor: color }}>
              <dt className="text-xs font-medium text-ink">{label}</dt>
              <dd className="mt-0.5">
                <span className="text-kpi tabular-nums text-ink">{fixed(value, 1)}{"\u00a0"}°C</span>
                <span className="mt-0.5 block text-pretty text-2xs text-muted">{note}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div role="table" aria-label={t.title} className="text-xs tabular-nums">
        <div role="row" className={`${COLUMNS} pb-1 text-2xs text-muted`}>
          <span role="columnheader">{t.day}</span>
          <span aria-hidden />
          <span role="columnheader" className="text-right" style={{ color: COLORS.shade }}>{t.inShade}</span>
          <span role="columnheader" className="text-right" style={{ color: COLORS.warm }}>{t.inSun}</span>
        </div>
        {days.map((each) => (
          <div key={each.date} role="row" className={`${COLUMNS} h-7 border-t border-line`}>
            <span role="rowheader" className={each === today ? "font-semibold text-ink" : "text-soft"}>
              {each === today ? t.todayShort : day(each.date, "short")}
            </span>
            <span aria-hidden className="relative h-full">
              <span className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-control" style={{ left: `${position(each.shade)}%`, width: `${position(each.sun) - position(each.shade)}%` }} />
              {([["shade", COLORS.shade], ["sun", COLORS.warm]] as const).map(([key, color]) => (
                <span key={key} className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${position(each[key])}%`, backgroundColor: color }} />
              ))}
            </span>
            <span role="cell" className="text-right font-medium text-ink">{degrees(each.shade)}</span>
            <span role="cell" className="text-right font-medium text-ink">{degrees(each.sun)}</span>
          </div>
        ))}
      </div>
    </>
  );
}
