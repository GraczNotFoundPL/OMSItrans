import { User } from 'firebase/auth';
import {
  CheckCircle2,
  ExternalLink,
  Flag,
  Megaphone,
  Pin,
  PinOff,
  Search,
  Shield,
  ShieldOff,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  createAnnouncement,
  deleteAnnouncement,
  deletePhotoComment,
  deletePhotoRecord,
  deleteReport,
  fetchAdminEntries,
  fetchAllUsers,
  fetchReports,
  grantAdminRole,
  revokeAdminRole,
  saveSiteConfig,
  toggleAnnouncementPin,
  updateReportStatus,
} from '../lib/firestoreApi';
import { formatAverageRating, formatPolishDate, formatRelativeTime } from '../lib/validation';
import {
  AdminEntry,
  AnnouncementRecord,
  AnnouncementTone,
  CATEGORY_LABELS,
  PhotoRecord,
  REPORT_REASON_LABELS,
  ReportRecord,
  ReportStatus,
  SiteConfig,
  UserProfile,
} from '../types';
import { FastImage } from './FastImage';

interface AdminViewProps {
  user: User | null;
  displayName: string;
  isAdmin: boolean;
  photos: PhotoRecord[];
  siteConfig: SiteConfig;
  announcements: AnnouncementRecord[];
  onSignIn: () => void;
  onOpenPhoto: (id: string) => void;
  onPhotoDeleted: (id: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

const ANNOUNCEMENT_TONE_LABELS: Record<AnnouncementTone, string> = {
  info: 'Informacja',
  warning: 'Ważne / ostrzeżenie',
  success: 'Nowość / aktualizacja',
};

export function AdminView({
  user,
  displayName,
  isAdmin,
  photos,
  siteConfig,
  announcements,
  onSignIn,
  onOpenPhoto,
  onPhotoDeleted,
  onNotify,
}: AdminViewProps) {
  const [tab, setTab] = useState<'photos' | 'reports' | 'announcements' | 'users'>('photos');
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [adminEntries, setAdminEntries] = useState<AdminEntry[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [loadingReports, setLoadingReports] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [busyReportId, setBusyReportId] = useState<string | null>(null);

  const [maintenanceEnabled, setMaintenanceEnabled] = useState(siteConfig.maintenanceEnabled);
  const [maintenanceTitle, setMaintenanceTitle] = useState(siteConfig.maintenanceTitle);
  const [maintenanceMessage, setMaintenanceMessage] = useState(siteConfig.maintenanceMessage);
  const [maintenanceUntil, setMaintenanceUntil] = useState(siteConfig.maintenanceUntil);
  const [savingConfig, setSavingConfig] = useState(false);

  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annTone, setAnnTone] = useState<AnnouncementTone>('info');
  const [annPinned, setAnnPinned] = useState(false);
  const [creatingAnn, setCreatingAnn] = useState(false);
  const [busyAnnId, setBusyAnnId] = useState<string | null>(null);

  useEffect(() => {
    setMaintenanceEnabled(siteConfig.maintenanceEnabled);
    setMaintenanceTitle(siteConfig.maintenanceTitle);
    setMaintenanceMessage(siteConfig.maintenanceMessage);
    setMaintenanceUntil(siteConfig.maintenanceUntil);
  }, [
    siteConfig.maintenanceEnabled,
    siteConfig.maintenanceTitle,
    siteConfig.maintenanceMessage,
    siteConfig.maintenanceUntil,
  ]);

  useEffect(() => {
    if (!isAdmin || !user) return;
    let active = true;
    setLoadingUsers(true);
    setLoadingReports(true);
    Promise.allSettled([fetchAllUsers(100), fetchAdminEntries(50), fetchReports(80)])
      .then(([usersRes, adminsRes, reportsRes]) => {
        if (!active) return;
        let hadError = false;
        if (usersRes.status === 'fulfilled') setUsers(usersRes.value);
        else hadError = true;
        if (adminsRes.status === 'fulfilled') setAdminEntries(adminsRes.value);
        else hadError = true;
        if (reportsRes.status === 'fulfilled') setReports(reportsRes.value);
        else hadError = true;
        if (hadError) {
          onNotify('Część danych panelu admina nie mogła zostać pobrana.', 'error');
        }
      })
      .finally(() => {
        if (active) {
          setLoadingUsers(false);
          setLoadingReports(false);
        }
      });
    return () => {
      active = false;
    };
  }, [isAdmin, user, onNotify]);

  const adminUidSet = useMemo(
    () => new Set(adminEntries.map((a) => a.uid)),
    [adminEntries]
  );

  const livePhotos = useMemo(
    () => photos.filter((p) => !p.isDemoShowcase),
    [photos]
  );

  const filteredPhotos = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return livePhotos;
    return livePhotos.filter((p) =>
      [p.vehicleModel, p.vehicleBrand, p.fleetNumber, p.mapName, p.operator, p.authorName]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [livePhotos, search]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) =>
      [u.displayName, u.uid, u.favoriteMap, u.favoriteVehicle].join(' ').toLowerCase().includes(q)
    );
  }, [users, search]);

  const openReportsCount = useMemo(
    () => reports.filter((r) => r.status === 'open').length,
    [reports]
  );

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return reports;
    return reports.filter((r) =>
      [r.photoTitle, r.targetAuthorName, r.reporterName, r.details, r.commentText || '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [reports, search]);

  const filteredAnnouncements = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...announcements].sort((a, b) => Number(b.pinned) - Number(a.pinned));
    if (!q) return sorted;
    return sorted.filter((a) =>
      [a.title, a.body, a.authorName].join(' ').toLowerCase().includes(q)
    );
  }, [announcements, search]);

  const totalComments = livePhotos.reduce((acc, p) => acc + p.commentsCount, 0);
  const totalRatings = livePhotos.reduce((acc, p) => acc + p.ratingCount, 0);

  if (!user) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center space-y-4">
        <Shield className="h-9 w-9 mx-auto text-amber-600 dark:text-amber-500" aria-hidden="true" />
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Tryb administratora
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Zaloguj się przez Google uprawnionym kontem administratora, aby moderować zdjęcia, komentarze i użytkowników.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="px-5 py-2.5 rounded-lg bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 text-sm font-semibold hover:bg-slate-800 dark:hover:bg-amber-400 transition-colors"
        >
          Zaloguj się przez Google
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center space-y-3">
        <ShieldOff className="h-9 w-9 mx-auto text-slate-400" aria-hidden="true" />
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Brak uprawnień administratora
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Twoje aktualne konto Google nie znajduje się na liście administratorów OMSItrans.
        </p>
      </div>
    );
  }

  const handleDelete = async (photo: PhotoRecord) => {
    try {
      await deletePhotoRecord(photo);
      setConfirmDeleteId(null);
      onPhotoDeleted(photo.id);
      onNotify(`Usunięto zdjęcie ${photo.vehicleModel}.`);
    } catch {
      onNotify('Nie udało się usunąć zdjęcia.', 'error');
    }
  };

  const handleToggleAdmin = async (target: UserProfile) => {
    if (target.uid === user.uid) {
      onNotify('Nie możesz odebrać uprawnień samemu sobie.', 'error');
      return;
    }
    setBusyUid(target.uid);
    try {
      if (adminUidSet.has(target.uid)) {
        await revokeAdminRole(target.uid);
        setAdminEntries((prev) => prev.filter((a) => a.uid !== target.uid));
        onNotify(`Odebrano uprawnienia admina: ${target.displayName}.`);
      } else {
        const entry = await grantAdminRole(user, target.uid, target.displayName);
        setAdminEntries((prev) => [...prev, entry]);
        onNotify(`Nadano uprawnienia admina: ${target.displayName}.`);
      }
    } catch {
      onNotify('Operacja zmiany uprawnień nie powiodła się.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleReportStatus = async (reportId: string, status: ReportStatus) => {
    setBusyReportId(reportId);
    try {
      await updateReportStatus(reportId, status);
      setReports((prev) => prev.map((r) => (r.id === reportId ? { ...r, status } : r)));
      onNotify(status === 'resolved' ? 'Oznaczono jako rozwiązane.' : 'Zgłoszenie odrzucono.');
    } catch {
      onNotify('Nie udało się zaktualizować zgłoszenia.', 'error');
    } finally {
      setBusyReportId(null);
    }
  };

  const handleDeleteReportedTarget = async (report: ReportRecord) => {
    setBusyReportId(report.id);
    try {
      if (report.targetType === 'comment') {
        await deletePhotoComment(report.photoId, report.targetId);
      } else {
        const photo = photos.find((p) => p.id === report.photoId);
        if (photo) {
          await deletePhotoRecord(photo);
          onPhotoDeleted(photo.id);
        }
      }
      await updateReportStatus(report.id, 'resolved');
      setReports((prev) =>
        prev.map((r) => (r.id === report.id ? { ...r, status: 'resolved' } : r))
      );
      onNotify(
        report.targetType === 'comment'
          ? 'Komentarz usunięty, zgłoszenie rozwiązane.'
          : 'Zdjęcie usunięte, zgłoszenie rozwiązane.'
      );
    } catch {
      onNotify('Nie udało się usunąć zgłoszonej treści.', 'error');
    } finally {
      setBusyReportId(null);
    }
  };

  const handleRemoveReport = async (reportId: string) => {
    setBusyReportId(reportId);
    try {
      await deleteReport(reportId);
      setReports((prev) => prev.filter((r) => r.id !== reportId));
      onNotify('Usunięto wpis zgłoszenia.');
    } catch {
      onNotify('Nie udało się usunąć wpisu zgłoszenia.', 'error');
    } finally {
      setBusyReportId(null);
    }
  };

  const handleSaveSiteConfig = async (overrideEnabled?: boolean) => {
    const nextEnabled = overrideEnabled !== undefined ? overrideEnabled : maintenanceEnabled;
    setSavingConfig(true);
    try {
      await saveSiteConfig(user, {
        maintenanceEnabled: nextEnabled,
        maintenanceTitle,
        maintenanceMessage,
        maintenanceUntil,
      });
      setMaintenanceEnabled(nextEnabled);
      onNotify(
        nextEnabled
          ? 'Przerwa techniczna została włączona — strona jest zablokowana dla użytkowników.'
          : 'Zapisano ustawienia serwisu — strona jest dostępna dla wszystkich.'
      );
    } catch {
      onNotify('Nie udało się zapisać ustawień serwisu.', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) {
      onNotify('Wpisz tytuł oraz treść ogłoszenia.', 'error');
      return;
    }
    setCreatingAnn(true);
    try {
      await createAnnouncement(user, displayName, {
        title: annTitle,
        body: annBody,
        tone: annTone,
        pinned: annPinned,
      });
      setAnnTitle('');
      setAnnBody('');
      setAnnTone('info');
      setAnnPinned(false);
      onNotify('Ogłoszenie zostało opublikowane na stronie głównej.');
    } catch {
      onNotify('Nie udało się opublikować ogłoszenia.', 'error');
    } finally {
      setCreatingAnn(false);
    }
  };

  const handleTogglePin = async (ann: AnnouncementRecord) => {
    setBusyAnnId(ann.id);
    try {
      await toggleAnnouncementPin(ann.id, !ann.pinned);
      onNotify(!ann.pinned ? 'Ogłoszenie przypięte na górze.' : 'Odpięto ogłoszenie.');
    } catch {
      onNotify('Nie udało się zmienić przypięcia.', 'error');
    } finally {
      setBusyAnnId(null);
    }
  };

  const handleDeleteAnnouncement = async (annId: string) => {
    setBusyAnnId(annId);
    try {
      await deleteAnnouncement(annId);
      onNotify('Usunięto ogłoszenie.');
    } catch {
      onNotify('Nie udało się usunąć ogłoszenia.', 'error');
    } finally {
      setBusyAnnId(null);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
            Logowanie zweryfikowane · {user.email}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Panel administratora
          </h1>
        </div>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-b border-slate-200 dark:border-slate-800 pb-5 tabular-nums">
        <div>
          <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {livePhotos.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Zdjęć w bazie</p>
        </div>
        <div>
          <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {totalRatings}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Łącznie ocen</p>
        </div>
        <div>
          <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {totalComments}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Komentarzy</p>
        </div>
        <div>
          <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {users.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Użytkowników</p>
        </div>
      </div>

      {/* Tab switcher + filter input */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#13161C] self-start overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setTab('photos')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'photos'
                ? 'bg-white dark:bg-[#1F2530] text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Moderacja zdjęć ({livePhotos.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'reports'
                ? 'bg-white dark:bg-[#1F2530] text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Flag className="h-3.5 w-3.5" aria-hidden="true" />
            Zgłoszenia
            {openReportsCount > 0 ? (
              <span className="font-mono font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                ({openReportsCount})
              </span>
            ) : (
              <span className="font-mono tabular-nums">({reports.length})</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('announcements')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'announcements'
                ? 'bg-white dark:bg-[#1F2530] text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
            Ogłoszenia i serwis
            {siteConfig.maintenanceEnabled && (
              <span
                className="h-2 w-2 rounded-full bg-amber-500 shrink-0"
                title="Przerwa techniczna aktywna"
              />
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'users'
                ? 'bg-white dark:bg-[#1F2530] text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Użytkownicy ({users.length})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              tab === 'photos'
                ? 'Szukaj zdjęcia lub autora…'
                : tab === 'reports'
                ? 'Szukaj zgłoszenia…'
                : tab === 'announcements'
                ? 'Szukaj ogłoszenia…'
                : 'Szukaj użytkownika…'
            }
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] pl-9 pr-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
      </div>

      {/* Photos moderation table */}
      {tab === 'photos' && (
        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C]">
          {filteredPhotos.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              {livePhotos.length === 0
                ? 'Brak zdjęć w bazie Firestore.'
                : 'Brak wyników pasujących do wyszukiwania.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredPhotos.map((photo) => (
                <div
                  key={photo.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-4 px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onOpenPhoto(photo.id)}
                    className="w-full sm:w-28 shrink-0 overflow-hidden rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                  >
                    <FastImage
                      src={photo.thumbUrl || photo.imageUrl}
                      alt={photo.vehicleModel}
                      aspectClass="aspect-[16/10]"
                    />
                  </button>

                  <div className="flex-1 min-w-0">
                    <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {photo.vehicleModel}
                      {photo.fleetNumber ? ` #${photo.fleetNumber}` : ''}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                      {CATEGORY_LABELS[photo.category]} · {photo.mapName} · Autor: {photo.authorName}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                      Ocena {formatAverageRating(photo.ratingSum, photo.ratingCount)} ({photo.ratingCount}) ·{' '}
                      {photo.commentsCount} komentarzy · {formatPolishDate(photo.photoDate)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenPhoto(photo.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      Otwórz
                    </button>

                    {confirmDeleteId === photo.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleDelete(photo)}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                        >
                          Usuń
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                        >
                          Anuluj
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(photo.id)}
                        aria-label={`Usuń zdjęcie ${photo.vehicleModel}`}
                        className="p-2 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Moderation Reports queue */}
      {tab === 'reports' && (
        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C]">
          {loadingReports ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Ładowanie zgłoszeń…
            </div>
          ) : filteredReports.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Brak zgłoszeń do rozpatrzenia.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredReports.map((report) => {
                const isBusy = busyReportId === report.id;
                const isOpen = report.status === 'open';
                return (
                  <div key={report.id} className="p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-xs font-medium">
                          <span
                            className={
                              isOpen
                                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                : report.status === 'resolved'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }
                          >
                            {isOpen
                              ? 'Otwarte'
                              : report.status === 'resolved'
                              ? 'Rozwiązane'
                              : 'Odrzucone'}
                          </span>
                          <span className="mx-1.5 text-slate-300 dark:text-slate-700">·</span>
                          <span className="text-slate-700 dark:text-slate-300">
                            {report.targetType === 'photo' ? 'Zdjęcie' : 'Komentarz'}
                          </span>
                          <span className="mx-1.5 text-slate-300 dark:text-slate-700">·</span>
                          <span className="text-amber-700 dark:text-amber-400">
                            {REPORT_REASON_LABELS[report.reason]}
                          </span>
                        </p>
                        <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {report.photoTitle}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Autor treści: {report.targetAuthorName} · Zgłosił(a): {report.reporterName}{' '}
                          · {formatRelativeTime(report.createdAt)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenPhoto(report.photoId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        Otwórz zdjęcie
                      </button>
                    </div>

                    {report.commentText && (
                      <blockquote className="rounded-lg bg-slate-50 dark:bg-[#0B0D11] border border-slate-200/80 dark:border-slate-800 px-3 py-2 text-xs text-slate-700 dark:text-slate-300">
                        „{report.commentText}”
                      </blockquote>
                    )}

                    {report.details && (
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Opis zgłaszającego: {report.details}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {isOpen && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteReportedTarget(report)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {report.targetType === 'photo' ? 'Usuń zdjęcie' : 'Usuń komentarz'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleReportStatus(report.id, 'resolved')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-xs font-medium disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Rozwiązane
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleReportStatus(report.id, 'dismissed')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Odrzuć
                          </button>
                        </>
                      )}
                      {!isOpen && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleRemoveReport(report.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Usuń z archiwum
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Announcements & Maintenance mode management */}
      {tab === 'announcements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Maintenance mode panel */}
          <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="inline-flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  <Wrench className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  Blokada strony / przerwa techniczna
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Po włączeniu wszyscy poza administratorami zobaczą komunikat serwisowy.
                </p>
              </div>
              <span
                className={`text-xs font-semibold whitespace-nowrap ${
                  siteConfig.maintenanceEnabled
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {siteConfig.maintenanceEnabled ? 'Zablokowana' : 'Dostępna'}
              </span>
            </div>

            <div className="space-y-3 pt-1">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={maintenanceEnabled}
                  onChange={(e) => setMaintenanceEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-amber-600 focus:ring-amber-500"
                />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Włącz tryb przerwy technicznej
                </span>
              </label>

              <div className="space-y-1">
                <label
                  htmlFor="maintenance-title"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Tytuł komunikatu
                </label>
                <input
                  id="maintenance-title"
                  type="text"
                  maxLength={120}
                  value={maintenanceTitle}
                  onChange={(e) => setMaintenanceTitle(e.target.value)}
                  placeholder="Przerwa techniczna"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F7F8FA] dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="maintenance-message"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Treść dla użytkowników
                </label>
                <textarea
                  id="maintenance-message"
                  rows={3}
                  maxLength={600}
                  value={maintenanceMessage}
                  onChange={(e) => setMaintenanceMessage(e.target.value)}
                  placeholder="Trwają prace konserwacyjne nad OMSItrans. Wrócimy niebawem."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F7F8FA] dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="maintenance-until"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Planowany powrót (opcjonalnie)
                </label>
                <input
                  id="maintenance-until"
                  type="text"
                  maxLength={100}
                  value={maintenanceUntil}
                  onChange={(e) => setMaintenanceUntil(e.target.value)}
                  placeholder="np. dzisiaj około 21:00"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F7F8FA] dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
              <button
                type="button"
                disabled={savingConfig}
                onClick={() => void handleSaveSiteConfig()}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {savingConfig ? 'Zapisywanie…' : 'Zapisz ustawienia serwisu'}
              </button>
              {siteConfig.maintenanceEnabled ? (
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => void handleSaveSiteConfig(false)}
                  className="px-3.5 py-2 rounded-lg border border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-xs font-medium disabled:opacity-50"
                >
                  Odblokuj stronę
                </button>
              ) : (
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => void handleSaveSiteConfig(true)}
                  className="px-3.5 py-2 rounded-lg border border-amber-300 dark:border-amber-800/70 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-xs font-medium disabled:opacity-50"
                >
                  Zablokuj teraz
                </button>
              )}
            </div>
          </section>

          {/* Homepage announcements panel */}
          <section className="lg:col-span-7 space-y-5">
            <form
              onSubmit={(e) => void handleCreateAnnouncement(e)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] p-5 space-y-4"
            >
              <div className="space-y-1">
                <h2 className="inline-flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  <Megaphone className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  Nowe ogłoszenie na stronę główną
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Komunikat pojawi się nad galerią. Użytkownicy mogą go zamknąć lokalnie w swojej przeglądarce.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label
                    htmlFor="ann-title"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    Tytuł
                  </label>
                  <input
                    id="ann-title"
                    type="text"
                    required
                    maxLength={120}
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder="np. Nowa funkcja: zmiana zdjęcia profilowego"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F7F8FA] dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="ann-tone"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    Typ komunikatu
                  </label>
                  <select
                    id="ann-tone"
                    value={annTone}
                    onChange={(e) => setAnnTone(e.target.value as AnnouncementTone)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F7F8FA] dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    {(Object.entries(ANNOUNCEMENT_TONE_LABELS) as [AnnouncementTone, string][]).map(
                      ([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="ann-body"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Treść ogłoszenia
                </label>
                <textarea
                  id="ann-body"
                  rows={3}
                  required
                  maxLength={1000}
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  placeholder="Napisz krótką wiadomość dla społeczności OMSItrans…"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F7F8FA] dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={annPinned}
                    onChange={(e) => setAnnPinned(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-amber-600 focus:ring-amber-500"
                  />
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Przypnij na górze
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={creatingAnn || !annTitle.trim() || !annBody.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
                  {creatingAnn ? 'Publikowanie…' : 'Opublikuj ogłoszenie'}
                </button>
              </div>
            </form>

            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C]">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Opublikowane ogłoszenia ({announcements.length})
                </h3>
              </div>

              {filteredAnnouncements.length === 0 ? (
                <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Brak aktywnych ogłoszeń.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredAnnouncements.map((ann) => {
                    const isBusy = busyAnnId === ann.id;
                    const accentClass =
                      ann.tone === 'warning'
                        ? 'border-l-amber-500'
                        : ann.tone === 'success'
                        ? 'border-l-emerald-500'
                        : 'border-l-sky-500';
                    return (
                      <div
                        key={ann.id}
                        className={`border-l-4 ${accentClass} p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3`}
                      >
                        <div className="space-y-1 min-w-0">
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                              {ANNOUNCEMENT_TONE_LABELS[ann.tone]}
                            </span>
                            {ann.pinned && (
                              <span className="ml-2 inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
                                · <Pin className="h-3 w-3" aria-hidden="true" /> Przypięte
                              </span>
                            )}
                            <span className="mx-1.5 text-slate-300 dark:text-slate-700">·</span>
                            {ann.authorName}
                            <span className="mx-1.5 text-slate-300 dark:text-slate-700">·</span>
                            {formatRelativeTime(ann.createdAt)}
                          </p>
                          <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {ann.title}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400 whitespace-pre-wrap">
                            {ann.body}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleTogglePin(ann)}
                            aria-label={ann.pinned ? 'Odepnij ogłoszenie' : 'Przypnij ogłoszenie'}
                            title={ann.pinned ? 'Odepnij ogłoszenie' : 'Przypnij ogłoszenie'}
                            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                          >
                            {ann.pinned ? (
                              <PinOff className="h-3.5 w-3.5" />
                            ) : (
                              <Pin className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteAnnouncement(ann.id)}
                            aria-label={`Usuń ogłoszenie ${ann.title}`}
                            title="Usuń ogłoszenie"
                            className="p-2 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Users & Admin roles table */}
      {tab === 'users' && (
        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C]">
          {loadingUsers ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Ładowanie listy użytkowników…
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Brak użytkowników do wyświetlenia.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredUsers.map((member) => {
                const isSelf = member.uid === user.uid;
                const hasAdminDoc = adminUidSet.has(member.uid);
                return (
                  <div
                    key={member.uid}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {member.displayName}
                        {(isSelf || hasAdminDoc) && (
                          <span className="ml-2 text-xs font-medium text-amber-700 dark:text-amber-400">
                            · Administrator
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono truncate tabular-nums">
                        {member.uid} · {member.photosCount} screenów
                      </p>
                    </div>

                    {!isSelf && (
                      <button
                        type="button"
                        disabled={busyUid === member.uid}
                        onClick={() => void handleToggleAdmin(member)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                          hasAdminDoc
                            ? 'border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                            : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {hasAdminDoc ? (
                          <>
                            <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                            Odbierz admina
                          </>
                        ) : (
                          <>
                            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                            Nadaj admina
                          </>
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
