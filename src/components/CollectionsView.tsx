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
        <div className="py-16 text-center space-y-4">
          <FolderHeart className="h-9 w-9 mx-auto text-slate-400" aria-hidden="true" />
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Nie znaleziono kolekcji tematycznej
          </h1>
          <button
            type="button"
            onClick={onBackToList}
            className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-semibold"
          >
            Wszystkie kolekcje
          </button>
        </div>
      );
    }

    return (
      <div className="space-y-6 pb-10">
        <button
          type="button"
          onClick={onBackToList}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Wszystkie kolekcje tematyczne
        </button>

        <div className="border-b border-slate-200 dark:border-slate-800 pb-5 space-y-1.5">
          <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
            Kolekcja tematyczna · {items.length} zdjęć
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {col.title}
          </h1>
          {col.description && (
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-[68ch] whitespace-pre-wrap">
              {col.description}
            </p>
          )}
        </div>

        {items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] py-14 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Administrator nie dodał jeszcze żadnych zdjęć do tej kolekcji.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {items.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => onOpenPhoto(photo.id)}
                className="group text-left overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] hover:border-amber-500/70 hover:-translate-y-0.5 transition-all"
              >
                <div className="overflow-hidden">
                  <div className="transition-transform duration-500 group-hover:scale-[1.05]">
                    <FastImage
                      src={photo.thumbUrl || photo.imageUrl}
                      alt={photo.vehicleModel}
                      aspectClass="aspect-[16/10]"
                    />
                  </div>
                </div>
                <div className="p-4 space-y-1">
                  <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {photo.vehicleModel}
                    {photo.fleetNumber ? (
                      <span className="ml-1.5 font-mono text-xs text-amber-700 dark:text-amber-400">
                        #{photo.fleetNumber}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {photo.mapName} · {photo.operator}
                  </p>
                  <p className="pt-1 flex items-center gap-1.5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" aria-hidden="true" />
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
    <div className="space-y-6 pb-10">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
          Zestawienia administracji
        </p>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Kolekcje tematyczne
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Tematyczne serie zdjęć wybrane i uporządkowane przez zespół OMSItrans.
        </p>
      </div>

      {collections.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] py-14 px-6 text-center space-y-2">
          <FolderHeart className="h-8 w-8 mx-auto text-slate-400" aria-hidden="true" />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Brak opublikowanych kolekcji tematycznych.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {collections.map((col) => {
            const items = photosByCollection.get(col.id) || [];
            const cover = col.coverUrl || items[0]?.thumbUrl || items[0]?.imageUrl || '';
            return (
              <button
                key={col.id}
                type="button"
                onClick={() => onOpenCollection(col.id)}
                className="group text-left overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] hover:border-amber-500/70 hover:-translate-y-0.5 transition-all flex flex-col"
              >
                <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-[#0B0D11]">
                  {cover ? (
                    <div className="h-full w-full transition-transform duration-500 group-hover:scale-[1.05]">
                      <FastImage src={cover} alt={col.title} aspectClass="h-full w-full" />
                    </div>
                  ) : (
                    <div className="h-full w-full flex items-center justify-center text-slate-400">
                      <Images className="h-8 w-8" aria-hidden="true" />
                    </div>
                  )}
                </div>
                <div className="p-4 flex-1 flex flex-col gap-1.5">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors">
                    {col.title}
                  </h2>
                  {col.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {col.description}
                    </p>
                  )}
                  <p className="mt-auto pt-2 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {items.length} zdjęć w kolekcji
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
