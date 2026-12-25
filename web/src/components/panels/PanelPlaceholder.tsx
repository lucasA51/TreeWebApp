import { useMapStore } from "@/store/useMapStore";

/** Stands where a finding, a table and a chart will be. If the data cannot load, it says so instead. */
export function PanelPlaceholder() {
  const failed = useMapStore((state) => state.error !== null);
  if (failed) return <p className="text-ui text-muted">Nothing to show until the city data loads.</p>;
  return (
    <div aria-hidden>
      <div className="skeleton mt-2 h-4" />
      <div className="skeleton mt-2 h-4 w-2/3" />
      <div className="skeleton mt-4 h-19" />
      <div className="skeleton mt-4 h-72" />
    </div>
  );
}
