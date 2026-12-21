import { ArrowLeft, BusFront, PlusSquare, Star } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { fetchFullPhotoUrl } from '../lib/firestoreApi';
import { VehicleSummary } from '../lib/vehicleKey';
import { formatAverageRating, formatPolishDate } from '../lib/validation';
import { CATEGORY_LABELS } from '../types';
import { FastImage } from './FastImage';

interface VehicleViewProps {
  vehicle: VehicleSummary | null;
  onBack: () => void;
  onOpenPhoto: (id: string) => void;
  onAddPhotoForVehicle: (vehicle: VehicleSummary) => void;
  onFilterByMap: (mapName: string) => void;
}

export function VehicleView({
  vehicle,
  onBack,
  onOpenPhoto,
  onAddPhotoForVehicle,
  onFilterByMap,
}: VehicleViewProps) {
  const sortedPhotos = useMemo(() => {
    if (!vehicle) return [];
    return [...vehicle.photos].sort((a, b) => b.photoDate.localeCompare(a.photoDate));
  }, [vehicle]);

  const [heroImageUrl, setHeroImageUrl] = useState(vehicle?.latestPhoto.imageUrl || '');

  useEffect(() => {
    if (!vehicle) {
      setHeroImageUrl('');
      return;
    }
    let active = true;
    setHeroImageUrl(vehicle.latestPhoto.imageUrl);
    fetchFullPhotoUrl(vehicle.latestPhoto)
      .then((resolved) => {
        if (active && resolved) setHeroImageUrl(resolved);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [vehicle]);

  if (!vehicle) {
    return (
      <div className="py-16 text-center space-y-4">
        <BusFront className="h-8 w-8 mx-auto text-slate-400" aria-hidden="true" />
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
          Nie znaleziono karty pojazdu
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Ten wóz nie ma jeszcze żadnych zdjęć w galerii lub link jest nieaktualny.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-semibold min-h-[40px]"
        >
          Wróć do katalogu pojazdów
        </button>
      </div>
    );
  }

  const oldestDate = sortedPhotos[sortedPhotos.length - 1]?.photoDate || '';
  const newestDate = sortedPhotos[0]?.photoDate || '';
  const dateRangeLabel =
    oldestDate && newestDate && oldestDate !== newestDate
      ? `${formatPolishDate(oldestDate)} – ${formatPolishDate(newestDate)}`
      : formatPolishDate(newestDate) || newestDate || '—';

  return (
    <div className="space-y-8 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors min-h-[40px]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Katalog pojazdów
        </button>

        <button
          type="button"
          onClick={() => onAddPhotoForVehicle(vehicle)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors min-h-[40px]"
        >
          <PlusSquare className="h-3.5 w-3.5" aria-hidden="true" />
          Dodaj zdjęcie tego wozu
        </button>
      </div>

      {/* Vehicle Card Header */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C]">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-5 bg-[#0B0D11]">
            <FastImage
              src={heroImageUrl || vehicle.latestPhoto.imageUrl}
              alt={`${vehicle.model}${vehicle.fleetNumber ? ` #${vehicle.fleetNumber}` : ''}`}
              aspectClass="aspect-[16/10] lg:h-full lg:aspect-auto"
              priority
              fallbackTitle={vehicle.model}
            />
          </div>

          <div className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-6">
            <div className="space-y-2">
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                Karta pojazdu · {CATEGORY_LABELS[vehicle.category]} · {vehicle.operator}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
                {vehicle.model}
                {vehicle.fleetNumber && (
                  <span className="ml-2.5 font-mono text-xl sm:text-2xl font-semibold text-amber-600 dark:text-amber-500 tabular-nums">
                    #{vehicle.fleetNumber}
                  </span>
                )}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {vehicle.registration ? `Rejestracja: ${vehicle.registration}` : 'Brak rejestracji w opisie'}
                <span className="mx-2 text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                {vehicle.simulators.join(' / ')}
              </p>
            </div>

            {/* Clean unboxed summary stats */}
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-slate-100 dark:border-slate-800 pt-5">
              <div>
                <dt className="text-[11px] text-slate-500 dark:text-slate-400">Zdjęć w bazie</dt>
                <dd className="mt-0.5 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {vehicle.count}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500 dark:text-slate-400">Średnia ocen</dt>
                <dd className="mt-0.5 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums inline-flex items-center gap-1">
                  <Star className="h-4 w-4 fill-amber-500 text-amber-500" aria-hidden="true" />
                  {formatAverageRating(vehicle.ratingSum, vehicle.ratingCount)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500 dark:text-slate-400">Obsługiwane linie</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {vehicle.lines.length > 0 ? vehicle.lines.join(', ') : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500 dark:text-slate-400">Okres zdjęć</dt>
                <dd className="mt-0.5 text-xs font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                  {dateRangeLabel}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Maps & Liveries breakdown */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] p-5 space-y-2.5">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Mapy, na których sfotografowano wóz
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {vehicle.maps.map((m, idx) => (
              <span key={m}>
                {idx > 0 && <span className="mx-1.5 text-slate-300 dark:text-slate-700">·</span>}
                <button
                  type="button"
                  onClick={() => onFilterByMap(m)}
                  className="text-amber-700 dark:text-amber-400 hover:underline font-medium"
                >
                  {m}
                </button>
              </span>
            ))}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] p-5 space-y-2.5">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Zarejestrowane malowania i dodatki
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {vehicle.liveries.length > 0 ? vehicle.liveries.join(' · ') : 'Malowanie standardowe'}
          </p>
        </div>
      </section>

      {/* Chronological photo history */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Historia zdjęć ({sortedPhotos.length})
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {sortedPhotos.map((photo, idx) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => onOpenPhoto(photo.id)}
              style={{ animationDelay: `${Math.min(idx * 45, 300)}ms` }}
              className="animate-fade-up group text-left overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] hover:border-amber-500/70 hover:-translate-y-0.5 hover:shadow-lg transition-all"
            >
              <div className="overflow-hidden">
                <div className="transition-transform duration-500 group-hover:scale-[1.05]">
                  <FastImage
                    src={photo.thumbUrl || photo.imageUrl}
                    alt={`${photo.vehicleModel} na mapie ${photo.mapName}`}
                    aspectClass="aspect-[16/10]"
                    fallbackTitle={photo.vehicleModel}
                  />
                </div>
              </div>
              <div className="p-4 space-y-1">
                <p className="text-xs font-mono text-amber-700 dark:text-amber-400 tabular-nums">
                  {formatPolishDate(photo.photoDate) || photo.photoDate}
                  {photo.line ? ` · Linia ${photo.line}` : ''}
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {photo.location}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                  {photo.mapName} · {photo.authorName} · Ocena{' '}
                  {formatAverageRating(photo.ratingSum, photo.ratingCount)}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
