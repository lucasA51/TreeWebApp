import { ChevronDown } from "lucide-react";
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
      <span className="relative min-w-0 flex-1">
        <select
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value || null)}
          // 16px text on phones: Safari zooms the page into anything smaller.
          className="h-11 w-full appearance-none truncate rounded-lg border border-edge bg-surface pl-3 pr-8 text-base text-ink hover:border-control lg:h-9 lg:text-ui"
        >
          <option value="">{emptyLabel}</option>
          {neighborhoods?.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
      </span>
    </label>
  );
}
