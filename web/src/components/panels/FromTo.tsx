import { cssGradient, type Ramp, rampPosition } from "@/components/map/colorScale";
import { useI18n } from "@/i18n/useI18n";

interface FromToProps {
  ramp: Ramp;
  from: number;
  to: number;
  format: (value: number) => string;
}

/** Two values of one measure on the map's own colors: a ring for the first, and a dot for the second. */
export function FromTo({ ramp, from, to, format }: FromToProps) {
  const { t } = useI18n();
  const [start, end] = [from, to].map((value) => 100 * rampPosition(ramp, value)) as [number, number];
  const changes = from !== to;
  return (
    <>
      <span className="sr-only">{changes ? t.fromTo(format(from), format(to)) : format(from)}</span>
      <span aria-hidden className="mt-1 flex items-center gap-3">
        <span className="relative h-2 min-w-0 flex-1 rounded-xs" style={{ background: cssGradient(ramp) }}>
          {changes && (
            <>
              <span className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-ink" style={{ left: `${Math.min(start, end)}%`, width: `${Math.abs(end - start)}%` }} />
              <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-panel" style={{ left: `${start}%` }} />
            </>
          )}
          <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink ring-2 ring-panel" style={{ left: `${end}%` }} />
        </span>
        <span className="w-32 shrink-0 text-right text-ui tabular-nums text-muted">
          {changes && <>{format(from)} → </>}
          <span className="font-semibold text-ink">{format(to)}</span>
        </span>
      </span>
    </>
  );
}
