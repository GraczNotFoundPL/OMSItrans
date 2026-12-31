import { ArrowRight, BusFront, Map as MapIcon, Star } from 'lucide-react';
import { useMemo } from 'react';
import { groupPhotosByVehicle } from '../lib/vehicleKey';
import { formatAverageRating } from '../lib/validation';
import { PhotoRecord } from '../types';
import { FastImage } from './FastImage';

interface CatalogViewProps {
  mode: 'vehicles' | 'maps';
  photos: PhotoRecord[];
  onSelect: (value: string) => void;
  onOpenVehicle?: (vehicleKey: string) => void;
}

interface CatalogGroup {
  name: string;
  count: number;
  ratingSum: number;
  ratingCount: number;
  sample: PhotoRecord;
  secondary: string;
}

export function CatalogView({ mode, photos, onSelect, onOpenVehicle }: CatalogViewProps) {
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

  const vehicleCards = useMemo(() => {
    if (mode !== 'vehicles') return [];
    return groupPhotosByVehicle(photos);
  }, [mode, photos]);

  return (
    <div className="space-y-8 pb-12">
      <div className="rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B5FFF] dark:text-[#60A5FA]">
            {mode === 'vehicles' ? (
              <BusFront className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {mode === 'vehicles' ? 'Baza taboru' : 'Atlas map'}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A] dark:text-[#E8EEF5] leading-tight">
            {mode === 'vehicles' ? 'Katalog pojazdów' : 'Katalog map'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-[60ch]">
            {mode === 'vehicles'
              ? 'Wybierz markę lub przejdź bezpośrednio do karty konkretnego pojazdu po numerze taborowym.'
              : 'Przeglądaj polskie i fikcyjne mapy OMSI 2 oraz OpenOMSI obecne w bazie.'}
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-xl bg-[#EBF2FF] dark:bg-[#0B5FFF]/15 px-3.5 py-2 shrink-0">
          <span className="font-mono text-lg font-bold text-[#0B5FFF] dark:text-[#60A5FA] tabular-nums leading-none">
            {groups.length}
          </span>
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {mode === 'vehicles' ? 'marek' : 'map'}
          </span>
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] py-16 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
          {mode === 'vehicles'
            ? 'Brak pojazdów w katalogu. Dodaj pierwszy screen, aby pojawiła się jego marka i karta wozu.'
            : 'Brak map w katalogu. Dodaj pierwszy screen, aby pojawiła się nazwa mapy.'}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
            {groups.map((group, idx) => (
              <button
                key={group.name}
                type="button"
                onClick={() => onSelect(group.name)}
                style={{ animationDelay: `${Math.min(idx * 40, 280)}ms` }}
                className="animate-fade-up group overflow-hidden rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] text-left flex flex-col hover:border-[#0B5FFF]/50 dark:hover:border-[#3B82F6]/60 hover:shadow-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5FFF]"
              >
                <div className="overflow-hidden bg-slate-200 dark:bg-slate-900">
                  <div className="transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]">
                    <FastImage
                      src={group.sample.thumbUrl || group.sample.imageUrl}
                      alt={group.name}
                      aspectClass="aspect-[16/10]"
                      fallbackTitle={group.name}
                    />
                  </div>
                </div>
                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display text-xl font-bold tracking-tight text-[#0F172A] dark:text-[#E8EEF5] group-hover:text-[#0B5FFF] dark:group-hover:text-[#60A5FA] transition-colors truncate">
                      {group.name}
                    </h2>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                      <span className="font-mono font-semibold text-[#0F172A] dark:text-[#E8EEF5]">
                        {group.count}
                      </span>
                      <span>
                        {group.count === 1
                          ? 'zdjęcie'
                          : group.count % 10 >= 2 &&
                            group.count % 10 <= 4 &&
                            (group.count % 100 < 10 || group.count % 100 >= 20)
                          ? 'zdjęcia'
                          : 'zdjęć'}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Star className="h-3 w-3 fill-[#0B5FFF] text-[#0B5FFF] dark:fill-[#60A5FA] dark:text-[#60A5FA]" aria-hidden="true" />
                        {formatAverageRating(group.ratingSum, group.ratingCount)}
                      </span>
                    </p>
                  </div>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F1F5F9] dark:bg-[#142033] text-slate-500 group-hover:bg-[#0B5FFF] group-hover:text-white transition-colors shrink-0">
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
              </button>
            ))}
          </div>

          {mode === 'vehicles' && onOpenVehicle && vehicleCards.length > 0 && (
            <section className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#E8EEF5]">
                    Karty pojazdów ({vehicleCards.length})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Zdjęcia pogrupowane po numerze taborowym lub rejestracji konkretnego egzemplarza.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                {vehicleCards.map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    onClick={() => onOpenVehicle(v.key)}
                    className="flex items-center gap-3.5 rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] p-3 text-left hover:border-[#0B5FFF]/50 dark:hover:border-[#3B82F6]/60 hover:shadow-sm transition-all min-h-[68px]"
                  >
                    <div className="w-20 sm:w-24 shrink-0 overflow-hidden rounded-xl">
                      <FastImage
                        src={v.latestPhoto.thumbUrl || v.latestPhoto.imageUrl}
                        alt={v.model}
                        aspectClass="aspect-[16/10]"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <p className="font-display text-base font-bold text-[#0F172A] dark:text-[#E8EEF5] truncate leading-tight">
                          {v.model}
                        </p>
                        {v.fleetNumber && (
                          <span className="inline-flex items-center rounded-md bg-[#EBF2FF] dark:bg-[#0B5FFF]/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0B5FFF] dark:text-[#60A5FA] tabular-nums shrink-0">
                            #{v.fleetNumber}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                        {v.operator}
                        {v.registration ? ` · ${v.registration}` : ''}
                        {` · ${v.count} ${v.count === 1 ? 'zdjęcie' : 'zdjęć'}`}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#0F172A] dark:text-[#E8EEF5] tabular-nums shrink-0">
                      <Star className="h-3.5 w-3.5 fill-[#0B5FFF] text-[#0B5FFF] dark:fill-[#60A5FA] dark:text-[#60A5FA]" aria-hidden="true" />
                      {formatAverageRating(v.ratingSum, v.ratingCount)}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
