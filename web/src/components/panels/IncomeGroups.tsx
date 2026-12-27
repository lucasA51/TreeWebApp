import { Fragment } from "react";
import { cssColor, RAMPS, rampColor } from "@/components/map/colorScale";
import { useI18n } from "@/i18n/useI18n";
import { useMapStore } from "@/store/useMapStore";
import type { IncomeGroup } from "@/types/spatial";

const colorOf = ({ tier }: IncomeGroup) => cssColor(rampColor(RAMPS.income, tier));

/** Whether the ground is hottest at one end of the incomes or between them. */
function hottestPlace(groups: readonly IncomeGroup[]): "lowest" | "middle" | "highest" | null {
  const known = groups.filter((group) => group.uhi_anomaly_delta_t !== null);
  if (known.length < groups.length) return null;
  const [hottest] = known.toSorted((a, b) => b.uhi_anomaly_delta_t! - a.uhi_anomaly_delta_t!);
  if (hottest === groups[0]) return "lowest";
  return hottest === groups.at(-1) ? "highest" : "middle";
}

/** Trees and heat where each fifth of the residents lives, from the lowest income to the highest. */
export function IncomeGroups() {
  const { t: { income: t, noData }, integer, fixed, signed, significant } = useI18n();
  const groups = useMapStore((state) => state.cityData?.metrics.income_groups);
  const minTrees = useMapStore((state) => state.cityIndex?.tree_goal?.min_trees);
  const lowest = groups?.[0]?.residents_near_trees_pct;
  const highest = groups?.at(-1)?.residents_near_trees_pct;
  if (!groups || minTrees === undefined || lowest == null || highest == null) return null;

  const percent = (value: number) => `${fixed(value, 0)}%`;
  const hottest = hottestPlace(groups);
  const charts = [
    { key: "residents_near_trees_pct", label: t.nearTrees(integer(minTrees)), format: percent },
    { key: "canopy_cover_pct", label: t.canopy, format: percent },
    { key: "uhi_anomaly_delta_t", label: t.heat, format: (value: number) => signed(value, 1) },
  ] as const;

  return (
    <section aria-label={t.title} className="border-t border-line px-5 pb-5 pt-4" data-testid="income-groups">
      <h2 className="text-xs font-medium text-muted">{t.title}</h2>
      <p className="mt-1 text-pretty font-serif text-finding text-ink">{t.finding(percent(lowest), percent(highest), integer(minTrees))}</p>
      <table className="mt-3 w-full table-fixed text-center tabular-nums">
        <thead>
          <tr>
            <td colSpan={groups.length} className="pb-1 text-left text-xs text-muted">
              {t.averageIncome}
            </td>
          </tr>
          <tr>
            {groups.map((group) => (
              <th key={group.tier} scope="col" className="whitespace-nowrap px-0.5 text-2xs font-medium text-soft">
                <span className="sr-only">{t.group(integer(group.tier))}: </span>
                {t.reais(significant(group.income_brl, 2))}
                <span aria-hidden className="mt-1 block h-1.5 rounded-xs" style={{ background: colorOf(group) }} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {charts.map(({ key, label, format }) => {
            const top = Math.max(...groups.map((group) => group[key] ?? 0));
            return (
              <Fragment key={key}>
                <tr>
                  <th scope="rowgroup" colSpan={groups.length} className="pb-1 pt-4 text-left text-xs font-normal text-muted">
                    {label}
                  </th>
                </tr>
                <tr>
                  {groups.map((group) => {
                    const value = group[key];
                    return (
                      <td key={group.tier} className="border-b border-edge p-0 align-bottom text-xs font-medium text-ink">
                        {value === null ? <span className="font-normal text-muted">{noData}</span> : format(value)}
                        {/* From zero, against the highest group of the row. */}
                        <span
                          aria-hidden
                          className="mx-auto mt-1 block w-6 rounded-t-sm"
                          style={{ height: `${top > 0 ? (2.5 * Math.max(value ?? 0, 0)) / top : 0}rem`, background: colorOf(group) }}
                        />
                      </td>
                    );
                  })}
                </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <p className="mt-3 text-pretty text-xs text-muted">
        {hottest && <span className="text-soft">{t.hottest[hottest]} </span>}
        {t.note}
      </p>
    </section>
  );
}
