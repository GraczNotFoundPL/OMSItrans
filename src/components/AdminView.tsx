import { User } from 'firebase/auth';
import {
  CheckCircle2,
  ExternalLink,
  Flag,
  Search,
  Shield,
  ShieldOff,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  deletePhotoComment,
  deletePhotoRecord,
  deleteReport,
  fetchAdminEntries,
  fetchAllUsers,
  fetchReports,
  grantAdminRole,
  revokeAdminRole,
  updateReportStatus,
} from '../lib/firestoreApi';
import { formatAverageRating, formatPolishDate, formatRelativeTime } from '../lib/validation';
import {
  AdminEntry,
  CATEGORY_LABELS,
  PhotoRecord,
  REPORT_REASON_LABELS,
  ReportRecord,
  ReportStatus,
  UserProfile,
} from '../types';
import { FastImage } from './FastImage';

interface AdminViewProps {
  user: User | null;
  isAdmin: boolean;
  photos: PhotoRecord[];
  onSignIn: () => void;
  onOpenPhoto: (id: string) => void;
  onPhotoDeleted: (id: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export function AdminView({
  user,
  isAdmin,
  photos,
  onSignIn,
  onOpenPhoto,
  onPhotoDeleted,
  onNotify,
}: AdminViewProps) {
  const [tab, setTab] = useState<'photos' | 'reports' | 'users'>('photos');
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [adminEntries, setAdminEntries] = useState<AdminEntry[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [loadingReports, setLoadingReports] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [busyReportId, setBusyReportId] = useState<string | null>(null);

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
