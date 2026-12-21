import { Copy, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PhotoRecord } from '../types';
import { FastImage } from './FastImage';

interface VehicleCopyPickerProps {
  photos: PhotoRecord[];
  excludePhotoId?: string;
  buttonLabel?: string;
  allowIncludeLocation?: boolean;
  onSelect: (photo: PhotoRecord, includeLocation: boolean) => void;
}

export function VehicleCopyPicker({
  photos,
  excludePhotoId,
  buttonLabel = 'Skopiuj dane z innego zdjęcia',
  allowIncludeLocation = true,
  onSelect,
}: VehicleCopyPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [includeLocation, setIncludeLocation] = useState(false);

  const uniqueSourcePhotos = useMemo(() => {
    const seen = new Set<string>();
    const result: PhotoRecord[] = [];
    for (const p of photos) {
      if (p.id === excludePhotoId) continue;
      const key = [
        p.vehicleBrand,
        p.vehicleModel,
        p.fleetNumber,
        p.registration,
        p.operator,
        p.livery,
        p.simulator,
        includeLocation ? p.mapName : '',
        includeLocation ? p.line : '',
        includeLocation ? p.location : '',
      ]
        .map((s) => s.trim().toLowerCase())
        .join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(p);
    }
    return result;
  }, [photos, excludePhotoId, includeLocation]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? uniqueSourcePhotos.filter((p) =>
          [
            p.vehicleBrand,
            p.vehicleModel,
            p.fleetNumber,
            p.registration,
            p.operator,
            p.livery,
            p.mapName,
            p.line,
            p.location,
            p.authorName,
          ]
            .join(' ')
            .toLowerCase()
            .includes(q)
        )
      : uniqueSourcePhotos;
    return list.slice(0, 12);
  }, [uniqueSourcePhotos, query]);

  if (photos.filter((p) => p.id !== excludePhotoId).length === 0) {
    return null;
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors min-h-[36px] ${
          open
            ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300'
            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
        }`}
      >
        {open ? (
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        {open ? 'Zamknij listę' : buttonLabel}
      </button>

      {open && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] p-3.5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Szukaj modelu, #taboru, rejestracji, przewoźnika lub mapy…"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161C] pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            {allowIncludeLocation && (
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer shrink-0 select-none">
                <input
                  type="checkbox"
                  checked={includeLocation}
                  onChange={(e) => setIncludeLocation(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 accent-amber-600"
                />
                Dołącz mapę, linię i miejsce
              </label>
            )}
          </div>

          {filtered.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
              Brak zdjęć pasujących do wyszukiwania.
            </p>
          ) : (
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-200/80 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C]">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect(item, includeLocation);
                    setOpen(false);
                    setQuery('');
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-amber-50/70 dark:hover:bg-amber-500/10 transition-colors"
                >
                  <div className="w-16 shrink-0 overflow-hidden rounded-md bg-black">
                    <FastImage
                      src={item.thumbUrl || item.imageUrl}
                      alt={item.vehicleModel}
                      aspectClass="aspect-[16/10]"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {item.vehicleModel}
                      {item.fleetNumber ? (
                        <span className="ml-1.5 font-mono text-amber-700 dark:text-amber-400 tabular-nums">
                          #{item.fleetNumber}
                        </span>
                      ) : null}
                      {item.registration ? (
                        <span className="ml-1.5 font-mono text-[11px] font-normal text-slate-500 dark:text-slate-400">
                          {item.registration}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.operator}
                      {item.livery ? ` · ${item.livery}` : ''}
                      {` · ${item.simulator}`}
                      {includeLocation && item.mapName ? ` · ${item.mapName}` : ''}
                    </p>
                  </div>
                  <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400 shrink-0">
                    Kopiuj
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
