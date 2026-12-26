import { ChevronDown } from "lucide-react";
import { useI18n } from "@/i18n/useI18n";
import { selectActiveCity, useMapStore } from "@/store/useMapStore";

/** The page's title and, once there is more than one city, the menu to change it. */
export function CitySwitcher({ className = "" }: { className?: string }) {
  const { t } = useI18n();
  const city = useMapStore(selectActiveCity);
  const cities = useMapStore((state) => state.cityIndex?.cities);
  const setCity = useMapStore((state) => state.setCity);
  if (!city || !cities) return <h1 className={className}>Arbor Dashboard</h1>;
  if (cities.length === 1) return <h1 className={className}>{city.name}</h1>;
  return (
    <div className="relative flex w-fit max-w-full items-center">
      <h1 className="sr-only">{city.name}</h1>
      <select
        aria-label={t.city}
        value={city.id}
        onChange={(event) => setCity(event.target.value)}
        // As wide as the chosen name, where the browser can. At least 16px on phones, or Safari zooms the page.
        className={`cursor-pointer appearance-none bg-transparent pr-6 text-base [field-sizing:content] ${className}`}
      >
        {cities.map(({ id, name }) => (
          <option key={id} value={id} className="bg-panel text-ink">
            {name}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-1 size-4 text-muted" />
    </div>
  );
}
