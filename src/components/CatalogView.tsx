import { ArrowRight } from 'lucide-react';
import { useMemo } from 'react';
import { formatAverageRating } from '../lib/validation';
import { PhotoRecord } from '../types';
import { FastImage } from './FastImage';

interface CatalogViewProps {
  mode: 'vehicles' | 'maps';
  photos: PhotoRecord[];
  onSelect: (value: string) => void;
}

interface CatalogGroup {
  name: string;
  count: number;
  ratingSum: number;
  ratingCount: number;
  sample: PhotoRecord;
  secondary: string;
}

export function CatalogView({ mode, photos, onSelect }: CatalogViewProps) {
  const groups = useMemo<CatalogGroup[]>(() => {
    const map = new Map<string, CatalogGroup>();
    for (const p of photos) {
      const key = mode === 'vehicles' ? p.vehicleBrand : p.mapName;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          name: key,
          count: 1,
          ratingSum: p.ratingSum,
          ratingCount: p.ratingCount,
          sample: p,
          secondary: mode === 'vehicles' ? p.vehicleModel : p.operator,
        });
      } else {
        existing.count += 1;
        existing.ratingSum += p.ratingSum;
        existing.ratingCount += p.ratingCount;
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'pl'));
  }, [mode, photos]);

  return (
    <div className="space-y-6 pb-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {mode === 'vehicles' ? 'Katalog pojazdów' : 'Katalog map'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {mode === 'vehicles'
            ? 'Kliknij wybraną markę, aby przefiltrować galerię screenów według taboru.'
            : 'Przeglądaj polskie i fikcyjne mapy OMSI 2 oraz OpenOMSI obecne w bazie.'}
        </p>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] py-14 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
          {mode === 'vehicles'
            ? 'Brak pojazdów w katalogu. Dodaj pierwszy screen, aby pojawiła się jego marka.'
            : 'Brak map w katalogu. Dodaj pierwszy screen, aby pojawiła się nazwa mapy.'}
        </div>
      ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {groups.map((group, idx) => (
          <button
            key={group.name}
            type="button"
            onClick={() => onSelect(group.name)}
            style={{ animationDelay: `${Math.min(idx * 55, 360)}ms` }}
            className="animate-fade-up group text-left overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] hover:border-amber-500/70 dark:hover:border-amber-500/60 hover:-translate-y-1 hover:shadow-lg transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <div className="overflow-hidden">
              <div className="transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.05]">
                <FastImage
                  src={group.sample.thumbUrl || group.sample.imageUrl}
                  alt={group.name}
                  aspectClass="aspect-[16/9]"
                  fallbackTitle={group.name}
                />
              </div>
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {group.name}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                  {group.count}{' '}
                  {group.count === 1
                    ? 'zdjęcie'
                    : group.count % 10 >= 2 &&
                      group.count % 10 <= 4 &&
                      (group.count % 100 < 10 || group.count % 100 >= 20)
                    ? 'zdjęcia'
                    : 'zdjęć'}
                  <span className="mx-1.5 text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  Ocena {formatAverageRating(group.ratingSum, group.ratingCount)}
                </p>
              </div>
              <ArrowRight
                className="h-4 w-4 text-slate-400 group-hover:text-amber-600 dark:group-hover:text-amber-500 group-hover:translate-x-1 transition-transform duration-200 shrink-0"
                aria-hidden="true"
              />
            </div>
          </button>
        ))}
      </div>
      )}
    </div>
  );
}
