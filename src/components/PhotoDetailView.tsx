import { User } from 'firebase/auth';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Maximize2,
  Pencil,
  Send,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import {
  addPhotoComment,
  deletePhotoComment,
  deletePhotoRecord,
  fetchUserRating,
  submitPhotoRating,
  subscribePhotoComments,
  updatePhotoMetadata,
} from '../lib/firestoreApi';
import {
  FIELD_LIMITS,
  formatPolishDate,
  formatRelativeTime,
  sanitizeTags,
} from '../lib/validation';
import {
  CATEGORY_LABELS,
  CommentRecord,
  PhotoRecord,
  SimulatorVersion,
  VehicleCategory,
} from '../types';
import { FastImage } from './FastImage';
import { StarRating } from './StarRating';

interface PhotoDetailViewProps {
  photo: PhotoRecord;
  relatedPhotos: PhotoRecord[];
  isFavorite: boolean;
  user: User | null;
  isAdmin: boolean;
  displayName: string;
  hasPrev: boolean;
  hasNext: boolean;
  onBack: () => void;
  onPrev: () => void;
  onNext: () => void;
  onOpenPhoto: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onSignIn: () => void;
  onFilterByVehicle: (brand: string) => void;
  onFilterByMap: (mapName: string) => void;
  onOpenProfile: (uid: string) => void;
  onPhotoUpdated: (photo: PhotoRecord) => void;
  onPhotoDeleted: (id: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export function PhotoDetailView({
  photo,
  relatedPhotos,
  isFavorite,
  user,
  isAdmin,
  displayName,
  hasPrev,
  hasNext,
  onBack,
  onPrev,
  onNext,
  onOpenPhoto,
  onToggleFavorite,
  onSignIn,
  onFilterByVehicle,
  onFilterByMap,
  onOpenProfile,
  onPhotoUpdated,
  onPhotoDeleted,
  onNotify,
}: PhotoDetailViewProps) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [userRating, setUserRating] = useState<number | null>(null);
  const [ratingBusy, setRatingBusy] = useState(false);
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [commentText, setCommentText] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [copiedMode, setCopiedMode] = useState<'link' | 'discord' | null>(null);

  const [editModel, setEditModel] = useState(photo.vehicleModel);
  const [editBrand, setEditBrand] = useState(photo.vehicleBrand);
  const [editCategory, setEditCategory] = useState<VehicleCategory>(photo.category);
  const [editFleet, setEditFleet] = useState(photo.fleetNumber);
  const [editReg, setEditReg] = useState(photo.registration);
  const [editOperator, setEditOperator] = useState(photo.operator);
  const [editLine, setEditLine] = useState(photo.line);
  const [editMap, setEditMap] = useState(photo.mapName);
  const [editLocation, setEditLocation] = useState(photo.location);
  const [editSim, setEditSim] = useState<SimulatorVersion>(photo.simulator);
  const [editLivery, setEditLivery] = useState(photo.livery);
  const [editDesc, setEditDesc] = useState(photo.description);
  const [editDate, setEditDate] = useState(photo.photoDate);
  const [editTags, setEditTags] = useState(photo.tags.join(', '));

  const isOwner = Boolean(
    user && (photo.authorId === user.uid || isAdmin) && !photo.isDemoShowcase
  );

  useEffect(() => {
    setEditModel(photo.vehicleModel);
    setEditBrand(photo.vehicleBrand);
    setEditCategory(photo.category);
    setEditFleet(photo.fleetNumber);
    setEditReg(photo.registration);
    setEditOperator(photo.operator);
    setEditLine(photo.line);
    setEditMap(photo.mapName);
    setEditLocation(photo.location);
    setEditSim(photo.simulator);
    setEditLivery(photo.livery);
    setEditDesc(photo.description);
    setEditDate(photo.photoDate);
    setEditTags(photo.tags.join(', '));
    setEditing(false);
    setConfirmDelete(false);
  }, [photo]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        if (lightboxOpen) setLightboxOpen(false);
        else onBack();
      } else if (e.key === 'ArrowLeft' && hasPrev) {
        onPrev();
      } else if (e.key === 'ArrowRight' && hasNext) {
        onNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, hasPrev, hasNext, onBack, onPrev, onNext]);

