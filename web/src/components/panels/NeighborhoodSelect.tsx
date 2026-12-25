import { useMapStore } from "@/store/useMapStore";

export function NeighborhoodSelect({
  label,
  emptyLabel,
  value,
  onChange,
}: {
  label: string;
  emptyLabel: string;
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const neighborhoods = useMapStore((state) => state.cityData?.neighborhoods);
  return (
    <label className="flex min-w-0 flex-1 items-center gap-2 text-xs text-muted">
      {label}
      <select
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value || null)}
        // 16px text on phones: Safari zooms the page into anything smaller.
        className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2 text-base text-ink lg:h-9 lg:text-sm"
      >
        <option value="">{emptyLabel}</option>
        {neighborhoods?.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
