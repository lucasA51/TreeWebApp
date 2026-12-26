import { Download } from "lucide-react";
import { useI18n } from "@/i18n/useI18n";
import { type ExportFormat, exportCells, saveFile } from "@/lib/exportCells";
import { useMapStore } from "@/store/useMapStore";

const FORMATS: readonly { id: ExportFormat; label: string }[] = [
  { id: "csv", label: "CSV" },
  { id: "geojson", label: "GeoJSON" },
];

export function DownloadCells({
  count,
  isSelection,
  listCells,
}: {
  count: number;
  isSelection: boolean;
  listCells: () => Promise<string[]>;
}) {
  const { t, integer } = useI18n();
  const download = async (format: ExportFormat) => {
    const { cityData, setError } = useMapStore.getState();
    if (!cityData) return;
    try {
      saveFile(exportCells(await listCells(), cityData, format));
    } catch (error) {
      console.error(error);
      setError("file");
    }
  };
  return (
    <div className="flex items-center gap-2 border-t border-line pt-4 text-xs text-muted">
      <p className="min-w-0 flex-1">
        {isSelection ? t.download.selected(count, integer(count)) : t.download.all(count, integer(count))}
      </p>
      {FORMATS.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          disabled={count === 0}
          onClick={() => void download(id)}
          className="flex h-11 shrink-0 items-center gap-1.5 rounded-lg border border-edge px-2.5 text-ink hover:bg-raised disabled:opacity-50 lg:h-9"
        >
          <Download aria-hidden className="size-3.5" />
          {label}
        </button>
      ))}
    </div>
  );
}
