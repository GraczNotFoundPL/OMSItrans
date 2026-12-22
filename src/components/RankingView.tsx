import { Star, Trophy } from 'lucide-react';
import { useMemo } from 'react';
import { formatAverageRating } from '../lib/validation';
import { PhotoRecord, UserProfile } from '../types';
import { FastImage } from './FastImage';
import { RankBadge } from './RankBadge';

interface RankingViewProps {
  photos: PhotoRecord[];
  usersById?: Record<string, UserProfile>;
  onOpenPhoto: (id: string) => void;
  onFilterByBrand: (brand: string) => void;
  onFilterByMap: (mapName: string) => void;
  onOpenProfile: (uid: string) => void;
}

interface RankRow {
  key: string;
  label: string;
  count: number;
  ratingSum: number;
  ratingCount: number;
  isUid?: boolean;
}

export function RankingView({
  photos,
  usersById = {},
  onOpenPhoto,
  onFilterByBrand,
  onFilterByMap,
  onOpenProfile,
}: RankingViewProps) {
  const topPhotos = useMemo(() => {
    return [...photos]
      .sort((a, b) => {
        const avgA = a.ratingCount > 0 ? a.ratingSum / a.ratingCount : 0;
        const avgB = b.ratingCount > 0 ? b.ratingSum / b.ratingCount : 0;
        return avgB - avgA || b.ratingCount - a.ratingCount || b.commentsCount - a.commentsCount;
      })
      .slice(0, 6);
  }, [photos]);

  const topBrands = useMemo<RankRow[]>(() => {
    const map = new Map<string, RankRow>();
    for (const p of photos) {
      const existing = map.get(p.vehicleBrand);
      if (existing) {
        existing.count += 1;
        existing.ratingSum += p.ratingSum;
        existing.ratingCount += p.ratingCount;
      } else {
        map.set(p.vehicleBrand, {
          key: p.vehicleBrand,
          label: p.vehicleBrand,
          count: 1,
          ratingSum: p.ratingSum,
          ratingCount: p.ratingCount,
        });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count || b.ratingSum - a.ratingSum)
      .slice(0, 8);
  }, [photos]);

  const topMaps = useMemo<RankRow[]>(() => {
    const map = new Map<string, RankRow>();
    for (const p of photos) {
      const existing = map.get(p.mapName);
      if (existing) {
        existing.count += 1;
        existing.ratingSum += p.ratingSum;
        existing.ratingCount += p.ratingCount;
      } else {
        map.set(p.mapName, {
          key: p.mapName,
          label: p.mapName,
          count: 1,
          ratingSum: p.ratingSum,
          ratingCount: p.ratingCount,
        });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count || b.ratingSum - a.ratingSum)
      .slice(0, 8);
  }, [photos]);

  const topAuthors = useMemo<RankRow[]>(() => {
    const map = new Map<string, RankRow>();
    for (const p of photos) {
      const existing = map.get(p.authorId);
      if (existing) {
        existing.count += 1;
        existing.ratingSum += p.ratingSum;
        existing.ratingCount += p.ratingCount;
      } else {
        map.set(p.authorId, {
          key: p.authorId,
          label: p.authorName,
          count: 1,
          ratingSum: p.ratingSum,
          ratingCount: p.ratingCount,
          isUid: !p.isDemoShowcase,
        });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count || b.ratingSum - a.ratingSum)
      .slice(0, 8);
  }, [photos]);

  const podium = topPhotos.slice(0, 3);
  const runnersUp = topPhotos.slice(3, 6);

  return (
    <div className="space-y-10 pb-10">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
          Zestawienie społeczności
        </p>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Ranking kadrów, map i taboru
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Najwyżej oceniane zrzuty ekranu oraz zestawienie najpopularniejszych marek i map w archiwum.
        </p>
      </div>

      {photos.length === 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] py-14 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
          Ranking pojawi się automatycznie po dodaniu pierwszych screenów przez społeczność.
        </div>
      )}

      {/* Top 3 Podium */}
      {photos.length > 0 && (
        <>
          <section aria-label="Najwyżej oceniane zdjęcia" className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-500" aria-hidden="true" />
          Podium ocen
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {podium.map((photo, idx) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => onOpenPhoto(photo.id)}
              style={{ animationDelay: `${idx * 70}ms` }}
              className="animate-fade-up group text-left overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] hover:border-amber-500/70 hover:-translate-y-1 hover:shadow-xl transition-all duration-200"
            >
              <div className="relative overflow-hidden">
                <div className="transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.05]">
                  <FastImage
                    src={photo.thumbUrl || photo.imageUrl}
                    alt={photo.vehicleModel}
                    aspectClass="aspect-[16/10]"
                    priority
                  />
                </div>
                <span className="absolute top-3 left-3 font-mono text-xs font-bold text-white bg-black/70 backdrop-blur-sm px-2.5 py-1 rounded-md tabular-nums">
                  0{idx + 1}
                </span>
              </div>
              <div className="p-4 space-y-1">
                <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {photo.vehicleModel}
                  {photo.fleetNumber && (
                    <span className="ml-2 font-mono text-xs text-amber-700 dark:text-amber-400">
                      #{photo.fleetNumber}
                    </span>
                  )}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {photo.mapName} · {photo.operator}
                </p>
                <p className="pt-2 flex items-center gap-1.5 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" aria-hidden="true" />
                  {formatAverageRating(photo.ratingSum, photo.ratingCount)}
                  <span className="font-sans font-normal text-slate-500 dark:text-slate-400">
                    ({photo.ratingCount} głosów)
                  </span>
                </p>
              </div>
            </button>
          ))}
        </div>

        {runnersUp.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
            {runnersUp.map((photo, idx) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => onOpenPhoto(photo.id)}
                className="w-full flex items-center gap-4 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
              >
                <span className="w-7 font-mono text-xs font-semibold text-slate-400 tabular-nums shrink-0">
                  0{idx + 4}
                </span>
                <div className="w-20 shrink-0 overflow-hidden rounded-md">
                  <FastImage
                    src={photo.thumbUrl || photo.imageUrl}
                    alt={photo.vehicleModel}
                    aspectClass="aspect-[16/10]"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {photo.vehicleModel}
                    {photo.fleetNumber ? ` #${photo.fleetNumber}` : ''}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {photo.mapName} · {photo.operator}
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums inline-flex items-center gap-1 shrink-0">
                  <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" aria-hidden="true" />
                  {formatAverageRating(photo.ratingSum, photo.ratingCount)}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Breakdown tables: Brands / Maps / Contributors */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Najpopularniejsze marki
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {topBrands.map((row, idx) => (
              <button
                key={row.key}
                type="button"
                onClick={() => onFilterByBrand(row.key)}
                className="w-full flex items-center justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-xs text-slate-400 tabular-nums w-4">
                    {idx + 1}.
                  </span>
                  <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {row.label}
                  </span>
                </span>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                  {row.count} · {formatAverageRating(row.ratingSum, row.ratingCount)}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Najpopularniejsze mapy
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {topMaps.map((row, idx) => (
              <button
                key={row.key}
                type="button"
                onClick={() => onFilterByMap(row.key)}
                className="w-full flex items-center justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-xs text-slate-400 tabular-nums w-4">
                    {idx + 1}.
                  </span>
                  <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {row.label}
                  </span>
                </span>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                  {row.count} · {formatAverageRating(row.ratingSum, row.ratingCount)}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Aktywni autorzy
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {topAuthors.map((row, idx) => (
              <button
                key={row.key}
                type="button"
                disabled={!row.isUid}
                onClick={() => row.isUid && onOpenProfile(row.key)}
                className="w-full flex items-center justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 disabled:cursor-default disabled:hover:bg-transparent transition-colors"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono text-xs text-slate-400 tabular-nums w-4 shrink-0">
                    {idx + 1}.
                  </span>
                  <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {row.label}
                  </span>
                  {row.isUid && usersById[row.key]?.customRank && (
                    <RankBadge
                      rank={usersById[row.key].customRank}
                      color={usersById[row.key].rankColor}
                      size="xs"
                    />
                  )}
                </span>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                  {row.count} · {formatAverageRating(row.ratingSum, row.ratingCount)}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>
        </>
      )}
    </div>
  );
}
