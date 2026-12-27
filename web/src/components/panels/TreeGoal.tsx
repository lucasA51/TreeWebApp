import type { ReactNode } from "react";
import { useI18n } from "@/i18n/useI18n";
import { selectActiveCity, useMapStore } from "@/store/useMapStore";

/** A row's name, bar and value share these columns, so that the goal's line can cross every bar. */
const COLUMNS = "grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_2.5rem] items-center gap-x-3";

function Row({ name, value, children, active = false }: { name: string; value: string; children: ReactNode; active?: boolean }) {
  return (
    <li aria-current={active || undefined} className={`${COLUMNS} h-6 text-xs text-muted aria-[current=true]:font-semibold aria-[current=true]:text-ink`}>
      <span className="truncate">{name}</span>
      {children}
      <span className="text-right tabular-nums">{value}</span>
    </li>
  );
}

/** How far the city is from the national goal for trees near homes, beside the country and the other cities. */
export function TreeGoal() {
  const i18n = useI18n();
  const { goal: t } = i18n.t;
  const index = useMapStore((state) => state.cityIndex);
  const city = useMapStore(selectActiveCity);
  const goal = index?.tree_goal;
  const own = city && goal?.cities[city.id];
  if (!index || !goal || !own) return null;

  const percent = (value: number) => `${i18n.fixed(value, 0)}%`;
  const target = percent(goal.target_pct);
  const missing = (Math.max(goal.target_pct - own.pct, 0) / 100) * own.residents;
  const places = [
    ...index.cities.flatMap(({ id, name }) => (goal.cities[id] ? [{ id, name, pct: goal.cities[id].pct }] : [])),
    ...(goal.country_pct === null ? [] : [{ id: null, name: t.country, pct: goal.country_pct }]),
  ].sort((a, b) => b.pct - a.pct);

  return (
    <section aria-label={t.title} className="border-b border-line px-5 pb-5 pt-4">
      <h2 className="text-xs font-medium text-muted">{t.title}</h2>
      <p className="mt-1 text-pretty font-serif text-finding text-ink">
        {t.finding(percent(own.pct), i18n.integer(goal.min_trees), target, String(goal.year))}
      </p>
      <div aria-hidden className={`${COLUMNS} mt-3 text-2xs text-soft`}>
        <span className="relative col-start-2 h-4">
          <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${goal.target_pct}%` }}>
            {t.mark(target)}
          </span>
        </span>
      </div>
      <ul>
        {places.map(({ id, name, pct }) => (
          <Row key={id ?? "country"} name={name} value={percent(pct)} active={id === city.id}>
            <span aria-hidden className="relative flex h-full items-center">
              <span className="h-2 w-full overflow-hidden rounded-r-sm bg-track">
                <span className={`block h-full rounded-r-sm ${id === city.id ? "bg-ink" : "bg-control"}`} style={{ width: `${pct}%` }} />
              </span>
              <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-ink ring-2 ring-panel" style={{ left: `${goal.target_pct}%` }} />
            </span>
          </Row>
        ))}
      </ul>
      <p className="mt-3 text-pretty text-xs text-muted">
        {missing > 0 ? t.missing(i18n.significant(missing, 2)) : t.reached}{" "}
        <a href={goal.url} target="_blank" rel="noreferrer" className="text-soft underline decoration-edge underline-offset-2 hover:text-ink">
          {t.source}
        </a>
      </p>
    </section>
  );
}
