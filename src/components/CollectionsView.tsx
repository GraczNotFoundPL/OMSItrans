import { ArrowLeft, FolderHeart, Images, Star } from 'lucide-react';
import { useMemo } from 'react';
import { formatAverageRating } from '../lib/validation';
import { CollectionRecord, PhotoRecord } from '../types';
import { FastImage } from './FastImage';

interface CollectionsViewProps {
  collections: CollectionRecord[];
  photos: PhotoRecord[];
  activeCollectionId: string | null;
  onOpenCollection: (id: string) => void;
  onBackToList: () => void;
  onOpenPhoto: (id: string) => void;
}

export function CollectionsView({
  collections,
  photos,
  activeCollectionId,
  onOpenCollection,
  onBackToList,
  onOpenPhoto,
}: CollectionsViewProps) {
  const photosByCollection = useMemo(() => {
    const map = new Map<string, PhotoRecord[]>();
    for (const p of photos) {
      if (!p.collectionIds?.length) continue;
      for (const colId of p.collectionIds) {
        const list = map.get(colId) || [];
        list.push(p);
        map.set(colId, list);
      }
    }
    return map;
  }, [photos]);

  if (activeCollectionId) {
    const col = collections.find((c) => c.id === activeCollectionId);
    const items = photosByCollection.get(activeCollectionId) || [];

    if (!col) {
      return (
        <div className="rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] py-16 px-6 text-center space-y-4">
          <FolderHeart className="h-9 w-9 mx-auto text-slate-400" aria-hidden="true" />
          <h1 className="font-display text-2xl font-bold text-[#0F172A] dark:text-[#E8EEF5]">
            Nie znaleziono kolekcji tematycznej
          </h1>
          <button
            type="button"
            onClick={onBackToList}
            className="px-4 py-2 rounded-xl bg-[#0B5FFF] text-white text-xs font-semibold hover:bg-[#094AD0] transition-colors"
          >
            Wszystkie kolekcje
          </button>
        </div>
      );
    }

    return (
      <div className="space-y-6 pb-12">
        <button
          type="button"
          onClick={onBackToList}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-[#0B5FFF] hover:text-[#0B5FFF] dark:text-slate-300 dark:hover:text-[#60A5FA] transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Wszystkie kolekcje tematyczne
        </button>

        <div className="rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] p-6 space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B5FFF] dark:text-[#60A5FA] tabular-nums">
            <FolderHeart className="h-3.5 w-3.5" aria-hidden="true" />
            Kolekcja tematyczna · {items.length} zdjęć
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A] dark:text-[#E8EEF5] leading-tight">
            {col.title}
          </h1>
          {col.description && (
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-[68ch] whitespace-pre-wrap">
              {col.description}
            </p>
          )}
        </div>

        {items.length === 0 ? (
          <div className="rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] py-16 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Administrator nie dodał jeszcze żadnych zdjęć do tej kolekcji.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
            {items.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => onOpenPhoto(photo.id)}
                className="group overflow-hidden rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] text-left flex flex-col hover:border-[#0B5FFF]/50 dark:hover:border-[#3B82F6]/60 hover:shadow-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5FFF]"
              >
                <div className="overflow-hidden bg-slate-200 dark:bg-slate-900">
                  <div className="transition-transform duration-500 group-hover:scale-[1.04]">
                    <FastImage
                      src={photo.thumbUrl || photo.imageUrl}
                      alt={photo.vehicleModel}
                      aspectClass="aspect-[16/10]"
                    />
                  </div>
                </div>
                <div className="p-4 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <p className="font-display text-lg font-bold text-[#0F172A] dark:text-[#E8EEF5] group-hover:text-[#0B5FFF] dark:group-hover:text-[#60A5FA] transition-colors truncate">
                        {photo.vehicleModel}
                      </p>
                      {photo.fleetNumber && (
                        <span className="inline-flex items-center rounded-md bg-[#EBF2FF] dark:bg-[#0B5FFF]/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0B5FFF] dark:text-[#60A5FA] tabular-nums shrink-0">
                          #{photo.fleetNumber}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                      {photo.mapName} · {photo.operator}
                    </p>
                  </div>
                  <p className="flex items-center gap-1 font-mono text-xs font-semibold text-[#0F172A] dark:text-[#E8EEF5] tabular-nums shrink-0">
                    <Star className="h-3.5 w-3.5 fill-[#0B5FFF] text-[#0B5FFF] dark:fill-[#60A5FA] dark:text-[#60A5FA]" aria-hidden="true" />
                    {formatAverageRating(photo.ratingSum, photo.ratingCount)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-12">
      <div className="rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] p-6 space-y-1.5">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B5FFF] dark:text-[#60A5FA]">
          <FolderHeart className="h-3.5 w-3.5" aria-hidden="true" />
          Zestawienia administracji
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A] dark:text-[#E8EEF5] leading-tight">
          Kolekcje tematyczne
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-[62ch]">
          Tematyczne serie zdjęć wybrane i uporządkowane przez zespół OMSItrans.
        </p>
      </div>

      {collections.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] py-16 px-6 text-center space-y-2">
          <FolderHeart className="h-8 w-8 mx-auto text-slate-400" aria-hidden="true" />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Brak opublikowanych kolekcji tematycznych.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {collections.map((col, idx) => {
            const items = photosByCollection.get(col.id) || [];
            const cover = col.coverUrl || items[0]?.thumbUrl || items[0]?.imageUrl || '';
            return (
              <button
                key={col.id}
                type="button"
                onClick={() => onOpenCollection(col.id)}
                style={{ animationDelay: `${Math.min(idx * 45, 300)}ms` }}
                className="animate-fade-up group overflow-hidden rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] text-left flex flex-col hover:border-[#0B5FFF]/50 dark:hover:border-[#3B82F6]/60 hover:shadow-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5FFF]"
              >
                <div className="aspect-[16/10] w-full overflow-hidden bg-slate-200 dark:bg-slate-900">
                  {cover ? (
                    <div className="h-full w-full transition-transform duration-500 group-hover:scale-[1.04]">
                      <FastImage src={cover} alt={col.title} aspectClass="h-full w-full" />
                    </div>
                  ) : (
                    <div className="h-full w-full flex items-center justify-center text-slate-400">
                      <Images className="h-8 w-8" aria-hidden="true" />
                    </div>
                  )}
                </div>
                <div className="p-4 flex-1 flex flex-col gap-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-display text-xl font-bold text-[#0F172A] dark:text-[#E8EEF5] group-hover:text-[#0B5FFF] dark:group-hover:text-[#60A5FA] transition-colors leading-tight">
                      {col.title}
                    </h2>
                    <span className="inline-flex items-center rounded-md bg-[#EBF2FF] dark:bg-[#0B5FFF]/20 px-2 py-0.5 font-mono text-xs font-bold text-[#0B5FFF] dark:text-[#60A5FA] tabular-nums shrink-0">
                      {String(items.length).padStart(2, '0')}
                    </span>
                  </div>
                  {col.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {col.description}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
