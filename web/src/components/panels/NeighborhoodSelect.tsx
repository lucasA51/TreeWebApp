import { ChevronDown } from "lucide-react";
import { useI18n } from "@/i18n/useI18n";
import { useMapStore } from "@/store/useMapStore";

export function NeighborhoodSelect({
  label,
  emptyLabel,
  value,
  onChange,
}: {
  /** For screen readers. */
  label: string;
  emptyLabel: string;
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const { data } = useI18n();
  const neighborhoods = useMapStore((state) => state.cityData?.neighborhoods);
  return (
    <span className="relative min-w-0 flex-1">
      <select
        aria-label={label}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value || null)}
        // 16px text on phones: Safari zooms the page into anything smaller.
        className="h-11 w-full appearance-none truncate rounded-lg border border-edge bg-surface pl-3 pr-8 text-base text-ink hover:border-control lg:h-9 lg:text-ui"
      >
        <option value="">{emptyLabel}</option>
        {neighborhoods?.map(({ id, name }) => (
          <option key={id} value={id}>
            {data(name)}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
    </span>
  );
}
