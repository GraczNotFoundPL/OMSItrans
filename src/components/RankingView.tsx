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
    <div className="space-y-8 pb-12">
      <div className="rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] p-6 space-y-1.5">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B5FFF] dark:text-[#60A5FA]">
          <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
          Zestawienie społeczności
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A] dark:text-[#E8EEF5] leading-tight">
          Ranking kadrów, map i taboru
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-[65ch]">
          Najwyżej oceniane zrzuty ekranu oraz zestawienie najpopularniejszych marek i map w archiwum.
        </p>
      </div>

      {photos.length === 0 && (
        <div className="rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] py-16 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
          Ranking pojawi się automatycznie po dodaniu pierwszych screenów przez społeczność.
        </div>
      )}

      {photos.length > 0 && (
        <>
          <section aria-label="Najwyżej oceniane zdjęcia" className="space-y-4">
            <h2 className="font-display text-xl font-bold tracking-tight text-[#0F172A] dark:text-[#E8EEF5] flex items-center gap-2">
              <Trophy className="h-4 w-4 text-[#0B5FFF] dark:text-[#60A5FA]" aria-hidden="true" />
              Podium ocen
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {podium.map((photo, idx) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => onOpenPhoto(photo.id)}
                  style={{ animationDelay: `${idx * 60}ms` }}
                  className="animate-fade-up group overflow-hidden rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] text-left flex flex-col hover:border-[#0B5FFF]/50 dark:hover:border-[#3B82F6]/60 hover:shadow-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5FFF]"
                >
                  <div className="relative overflow-hidden bg-slate-200 dark:bg-slate-900">
                    <div className="transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]">
                      <FastImage
                        src={photo.thumbUrl || photo.imageUrl}
                        alt={photo.vehicleModel}
                        aspectClass="aspect-[16/10]"
                        priority
                      />
                    </div>
                  </div>
                  <div className="p-4 flex items-start gap-3">
                    <span
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl font-mono text-sm font-bold shrink-0 tabular-nums ${
                        idx === 0
                          ? 'bg-[#0B5FFF] text-white'
                          : idx === 1
                          ? 'bg-[#0F172A] text-white dark:bg-slate-200 dark:text-[#0F172A]'
                          : 'bg-[#0D9488] text-white'
                      }`}
                    >
                      0{idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-lg font-bold text-[#0F172A] dark:text-[#E8EEF5] group-hover:text-[#0B5FFF] dark:group-hover:text-[#60A5FA] transition-colors truncate leading-tight">
                        {photo.vehicleModel}
                        {photo.fleetNumber && (
                          <span className="ml-1.5 font-mono text-xs text-[#0B5FFF] dark:text-[#60A5FA]">
                            #{photo.fleetNumber}
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {photo.mapName} · {photo.operator}
                      </p>
                      <p className="mt-1.5 flex items-center gap-1.5 font-mono text-xs font-semibold text-[#0F172A] dark:text-[#E8EEF5] tabular-nums">
                        <Star className="h-3.5 w-3.5 fill-[#0B5FFF] text-[#0B5FFF] dark:fill-[#60A5FA] dark:text-[#60A5FA]" aria-hidden="true" />
                        {formatAverageRating(photo.ratingSum, photo.ratingCount)}
                        <span className="font-sans font-normal text-slate-500 dark:text-slate-400">
                          ({photo.ratingCount} głosów)
                        </span>
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {runnersUp.length > 0 && (
              <div className="space-y-2.5">
                {runnersUp.map((photo, idx) => (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => onOpenPhoto(photo.id)}
                    className="w-full flex items-center gap-4 rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] p-3 text-left hover:border-[#0B5FFF]/50 dark:hover:border-[#3B82F6]/60 transition-all"
                  >
                    <span className="w-9 font-mono text-sm font-bold text-slate-400 tabular-nums shrink-0 text-center">
                      0{idx + 4}
                    </span>
                    <div className="w-20 shrink-0 overflow-hidden rounded-xl">
                      <FastImage
                        src={photo.thumbUrl || photo.imageUrl}
                        alt={photo.vehicleModel}
                        aspectClass="aspect-[16/10]"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-display text-base font-bold text-[#0F172A] dark:text-[#E8EEF5] truncate leading-tight">
                        {photo.vehicleModel}
                        {photo.fleetNumber ? ` #${photo.fleetNumber}` : ''}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {photo.mapName} · {photo.operator}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#0F172A] dark:text-[#E8EEF5] tabular-nums inline-flex items-center gap-1 shrink-0 pr-1">
                      <Star className="h-3.5 w-3.5 fill-[#0B5FFF] text-[#0B5FFF] dark:fill-[#60A5FA] dark:text-[#60A5FA]" aria-hidden="true" />
                      {formatAverageRating(photo.ratingSum, photo.ratingCount)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Rounded Blueprint Breakdown cards */}
          <section className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            <div className="rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] p-5">
              <h2 className="pb-3 border-b border-[#DCE3EC] dark:border-[#1E2B3D] font-display text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#E8EEF5]">
                Najpopularniejsze marki
              </h2>
              <div className="divide-y divide-[#EDF2F7] dark:divide-[#162235]">
                {topBrands.map((row, idx) => (
                  <button
                    key={row.key}
                    type="button"
                    onClick={() => onFilterByBrand(row.key)}
                    className="w-full flex items-center justify-between gap-3 py-2.5 text-left hover:text-[#0B5FFF] dark:hover:text-[#60A5FA] transition-colors"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums w-5">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-sm font-medium text-[#0F172A] dark:text-[#E8EEF5] truncate">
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

            <div className="rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] p-5">
              <h2 className="pb-3 border-b border-[#DCE3EC] dark:border-[#1E2B3D] font-display text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#E8EEF5]">
                Najpopularniejsze mapy
              </h2>
              <div className="divide-y divide-[#EDF2F7] dark:divide-[#162235]">
                {topMaps.map((row, idx) => (
                  <button
                    key={row.key}
                    type="button"
                    onClick={() => onFilterByMap(row.key)}
                    className="w-full flex items-center justify-between gap-3 py-2.5 text-left hover:text-[#0B5FFF] dark:hover:text-[#60A5FA] transition-colors"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums w-5">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-sm font-medium text-[#0F172A] dark:text-[#E8EEF5] truncate">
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

            <div className="rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] p-5">
              <h2 className="pb-3 border-b border-[#DCE3EC] dark:border-[#1E2B3D] font-display text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#E8EEF5]">
                Aktywni autorzy
              </h2>
              <div className="divide-y divide-[#EDF2F7] dark:divide-[#162235]">
                {topAuthors.map((row, idx) => (
                  <button
                    key={row.key}
                    type="button"
                    disabled={!row.isUid}
                    onClick={() => row.isUid && onOpenProfile(row.key)}
                    className="w-full flex items-center justify-between gap-3 py-2.5 text-left hover:text-[#0B5FFF] dark:hover:text-[#60A5FA] disabled:cursor-default transition-colors"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums w-5 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-sm font-medium text-[#0F172A] dark:text-[#E8EEF5] truncate">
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