  useEffect(() => {
    let active = true;
    if (photo.isDemoShowcase || !user) {
      setUserRating(null);
      return;
    }
    fetchUserRating(photo.id, user.uid)
      .then((val) => {
        if (active) setUserRating(val);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [photo.id, photo.isDemoShowcase, user]);

  useEffect(() => {
    if (photo.isDemoShowcase) {
      setComments([]);
      return;
    }
    return subscribePhotoComments(photo.id, (items) => {
      setComments(items);
    });
  }, [photo.id, photo.isDemoShowcase]);

  const handleRate = async (value: number) => {
    if (photo.isDemoShowcase) {
      onNotify(
        'To jest wpis pokazowy. Zaloguj się i zaimportuj archiwum do bazy lub dodaj własny screen, aby oceniać.',
        'info'
      );
      return;
    }
    if (!user) {
      onSignIn();
      return;
    }
    setRatingBusy(true);
    try {
      const result = await submitPhotoRating(photo, user, displayName, value, userRating);
      setUserRating(value);
      onPhotoUpdated({
        ...photo,
        ratingSum: result.ratingSum,
        ratingCount: result.ratingCount,
      });
      onNotify(`Zapisano Twoją ocenę: ${value}/5.`);
    } catch {
      onNotify('Nie udało się zapisać oceny. Spróbuj ponownie.', 'error');
    } finally {
      setRatingBusy(false);
    }
  };

  const handleCommentSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (photo.isDemoShowcase) {
      onNotify('Zaloguj się i dodaj screen do bazy, aby publikować komentarze.', 'info');
      return;
    }
    if (!user) {
      onSignIn();
      return;
    }
    const trimmed = commentText.trim();
    if (!trimmed) return;
    setCommentBusy(true);
    try {
      await addPhotoComment(photo, user, displayName, trimmed);
      setCommentText('');
      onPhotoUpdated({ ...photo, commentsCount: photo.commentsCount + 1 });
      onNotify('Komentarz został dodany.');
    } catch {
      onNotify('Nie udało się dodać komentarza.', 'error');
    } finally {
      setCommentBusy(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await deletePhotoComment(photo.id, commentId);
      onPhotoUpdated({ ...photo, commentsCount: Math.max(0, photo.commentsCount - 1) });
      onNotify('Komentarz usunięty.');
    } catch {
      onNotify('Nie udało się usunąć komentarza.', 'error');
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    setSaveBusy(true);
    const nextTags = sanitizeTags(editTags);
    try {
      await updatePhotoMetadata(photo.id, {
        vehicleBrand: editBrand,
        vehicleModel: editModel,
        category: editCategory,
        fleetNumber: editFleet,
        registration: editReg,
        operator: editOperator,
        line: editLine,
        mapName: editMap,
        location: editLocation,
        simulator: editSim,
        livery: editLivery,
        description: editDesc,
        photoDate: editDate,
        tags: nextTags,
      });
      onPhotoUpdated({
        ...photo,
        vehicleBrand: editBrand.trim(),
        vehicleModel: editModel.trim(),
        category: editCategory,
        fleetNumber: editFleet.trim(),
        registration: editReg.trim().toUpperCase(),
        operator: editOperator.trim(),
        line: editLine.trim(),
        mapName: editMap.trim(),
        location: editLocation.trim(),
        simulator: editSim,
        livery: editLivery.trim(),
        description: editDesc.trim(),
        photoDate: editDate.trim(),
        tags: nextTags,
      });
      setEditing(false);
      onNotify('Zaktualizowano dane screena.');
    } catch {
      onNotify('Nie udało się zapisać zmian.', 'error');
    } finally {
      setSaveBusy(false);
    }
  };

  const handleDeletePhoto = async () => {
    try {
      await deletePhotoRecord(photo);
      onPhotoDeleted(photo.id);
      onNotify('Zdjęcie zostało usunięte.');
    } catch {
      onNotify('Nie udało się usunąć zdjęcia.', 'error');
    }
  };

  const handleCopy = async (mode: 'link' | 'discord') => {
    const shareUrl = `${window.location.origin}${window.location.pathname}#/zdjecie/${photo.id}`;
    const text =
      mode === 'link'
        ? shareUrl
        : [
            `**${photo.vehicleModel}${photo.fleetNumber ? ` #${photo.fleetNumber}` : ''}**`,
            `${photo.operator} · ${photo.mapName}${photo.line ? ` · Linia ${photo.line}` : ''} · ${photo.simulator}`,
            shareUrl,
          ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMode(mode);
      window.setTimeout(() => setCopiedMode(null), 2000);
      onNotify(
        mode === 'link'
          ? 'Skopiowano bezpośredni link do screena.'
          : 'Skopiowano opis gotowy do wklejenia na Discord / forum.'
      );
    } catch {
      onNotify('Nie udało się skopiować do schowka.', 'error');
    }
  };

  const metadataRows: { label: string; value: string; action?: () => void }[] = [
    {
      label: 'Marka / Model',
      value: `${photo.vehicleModel} (${photo.vehicleBrand})`,
      action: () => onFilterByVehicle(photo.vehicleBrand),
    },
    { label: 'Kategoria', value: CATEGORY_LABELS[photo.category] },
    { label: 'Numer taborowy', value: photo.fleetNumber ? `#${photo.fleetNumber}` : 'Brak' },
    { label: 'Nr rejestracyjny', value: photo.registration || 'Brak' },
    { label: 'Przewoźnik / Zajezdnia', value: photo.operator },
    { label: 'Linia', value: photo.line || 'Brak / Przejazd techniczny' },
    {
      label: 'Mapa',
      value: photo.mapName,
      action: () => onFilterByMap(photo.mapName),
    },
    { label: 'Lokalizacja / Przystanek', value: photo.location },
    { label: 'Symulator', value: photo.simulator },
    { label: 'Malowanie / Dodatek', value: photo.livery || 'Standardowe' },
    { label: 'Data wykonania', value: formatPolishDate(photo.photoDate) || photo.photoDate },
    {
      label: 'Plik / Rozdzielczość',
      value:
        photo.width > 0
          ? `${photo.width}×${photo.height} px${photo.fileSizeKb > 0 ? ` · ${photo.fileSizeKb} KB` : ''}`
          : 'Link zewnętrzny',
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      {/* Top action strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Powrót do galerii
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!hasPrev}
            onClick={onPrev}
            aria-label="Poprzednie zdjęcie"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Poprzednie
          </button>
          <button
            type="button"
            disabled={!hasNext}
            onClick={onNext}
            aria-label="Następne zdjęcie"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
          >
            Następne
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main photograph frame (phototrans.eu spirit, modernized) */}
      <figure className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-[#0F1218]">
        <div className="relative group">
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            aria-label="Powiększ zdjęcie na pełny ekran"
          >
            <FastImage
              src={photo.imageUrl}
              alt={`${photo.vehicleModel} #${photo.fleetNumber} na mapie ${photo.mapName}`}
              aspectClass="aspect-[16/9] max-h-[72vh] w-full"
              fit="contain"
              priority
              fallbackTitle={photo.vehicleModel}
            />
          </button>
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label="Pełny ekran"
            className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/70 text-white text-xs font-medium hover:bg-black/85 backdrop-blur-sm transition-colors"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            Powiększ
          </button>
        </div>
      </figure>

      {/* Two-column layout: phototrans-style technical sheet + description & comments */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {photo.operator}
                  <span className="mx-2 text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  {photo.mapName}
                  <span className="mx-2 text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  {photo.simulator}
                </p>
                <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
                  {photo.vehicleModel}
                  {photo.fleetNumber && (
                    <span className="ml-2.5 font-mono text-xl sm:text-2xl font-medium text-amber-600 dark:text-amber-500 tabular-nums">
                      #{photo.fleetNumber}
                    </span>
                  )}
                </h1>
              </div>

              {isOwner && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    {editing ? 'Anuluj' : 'Edytuj'}
                  </button>
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Usuń
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleDeletePhoto}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors"
                      >
                        Potwierdź
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-2.5 py-1.5 rounded-lg text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                      >
                        Nie
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {photo.description && (
              <p className="mt-4 text-sm sm:text-[15px] leading-relaxed text-slate-700 dark:text-slate-300 max-w-[68ch]">
                {photo.description}
              </p>
            )}

            {photo.tags.length > 0 && (
              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                {photo.tags.map((tag, i) => (
                  <span key={`${tag}-${i}`}>
                    {i > 0 && (
                      <span className="mx-1.5 text-slate-300 dark:text-slate-700" aria-hidden="true">
                        ·
                      </span>
                    )}
                    <span>#{tag}</span>
                  </span>
                ))}
              </p>
            )}
          </div>

          {/* Interactive Rating */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Ocena zdjęcia
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {photo.isDemoShowcase
                  ? 'Wpis pokazowy — dodaj własny lub zaimportuj archiwum do bazy.'
                  : user
                  ? 'Kliknij gwiazdkę, aby ocenić kadr i kompozycję.'
                  : 'Zaloguj się, aby oddać głos.'}
              </p>
            </div>
            <StarRating
              ratingSum={photo.ratingSum}
              ratingCount={photo.ratingCount}
              userRating={userRating}
              interactive
              disabled={ratingBusy}
              onRate={handleRate}
            />
          </div>

          {/* Owner Inline Edit Form */}
          {editing && (
            <form
              onSubmit={handleSaveEdit}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] p-5 space-y-4"
            >
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Edytuj dane techniczne
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Marka</span>
                  <input
                    value={editBrand}
                    onChange={(e) => setEditBrand(e.target.value)}
                    maxLength={FIELD_LIMITS.vehicleBrand}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Model</span>
                  <input
                    value={editModel}
                    onChange={(e) => setEditModel(e.target.value)}
                    maxLength={FIELD_LIMITS.vehicleModel}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Nr taborowy</span>
                  <input
                    value={editFleet}
                    onChange={(e) => setEditFleet(e.target.value)}
                    maxLength={FIELD_LIMITS.fleetNumber}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Rejestracja</span>
                  <input
                    value={editReg}
                    onChange={(e) => setEditReg(e.target.value)}
                    maxLength={FIELD_LIMITS.registration}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm font-mono uppercase text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Przewoźnik</span>
                  <input
                    value={editOperator}
                    onChange={(e) => setEditOperator(e.target.value)}
                    maxLength={FIELD_LIMITS.operator}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Linia</span>
                  <input
                    value={editLine}
                    onChange={(e) => setEditLine(e.target.value)}
                    maxLength={FIELD_LIMITS.line}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Mapa</span>
                  <input
                    value={editMap}
                    onChange={(e) => setEditMap(e.target.value)}
                    maxLength={FIELD_LIMITS.mapName}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Lokalizacja</span>
                  <input
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    maxLength={FIELD_LIMITS.location}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Kategoria</span>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as VehicleCategory)}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Symulator</span>
                  <select
                    value={editSim}
                    onChange={(e) => setEditSim(e.target.value as SimulatorVersion)}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="OMSI 2">OMSI 2</option>
                    <option value="OpenOMSI">OpenOMSI</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Malowanie</span>
                  <input
                    value={editLivery}
                    onChange={(e) => setEditLivery(e.target.value)}
                    maxLength={FIELD_LIMITS.livery}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Data</span>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </label>
              </div>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Tagi</span>
                <input
                  value={editTags}
                  onChange={(e) => setEditTags(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Opis</span>
                <textarea
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  maxLength={FIELD_LIMITS.description}
                  rows={3}
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Anuluj
                </button>
                <button
                  type="submit"
                  disabled={saveBusy}
                  className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {saveBusy ? 'Zapisywanie…' : 'Zapisz zmiany'}
                </button>
              </div>
            </form>
          )}

          {/* Comments Section */}
          <section aria-label="Komentarze" className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Komentarze{' '}
              <span className="font-mono text-sm font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                ({photo.isDemoShowcase ? 0 : comments.length})
              </span>
            </h2>

            {user && !photo.isDemoShowcase ? (
              <form onSubmit={handleCommentSubmit} className="space-y-2">
                <textarea
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  maxLength={FIELD_LIMITS.commentText}
                  rows={3}
                  placeholder="Napisz komentarz o taborze, mapie lub kadrze…"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    {commentText.length}/{FIELD_LIMITS.commentText}
                  </span>
                  <button
                    type="submit"
                    disabled={commentBusy || !commentText.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-amber-400 disabled:opacity-40 transition-colors"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    {commentBusy ? 'Wysyłanie…' : 'Dodaj komentarz'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#13161C] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {photo.isDemoShowcase
                    ? 'Zaimportuj archiwum do bazy Firestore (przycisk w galerii) lub dodaj własny screen, aby komentować.'
                    : 'Zaloguj się, aby wziąć udział w dyskusji.'}
                </p>
                {!user && (
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-semibold"
                  >
                    Zaloguj się
                  </button>
                )}
              </div>
            )}

            <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {comments.length === 0 ? (
                <p className="py-6 text-sm text-slate-500 dark:text-slate-400">
                  Brak komentarzy pod tym zdjęciem. Bądź pierwszy.
                </p>
              ) : (
                comments.map((comment) => {
                  const canDelete =
                    user &&
                    (comment.authorId === user.uid || photo.authorId === user.uid || isAdmin);
                  return (
                    <article key={comment.id} className="py-4 flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => onOpenProfile(comment.authorId)}
                            className="font-semibold text-slate-900 dark:text-slate-100 hover:underline"
                          >
                            {comment.authorName}
                          </button>
                          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                            ·
                          </span>
                          <time className="text-slate-500 dark:text-slate-400">
                            {formatRelativeTime(comment.createdAt)}
                          </time>
                        </div>
                        <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words">
                          {comment.text}
                        </p>
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeleteComment(comment.id)}
                          aria-label="Usuń komentarz"
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          </section>
        </div>

        {/* Right column: Phototrans.eu metadata table */}
        <aside className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Dane pojazdu i zdjęcia
            </h2>
          </div>
          <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
            {metadataRows.map((row) => (
              <div key={row.label} className="grid grid-cols-12 gap-3 px-5 py-3 items-baseline">
                <dt className="col-span-5 text-xs text-slate-500 dark:text-slate-400">
                  {row.label}
                </dt>
                <dd className="col-span-7 text-xs sm:text-[13px] font-medium text-slate-900 dark:text-slate-100 break-words tabular-nums">
                  {row.action ? (
                    <button
                      type="button"
                      onClick={row.action}
                      className="text-left text-amber-700 dark:text-amber-400 hover:underline"
                    >
                      {row.value}
                    </button>
                  ) : (
                    row.value
                  )}
                </dd>
              </div>
            ))}
            <div className="grid grid-cols-12 gap-3 px-5 py-3 items-baseline">
              <dt className="col-span-5 text-xs text-slate-500 dark:text-slate-400">Autor</dt>
              <dd className="col-span-7 text-xs sm:text-[13px] font-medium text-slate-900 dark:text-slate-100">
                {photo.isDemoShowcase ? (
                  <span>{photo.authorName}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenProfile(photo.authorId)}
                    className="text-amber-700 dark:text-amber-400 hover:underline"
                  >
                    {photo.authorName}
                  </button>
                )}
              </dd>
            </div>
          </dl>

          {/* Utility actions: Save favorite, Copy Link, Copy for Discord/Forum */}
          <div className="border-t border-slate-200 dark:border-slate-800 px-5 py-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onToggleFavorite(photo.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                isFavorite
                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Bookmark
                className={`h-3.5 w-3.5 ${isFavorite ? 'fill-current' : ''}`}
                aria-hidden="true"
              />
              {isFavorite ? 'Zapisane' : 'Zapisz'}
            </button>

            <button
              type="button"
              onClick={() => void handleCopy('link')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {copiedMode === 'link' ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              ) : (
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copiedMode === 'link' ? 'Skopiowano' : 'Kopiuj link'}
            </button>

            <button
              type="button"
              onClick={() => void handleCopy('discord')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {copiedMode === 'discord' ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copiedMode === 'discord' ? 'Skopiowano' : 'Kopiuj na Discord'}
            </button>
          </div>
        </aside>
      </div>

      {/* Related photos strip */}
      {relatedPhotos.length > 0 && (
        <section aria-label="Powiązane zdjęcia" className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Powiązane z mapy lub taboru
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {relatedPhotos.slice(0, 3).map((rel) => (
              <button
                key={rel.id}
                type="button"
                onClick={() => onOpenPhoto(rel.id)}
                className="group text-left overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] hover:border-amber-500/70 hover:-translate-y-0.5 transition-all"
              >
                <div className="overflow-hidden">
                  <div className="transition-transform duration-500 group-hover:scale-[1.05]">
                    <FastImage
                      src={rel.thumbUrl || rel.imageUrl}
                      alt={rel.vehicleModel}
                      aspectClass="aspect-[16/10]"
                    />
                  </div>
                </div>
                <div className="p-3">
                  <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {rel.vehicleModel}
                    {rel.fleetNumber ? ` #${rel.fleetNumber}` : ''}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                    {rel.mapName}
                    {rel.line ? ` · Linia ${rel.line}` : ''}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Fullscreen Lightbox */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Podgląd zdjęcia na pełnym ekranie"
          className="animate-fade-in fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-3 sm:p-6"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Zamknij podgląd"
            className="absolute top-4 right-4 z-10 p-2.5 rounded-lg bg-white/10 text-white hover:bg-white/20 transition-all hover:scale-105"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={photo.imageUrl}
            alt={`${photo.vehicleModel} #${photo.fleetNumber}`}
            onClick={(e) => e.stopPropagation()}
            className="animate-stage-in max-h-full max-w-full object-contain select-none"
          />
        </div>
      )}
    </div>
  );
}
