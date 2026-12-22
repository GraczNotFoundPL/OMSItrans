import { User } from 'firebase/auth';
import { Ban, Check, Link as LinkIcon, Upload } from 'lucide-react';
import { ChangeEvent, DragEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { isCloudinaryConfigured } from '../lib/cloudinary';
import { uploadScreenshotAndCreateDoc } from '../lib/firestoreApi';
import { CompressedImageBundle, compressScreenshot } from '../lib/imageUtils';
import { FIELD_LIMITS, isUserBanned, isValidImageUrl } from '../lib/validation';
import {
  CATEGORY_LABELS,
  PhotoRecord,
  POPULAR_BRANDS,
  POPULAR_MAPS,
  SimulatorVersion,
  UserProfile,
  VehicleCategory,
} from '../types';

import { VehicleCopyPicker } from './VehicleCopyPicker';

export interface UploadPrefill {
  vehicleBrand?: string;
  vehicleModel?: string;
  category?: VehicleCategory;
  fleetNumber?: string;
  registration?: string;
  operator?: string;
  livery?: string;
  simulator?: SimulatorVersion;
  mapName?: string;
  line?: string;
  location?: string;
}

interface UploadViewProps {
  user: User | null;
  currentProfile?: UserProfile | null;
  displayName: string;
  existingPhotos?: PhotoRecord[];
  prefill?: UploadPrefill | null;
  onPrefillConsumed?: () => void;
  onSignIn: () => void;
  onUploaded: (photo: PhotoRecord) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export function UploadView({
  user,
  currentProfile,
  displayName,
  existingPhotos = [],
  prefill,
  onPrefillConsumed,
  onSignIn,
  onUploaded,
  onNotify,
}: UploadViewProps) {
  const cloudinaryReady = isCloudinaryConfigured();
  const [sourceMode, setSourceMode] = useState<'file' | 'url'>('file');
  const [bundle, setBundle] = useState<CompressedImageBundle | null>(null);
  const [originalKb, setOriginalKb] = useState<number>(0);
  const [compressing, setCompressing] = useState(false);
  const [externalUrl, setExternalUrl] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [vehicleBrand, setVehicleBrand] = useState('Solaris');
  const [vehicleModel, setVehicleModel] = useState('');
  const [category, setCategory] = useState<VehicleCategory>('autobus');
  const [fleetNumber, setFleetNumber] = useState('');
  const [registration, setRegistration] = useState('');
  const [operator, setOperator] = useState('');
  const [line, setLine] = useState('');
  const [mapName, setMapName] = useState('');
  const [location, setLocation] = useState('');
  const [simulator, setSimulator] = useState<SimulatorVersion>('OMSI 2');
  const [livery, setLivery] = useState('');
  const [photoDate, setPhotoDate] = useState(new Date().toISOString().slice(0, 10));
  const [tagsRaw, setTagsRaw] = useState('');
  const [description, setDescription] = useState('');
  const [watermarkEnabled, setWatermarkEnabled] = useState(true);
  const [webpQuality, setWebpQuality] = useState<number>(0.85);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const rawFileRef = useRef<File | null>(null);

  useEffect(() => {
    if (!prefill) return;
    if (prefill.vehicleBrand) setVehicleBrand(prefill.vehicleBrand);
    if (prefill.vehicleModel) setVehicleModel(prefill.vehicleModel);
    if (prefill.category) setCategory(prefill.category);
    if (prefill.fleetNumber !== undefined) setFleetNumber(prefill.fleetNumber);
    if (prefill.registration !== undefined) setRegistration(prefill.registration);
    if (prefill.operator) setOperator(prefill.operator);
    if (prefill.livery !== undefined) setLivery(prefill.livery);
    if (prefill.simulator) setSimulator(prefill.simulator);
    if (prefill.mapName !== undefined) setMapName(prefill.mapName);
    if (prefill.line !== undefined) setLine(prefill.line);
    if (prefill.location !== undefined) setLocation(prefill.location);
    onPrefillConsumed?.();
  }, [prefill, onPrefillConsumed]);

  const handleCopyFromPhoto = (source: PhotoRecord, includeLocation: boolean) => {
    setVehicleBrand(source.vehicleBrand);
    setVehicleModel(source.vehicleModel);
    setCategory(source.category);
    setFleetNumber(source.fleetNumber);
    setRegistration(source.registration);
    setOperator(source.operator);
    setLivery(source.livery);
    setSimulator(source.simulator);
    if (includeLocation) {
      setMapName(source.mapName);
      setLine(source.line);
      setLocation(source.location);
    }
    onNotify(
      includeLocation
        ? `Skopiowano dane pojazdu i miejsca z: ${source.vehicleModel}${source.fleetNumber ? ` #${source.fleetNumber}` : ''}.`
        : `Skopiowano dane pojazdu z: ${source.vehicleModel}${source.fleetNumber ? ` #${source.fleetNumber}` : ''}.`
    );
  };

  useEffect(() => {
    return () => {
      if (bundle?.previewUrl) URL.revokeObjectURL(bundle.previewUrl);
    };
  }, [bundle]);

  const watermarkText = watermarkEnabled
    ? `© ${displayName || user?.displayName || 'Autor'} · OMSItrans`
    : undefined;

  const compressWithOptions = async (file: File, enableWm: boolean, quality: number) => {
    setErrorMsg('');
    setCompressing(true);
    try {
      const wm = enableWm
        ? `© ${displayName || user?.displayName || 'Autor'} · OMSItrans`
        : undefined;
      const compressed = await compressScreenshot(file, { watermarkText: wm, quality });
      setOriginalKb(Math.max(1, Math.round(file.size / 1024)));
      setBundle(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Nie udało się przetworzyć obrazu.');
    } finally {
      setCompressing(false);
    }
  };

  const handleFile = async (file: File) => {
    rawFileRef.current = file;
    await compressWithOptions(file, watermarkEnabled, webpQuality);
  };

  const handleToggleWatermark = (nextEnabled: boolean) => {
    setWatermarkEnabled(nextEnabled);
    if (rawFileRef.current) {
      void compressWithOptions(rawFileRef.current, nextEnabled, webpQuality);
    }
  };

  const handleChangeQuality = (nextQuality: number) => {
    setWebpQuality(nextQuality);
    if (rawFileRef.current) {
      void compressWithOptions(rawFileRef.current, watermarkEnabled, nextQuality);
    }
  };

  const onFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleFile(file);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!user) {
      onSignIn();
      return;
    }

    if (sourceMode === 'file' && !bundle) {
      setErrorMsg('Wybierz plik zrzutu ekranu albo przełącz się na link HTTPS.');
      return;
    }
    if (sourceMode === 'url' && !isValidImageUrl(externalUrl)) {
      setErrorMsg('Podaj poprawny bezpośredni adres obrazu rozpoczynający się od https://');
      return;
    }
    if (!vehicleBrand.trim() || !vehicleModel.trim() || !operator.trim() || !mapName.trim() || !location.trim()) {
      setErrorMsg('Uzupełnij wszystkie wymagane pola taborowe i lokalizacyjne.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await uploadScreenshotAndCreateDoc(user, displayName, {
        bundle: sourceMode === 'file' ? bundle : null,
        externalImageUrl: sourceMode === 'url' ? externalUrl.trim() : '',
        vehicleBrand,
        vehicleModel,
        category,
        fleetNumber,
        registration,
        operator,
        line,
        mapName,
        location,
        simulator,
        livery,
        description,
        photoDate,
        tagsRaw,
      });
      onNotify('Screen został opublikowany w galerii.');
      onUploaded(created);
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (raw.includes('EMAIL_NOT_VERIFIED')) {
        setErrorMsg(
          'Twój adres e-mail nie jest jeszcze zweryfikowany. Kliknij link aktywacyjny w mailu, a potem naciśnij „Sprawdź ponownie” na pasku u góry strony.'
        );
      } else if (raw.startsWith('CLOUDINARY_NOT_CONFIGURED:')) {
        setErrorMsg(
          'Cloudinary nie jest jeszcze podpięty. Podaj Cloud name i Upload preset, aby włączyć bezpośredni upload WebP, albo użyj zakładki „Link HTTPS”.'
        );
      } else if (raw.startsWith('CLOUDINARY_ERROR:')) {
        setErrorMsg(
          `Cloudinary odrzucił plik (${raw.replace('CLOUDINARY_ERROR:', '').trim()}). Spróbuj ponownie albo użyj zakładki „Link HTTPS”.`
        );
      } else if (raw.includes('permission-denied') || raw.includes('PERMISSION_DENIED')) {
        setErrorMsg(
          'Brak uprawnień do zapisu w bazie Firestore. Upewnij się, że masz zweryfikowany e-mail i odśwież stronę (F5).'
        );
      } else {
        setErrorMsg('Nie udało się opublikować screena. Sprawdź dane i spróbuj ponownie.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center space-y-4">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
          Dodaj screen do galerii
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Zaloguj się przez e-mail i hasło lub Google, aby przesyłać zrzuty ekranu z OMSI 2 i OpenOMSI, opisywać tabor oraz otrzymywać powiadomienia.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="px-5 py-2.5 rounded-lg bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 text-sm font-semibold hover:bg-slate-800 dark:hover:bg-amber-400 transition-colors"
        >
          Zaloguj się
        </button>
      </div>
    );
  }

  if (isUserBanned(currentProfile)) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center space-y-4">
        <Ban className="h-9 w-9 mx-auto text-rose-600 dark:text-rose-400" aria-hidden="true" />
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
          Dodawanie zdjęć jest zablokowane
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {currentProfile?.bannedUntil
            ? `Twoje konto ma blokadę do dnia ${currentProfile.bannedUntil}.`
            : 'Twoje konto ma bezterminową blokadę publikowania.'}
          {currentProfile?.banReason ? ` Powód: ${currentProfile.banReason}` : ''}
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl pb-10 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Nowy zrzut ekranu
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Pliki są konwertowane do WebP bez zmiany rozdzielczości (np. 1920×1080 zostaje 1920×1080) i zapisywane w Cloudinary z osobną miniaturką.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Source mode switcher */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] p-5 space-y-4">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B0D11]">
            <button
              type="button"
              onClick={() => setSourceMode('file')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                sourceMode === 'file'
                  ? 'bg-white dark:bg-[#1C212B] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Plik (auto WebP)
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('url')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                sourceMode === 'url'
                  ? 'bg-white dark:bg-[#1C212B] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <LinkIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Link HTTPS
            </button>
          </div>

          {sourceMode === 'file' ? (
            <div className="space-y-4">
              {!cloudinaryReady && (
                <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  Bezpośredni upload do Cloudinary czeka na konfigurację (<span className="font-mono">cloudName</span> i unsigned <span className="font-mono">uploadPreset</span>). Podgląd i konwersja WebP działają lokalnie — aby od razu opublikować, użyj tymczasowo zakładki „Link HTTPS”.
                </div>
              )}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={onDrop}
                className={`rounded-xl border border-dashed p-5 sm:p-6 text-center transition-colors ${
                  dragActive
                    ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-500/10'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={onFileChange}
                  className="hidden"
                />
                {bundle ? (
                  <div className="space-y-3">
                    <img
                      src={bundle.previewUrl}
                      alt="Podgląd skompresowanego screena"
                      className="mx-auto max-h-72 rounded-lg object-contain bg-black"
                    />
                    <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-sans font-medium">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Gotowe jako WebP (pełna rozdzielczość)
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {bundle.width}×{bundle.height} px
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {originalKb} KB → {bundle.fileSizeKb} KB (miniatura {bundle.thumbSizeKb} KB)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
                    >
                      Zmień plik
                    </button>
                  </div>
                ) : (
                  <div className="py-6 space-y-3">
                    <Upload className="h-8 w-8 mx-auto text-slate-400" aria-hidden="true" />
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      {compressing
                        ? 'Konwertowanie do WebP…'
                        : 'Przeciągnij screen PNG/JPG/WebP tutaj lub wybierz z dysku'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Oryginalna rozdzielczość bez zmniejszania (WebP) + szybka miniatura 640 px do siatki.
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 py-2.5 rounded-lg bg-slate-900 text-white dark:bg-slate-800 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-slate-700 transition-colors min-h-[40px]"
                    >
                      Wybierz plik
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-lg bg-slate-50 dark:bg-[#0B0D11] border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Jakość WebP (bez zmiany rozdzielczości)
                    </span>
                    <span className="font-mono text-[11px] text-amber-700 dark:text-amber-400 tabular-nums">
                      {Math.round(webpQuality * 100)}%
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { value: 0.92, label: 'Wysoka', hint: '92%' },
                      { value: 0.85, label: 'Zalecana', hint: '85%' },
                      { value: 0.75, label: 'Oszczędna', hint: '75%' },
                    ].map((opt) => {
                      const active = webpQuality === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => handleChangeQuality(opt.value)}
                          disabled={compressing}
                          className={`rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors border min-h-[36px] ${
                            active
                              ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161C] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                          }`}
                        >
                          {opt.label} ({opt.hint})
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex items-start gap-3 rounded-lg bg-slate-50 dark:bg-[#0B0D11] border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={watermarkEnabled}
                    onChange={(e) => handleToggleWatermark(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 accent-amber-600 shrink-0"
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    Dodaj dyskretny znak wodny autora na pełnym zdjęciu{' '}
                    {watermarkText && (
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        ({watermarkText})
                      </span>
                    )}
                    . Miniaturki w siatce pozostają bez podpisu.
                  </span>
                </label>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Bezpośredni adres HTTPS obrazu (Imgur, Postimages, GitHub Raw)
                </span>
                <input
                  type="url"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  maxLength={FIELD_LIMITS.imageUrl}
                  placeholder="https://i.imgur.com/..."
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </label>
              {isValidImageUrl(externalUrl) && (
                <img
                  src={externalUrl}
                  alt="Podgląd z linku"
                  referrerPolicy="no-referrer"
                  className="max-h-64 rounded-lg border border-slate-200 dark:border-slate-800 object-contain"
                />
              )}
            </div>
          )}
        </div>

        {/* Vehicle and location metadata fields */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] p-5 space-y-5">
          <div className="flex flex-col gap-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Opis taboru i miejsca
            </h2>
            <VehicleCopyPicker
              photos={existingPhotos}
              buttonLabel="Skopiuj dane pojazdu z innego zdjęcia"
              onSelect={handleCopyFromPhoto}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Marka pojazdu *
              </span>
              <input
                list="omsi-brands"
                value={vehicleBrand}
                onChange={(e) => setVehicleBrand(e.target.value)}
                maxLength={FIELD_LIMITS.vehicleBrand}
                required
                placeholder="np. Solaris"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <datalist id="omsi-brands">
                {POPULAR_BRANDS.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </label>

            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Model pojazdu *
              </span>
              <input
                value={vehicleModel}
                onChange={(e) => setVehicleModel(e.target.value)}
                maxLength={FIELD_LIMITS.vehicleModel}
                required
                placeholder="np. Solaris Urbino 18 IV Electric"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Kategoria *
              </span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as VehicleCategory)}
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
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Numer taborowy
              </span>
              <input
                value={fleetNumber}
                onChange={(e) => setFleetNumber(e.target.value)}
                maxLength={FIELD_LIMITS.fleetNumber}
                placeholder="np. 8543"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Nr rejestracyjny
              </span>
              <input
                value={registration}
                onChange={(e) => setRegistration(e.target.value)}
                maxLength={FIELD_LIMITS.registration}
                placeholder="np. WI 8543A"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm font-mono uppercase text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Przewoźnik / Zajezdnia *
              </span>
              <input
                value={operator}
                onChange={(e) => setOperator(e.target.value)}
                maxLength={FIELD_LIMITS.operator}
                required
                placeholder="np. MZA Warszawa"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Linia</span>
              <input
                value={line}
                onChange={(e) => setLine(e.target.value)}
                maxLength={FIELD_LIMITS.line}
                placeholder="np. 180"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Mapa (OMSI 2 / OpenOMSI) *
              </span>
              <input
                list="omsi-maps"
                value={mapName}
                onChange={(e) => setMapName(e.target.value)}
                maxLength={FIELD_LIMITS.mapName}
                required
                placeholder="np. Fikcyjna Warszawa"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <datalist id="omsi-maps">
                {POPULAR_MAPS.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </label>

            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Lokalizacja / Przystanek / Ulica *
              </span>
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                maxLength={FIELD_LIMITS.location}
                required
                placeholder="np. Pętla Chomiczówka / Al. Wólczyńska"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Symulator *
              </span>
              <select
                value={simulator}
                onChange={(e) => setSimulator(e.target.value as SimulatorVersion)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="OMSI 2">OMSI 2</option>
                <option value="OpenOMSI">OpenOMSI</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Malowanie / Autor dodatku
              </span>
              <input
                value={livery}
                onChange={(e) => setLivery(e.target.value)}
                maxLength={FIELD_LIMITS.livery}
                placeholder="np. MZA Warszawa 2024"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Data wykonania
              </span>
              <input
                type="date"
                value={photoDate}
                onChange={(e) => setPhotoDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Tagi (oddzielone przecinkiem, max 8)
              </span>
              <input
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="warszawa, solaris, noc"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Opis / okoliczności wykonania
            </span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={FIELD_LIMITS.description}
              rows={4}
              placeholder="Opisz kurs, pogodę, użyte modyfikacje graficzne lub ciekawostkę o pojeździe…"
              className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </label>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
            {errorMsg}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting || compressing}
            className="w-full sm:w-auto px-6 py-3 rounded-lg bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 text-sm font-semibold hover:bg-slate-800 dark:hover:bg-amber-400 disabled:opacity-50 transition-colors min-h-[44px]"
          >
            {submitting ? 'Publikowanie…' : 'Opublikuj screena'}
          </button>
        </div>
      </form>
    </div>
  );
}
