import { METRIC_DISPLAY, VIRIDIS_CSS } from "@/components/map/colorScale";
import { useMapStore } from "@/store/useMapStore";

export function MapLegend() {
  const metric = useMapStore((state) => state.activeMetric);
  const provenance = useMapStore((state) => state.cityData?.metrics.provenance[metric]);
  const display = METRIC_DISPLAY[metric];
  if (!display) return null;
  const [min, max] = display.domain;

  return (
    <section aria-label="Legend" className="rounded-xl border border-line bg-panel p-3 text-sm shadow-xl">
      <h2 className="font-medium text-ink">{display.label}</h2>
      <p className="text-xs text-muted">{display.description}</p>
      <div className="mt-2 h-2.5 rounded-sm" style={{ background: VIRIDIS_CSS }} />
      <div className="mt-1 flex justify-between text-xs tabular-nums text-muted">
        <span>{min + display.unit}</span>
        <span>{(min + max) / 2 + display.unit}</span>
        <span>{max + display.unit}</span>
      </div>
      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted">
        <span aria-hidden className="inline-block size-2.5 rounded-sm border border-muted/60" />
        Outline only: too few block faces
      </p>
      {provenance && (
        <dl className="mt-2 border-t border-line pt-2 text-xs text-muted">
          <dt className="sr-only">Source</dt>
          <dd>{provenance.source}</dd>
          <dt className="sr-only">Date and resolution</dt>
          <dd>
            {[provenance.capture_date, provenance.spatial_resolution].filter(Boolean).join(" · ")}
          </dd>
        </dl>
      )}
    </section>
  );
}
