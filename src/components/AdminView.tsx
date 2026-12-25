import { User } from 'firebase/auth';
import {
  Award,
  Ban,
  CheckCircle2,
  ExternalLink,
  Flag,
  FolderHeart,
  Mail,
  Megaphone,
  Pencil,
  Pin,
  PinOff,
  Search,
  Shield,
  ShieldOff,
  Star,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  createAnnouncement,
  createCollection,
  deleteAnnouncement,
  deleteCollection,
  deletePhotoComment,
  deletePhotoRecord,
  deleteReport,
  fetchAdminEntries,
  fetchAllUsers,
  fetchReports,
  grantAdminRole,
  revokeAdminRole,
  saveSiteConfig,
  setPhotoFeatured,
  setUserBanStatus,
  setUserRank,
  toggleAnnouncementPin,
  updateCollection,
  updateReportStatus,
} from '../lib/firestoreApi';
import {
  formatAverageRating,
  formatPolishDate,
  formatRelativeTime,
  isUserBanned,
} from '../lib/validation';
import {
  AdminEntry,
  AnnouncementRecord,
  AnnouncementTone,
  CATEGORY_LABELS,
  CollectionRecord,
  PhotoRecord,
  RANK_COLOR_LABELS,
  RANK_COLOR_STYLES,
  RANK_PRESETS,
  RankColor,
  REPORT_REASON_LABELS,
  ReportRecord,
  ReportStatus,
  SiteConfig,
  UserProfile,
} from '../types';
import { FastImage } from './FastImage';
import { RankBadge } from './RankBadge';

interface AdminViewProps {
  user: User | null;
  displayName: string;
  isAdmin: boolean;
  photos: PhotoRecord[];
  collections: CollectionRecord[];
  siteConfig: SiteConfig;
  announcements: AnnouncementRecord[];
  onSignIn: () => void;
  onOpenPhoto: (id: string) => void;
  onOpenCollection?: (id: string) => void;
  onPhotoUpdated?: (photo: PhotoRecord) => void;
  onPhotoDeleted: (id: string) => void;
  onUserRankUpdated?: (uid: string, customRank: string, rankColor: RankColor) => void;
  onUserBanUpdated?: (
    uid: string,
    ban: { banned: boolean; bannedUntil: string; bannedUntilMs: number; banReason: string }
  ) => void;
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
  collections,
  siteConfig,
  announcements,
  onSignIn,
  onOpenPhoto,
  onOpenCollection,
  onPhotoUpdated,
  onPhotoDeleted,
  onUserRankUpdated,
  onUserBanUpdated,
  onNotify,
}: AdminViewProps) {
  const [tab, setTab] = useState<'photos' | 'reports' | 'announcements' | 'collections' | 'users'>(
    'photos'
  );
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [adminEntries, setAdminEntries] = useState<AdminEntry[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [loadingReports, setLoadingReports] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [busyReportId, setBusyReportId] = useState<string | null>(null);
  const [busyFeaturedId, setBusyFeaturedId] = useState<string | null>(null);

  const [editingRankUid, setEditingRankUid] = useState<string | null>(null);
  const [rankDraftText, setRankDraftText] = useState('');
  const [rankDraftColor, setRankDraftColor] = useState<RankColor>('amber');
  const [savingRankUid, setSavingRankUid] = useState<string | null>(null);

  const [banningUid, setBanningUid] = useState<string | null>(null);
  const [banDuration, setBanDuration] = useState<'permanent' | '1' | '3' | '7' | '30'>('7');
  const [banReason, setBanReason] = useState('');
  const [savingBanUid, setSavingBanUid] = useState<string | null>(null);

  const [colTitle, setColTitle] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [creatingCol, setCreatingCol] = useState(false);
  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [editColTitle, setEditColTitle] = useState('');
  const [editColDesc, setEditColDesc] = useState('');
  const [busyColId, setBusyColId] = useState<string | null>(null);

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
    return users.filter((u) => {
      const providerLabel =
        u.authProvider === 'google'
          ? 'google'
          : u.authProvider === 'password'
          ? 'mail e-mail email haslo hasło'
          : '';
      return [
        u.displayName,
        u.uid,
        u.customRank || '',
        u.favoriteMap,
        u.favoriteVehicle,
        providerLabel,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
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

  const filteredCollections = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return collections;
    return collections.filter((c) => [c.title, c.description].join(' ').toLowerCase().includes(q));
  }, [collections, search]);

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

  const openRankEditor = (member: UserProfile) => {
    if (editingRankUid === member.uid) {
      setEditingRankUid(null);
      return;
    }
    setEditingRankUid(member.uid);
    setRankDraftText(member.customRank || '');
    setRankDraftColor(member.rankColor || 'amber');
  };

  const handleSaveRank = async (
    target: UserProfile,
    overrideText?: string,
    overrideColor?: RankColor
  ) => {
    const nextText = (overrideText !== undefined ? overrideText : rankDraftText).trim();
    const nextColor = overrideColor !== undefined ? overrideColor : rankDraftColor;
    setSavingRankUid(target.uid);
    try {
      const saved = await setUserRank(target.uid, nextText, nextColor);
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === target.uid
            ? { ...u, customRank: saved.customRank, rankColor: saved.rankColor }
            : u
        )
      );
      onUserRankUpdated?.(target.uid, saved.customRank, saved.rankColor);
      setEditingRankUid(null);
      onNotify(
        saved.customRank
          ? `Nadano rangę „${saved.customRank}” dla ${target.displayName}.`
          : `Usunięto rangę użytkownika ${target.displayName}.`
      );
    } catch {
      onNotify('Nie udało się zapisać rangi użytkownika.', 'error');
    } finally {
      setSavingRankUid(null);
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

  const handleToggleFeatured = async (photo: PhotoRecord) => {
    setBusyFeaturedId(photo.id);
    try {
      const next = !photo.featured;
      const saved = await setPhotoFeatured(photo.id, next, 'Zdjęcie tygodnia');
      onPhotoUpdated?.({
        ...photo,
        featured: saved.featured,
        featuredLabel: saved.featuredLabel,
      });
      onNotify(
        saved.featured
          ? `Wyróżniono „${photo.vehicleModel}” jako Zdjęcie tygodnia.`
          : `Usunięto wyróżnienie zdjęcia „${photo.vehicleModel}”.`
      );
    } catch {
      onNotify('Nie udało się zmienić statusu wyróżnienia.', 'error');
    } finally {
      setBusyFeaturedId(null);
    }
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!colTitle.trim()) {
      onNotify('Wpisz nazwę kolekcji tematycznej.', 'error');
      return;
    }
    setCreatingCol(true);
    try {
      await createCollection(user, { title: colTitle, description: colDesc });
      setColTitle('');
      setColDesc('');
      onNotify('Utworzono kolekcję tematyczną.');
    } catch {
      onNotify('Nie udało się utworzyć kolekcji.', 'error');
    } finally {
      setCreatingCol(false);
    }
  };

  const handleUpdateCollection = async (col: CollectionRecord) => {
    if (!editColTitle.trim()) {
      onNotify('Nazwa kolekcji nie może być pusta.', 'error');
      return;
    }
    setBusyColId(col.id);
    try {
      await updateCollection(col.id, {
        title: editColTitle,
        description: editColDesc,
        coverUrl: col.coverUrl || '',
      });
      setEditingColId(null);
      onNotify('Zapisano zmiany w kolekcji.');
    } catch {
      onNotify('Nie udało się zapisać zmian kolekcji.', 'error');
    } finally {
      setBusyColId(null);
    }
  };

  const handleDeleteCollection = async (col: CollectionRecord) => {
    setBusyColId(col.id);
    try {
      await deleteCollection(col.id);
      onNotify(`Usunięto kolekcję „${col.title}”.`);
    } catch {
      onNotify('Nie udało się usunąć kolekcji.', 'error');
    } finally {
      setBusyColId(null);
    }
  };

  const openBanEditor = (member: UserProfile) => {
    if (banningUid === member.uid) {
      setBanningUid(null);
      return;
    }
    setBanningUid(member.uid);
    setEditingRankUid(null);
    setBanDuration('7');
    setBanReason(member.banReason || '');
  };

  const handleBanUser = async (target: UserProfile) => {
    if (target.uid === user.uid) {
      onNotify('Nie możesz zablokować własnego konta.', 'error');
      return;
    }
    let bannedUntil = '';
    let bannedUntilMs = 0;
    if (banDuration !== 'permanent') {
      const days = Number(banDuration);
      const untilDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
      bannedUntilMs = untilDate.getTime();
      bannedUntil = untilDate.toISOString().slice(0, 10);
    }
    setSavingBanUid(target.uid);
    try {
      const saved = await setUserBanStatus(target.uid, {
        banned: true,
        bannedUntil,
        bannedUntilMs,
        banReason: banReason.trim(),
      });
      setUsers((prev) => prev.map((u) => (u.uid === target.uid ? { ...u, ...saved } : u)));
      onUserBanUpdated?.(target.uid, saved);
      setBanningUid(null);
      setBanReason('');
      onNotify(
        saved.bannedUntil
          ? `Zablokowano ${target.displayName} do ${saved.bannedUntil}.`
          : `Zablokowano konto ${target.displayName} bezterminowo.`
      );
    } catch {
      onNotify('Nie udało się zablokować użytkownika.', 'error');
    } finally {
      setSavingBanUid(null);
    }
  };

  const handleUnbanUser = async (target: UserProfile) => {
    setSavingBanUid(target.uid);
    try {
      const saved = await setUserBanStatus(target.uid, {
        banned: false,
        bannedUntil: '',
        bannedUntilMs: 0,
        banReason: '',
      });
      setUsers((prev) => prev.map((u) => (u.uid === target.uid ? { ...u, ...saved } : u)));
      onUserBanUpdated?.(target.uid, saved);
      if (banningUid === target.uid) setBanningUid(null);
      onNotify(`Odblokowano konto ${target.displayName}.`);
    } catch {
      onNotify('Nie udało się odblokować użytkownika.', 'error');
    } finally {
      setSavingBanUid(null);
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
            onClick={() => setTab('collections')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'collections'
                ? 'bg-white dark:bg-[#1F2530] text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <FolderHeart className="h-3.5 w-3.5" aria-hidden="true" />
            Kolekcje ({collections.length})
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
                : tab === 'collections'
                ? 'Szukaj kolekcji…'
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
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {photo.vehicleModel}
                        {photo.fleetNumber ? ` #${photo.fleetNumber}` : ''}
                      </p>
                      {photo.featured && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                          <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                          {photo.featuredLabel || 'Zdjęcie tygodnia'}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                      {CATEGORY_LABELS[photo.category]} · {photo.mapName} · Autor: {photo.authorName}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                      Ocena {formatAverageRating(photo.ratingSum, photo.ratingCount)} ({photo.ratingCount}) ·{' '}
                      {photo.commentsCount} komentarzy · {formatPolishDate(photo.photoDate)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyFeaturedId === photo.id}
                      onClick={() => void handleToggleFeatured(photo)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors disabled:opacity-50 ${
                        photo.featured
                          ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${photo.featured ? 'fill-current' : ''}`}
                        aria-hidden="true"
                      />
                      {photo.featured ? 'Wyróżnione' : 'Wyróżnij'}
                    </button>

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

      {/* Thematic collections management */}
      {tab === 'collections' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleCreateCollection(e)}
            className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] p-5 space-y-4"
          >
            <div className="space-y-1">
              <h2 className="inline-flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-slate-100">
                <FolderHeart
                  className="h-4 w-4 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                Nowa kolekcja tematyczna
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Po utworzeniu przypisuj zdjęcia przyciskiem „Tematy” bezpośrednio na stronie zdjęcia.
              </p>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="col-title"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Nazwa kolekcji
                </label>
                <input
                  id="col-title"
                  type="text"
                  required
                  maxLength={80}
                  value={colTitle}
                  onChange={(e) => setColTitle(e.target.value)}
                  placeholder="np. Klasyczne Ikarusy, Nocne linie, Zima 2026…"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F7F8FA] dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="col-desc"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Opis (opcjonalnie)
                </label>
                <textarea
                  id="col-desc"
                  rows={3}
                  maxLength={400}
                  value={colDesc}
                  onChange={(e) => setColDesc(e.target.value)}
                  placeholder="Krótki opis serii tematycznej…"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F7F8FA] dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={creatingCol || !colTitle.trim()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              <FolderHeart className="h-3.5 w-3.5" aria-hidden="true" />
              {creatingCol ? 'Tworzenie…' : 'Utwórz kolekcję'}
            </button>
          </form>

          <div className="lg:col-span-7 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C]">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800/80">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Istniejące kolekcje ({collections.length})
              </h3>
            </div>

            {filteredCollections.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                Brak kolekcji tematycznych.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredCollections.map((col) => {
                  const photoCount = photos.filter((p) => p.collectionIds?.includes(col.id)).length;
                  const isEditing = editingColId === col.id;
                  const isBusy = busyColId === col.id;
                  return (
                    <div key={col.id} className="p-4 space-y-3">
                      {isEditing ? (
                        <div className="space-y-3">
                          <input
                            type="text"
                            maxLength={80}
                            value={editColTitle}
                            onChange={(e) => setEditColTitle(e.target.value)}
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0D11] px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                          />
                          <textarea
                            rows={2}
                            maxLength={400}
                            value={editColDesc}
                            onChange={(e) => setEditColDesc(e.target.value)}
                            placeholder="Opis kolekcji…"
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0D11] px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy || !editColTitle.trim()}
                              onClick={() => void handleUpdateCollection(col)}
                              className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
                            >
                              {isBusy ? 'Zapisywanie…' : 'Zapisz'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingColId(null)}
                              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              Anuluj
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0 space-y-0.5">
                            <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {col.title}
                            </p>
                            {col.description && (
                              <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                                {col.description}
                              </p>
                            )}
                            <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                              {photoCount} przypisanych zdjęć
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {onOpenCollection && (
                              <button
                                type="button"
                                onClick={() => onOpenCollection(col.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                Otwórz
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingColId(col.id);
                                setEditColTitle(col.title);
                                setEditColDesc(col.description || '');
                              }}
                              aria-label={`Edytuj kolekcję ${col.title}`}
                              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeleteCollection(col)}
                              aria-label={`Usuń kolekcję ${col.title}`}
                              className="p-2 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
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
                const isEditingRank = editingRankUid === member.uid;
                const isSavingRank = savingRankUid === member.uid;
                const memberBanned = isUserBanned(member);
                const isBanning = banningUid === member.uid;
                const isSavingBan = savingBanUid === member.uid;
                return (
                  <div key={member.uid} className="px-4 py-3.5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {member.displayName}
                          </p>
                          {member.customRank && (
                            <RankBadge
                              rank={member.customRank}
                              color={member.rankColor}
                              size="sm"
                            />
                          )}
                          {(isSelf || hasAdminDoc) && (
                            <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                              · Administrator
                            </span>
                          )}
                          {memberBanned && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-400">
                              <Ban className="h-3 w-3 shrink-0" aria-hidden="true" />
                              Zablokowany{member.bannedUntil ? ` do ${member.bannedUntil}` : ' (bezterminowo)'}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono truncate tabular-nums">
                          <span>{member.uid}</span>
                          <span aria-hidden="true">·</span>
                          <span>{member.photosCount} screenów</span>
                          {member.authProvider && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-sans font-medium text-slate-700 dark:text-slate-300">
                                {member.authProvider === 'google' ? (
                                  <>
                                    <span
                                      aria-hidden="true"
                                      className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-sm bg-slate-900 dark:bg-slate-100 text-[9px] font-bold text-white dark:text-slate-950 leading-none"
                                    >
                                      G
                                    </span>
                                    Google
                                  </>
                                ) : (
                                  <>
                                    <Mail className="h-3 w-3 shrink-0" aria-hidden="true" />
                                    E-mail
                                  </>
                                )}
                              </span>
                            </>
                          )}
                        </p>
                        {memberBanned && member.banReason && (
                          <p className="mt-0.5 text-xs text-rose-600 dark:text-rose-400">
                            Powód blokady: {member.banReason}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setBanningUid(null);
                            openRankEditor(member);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                            isEditingRank
                              ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Award className="h-3.5 w-3.5" aria-hidden="true" />
                          {member.customRank ? 'Zmień rangę' : 'Nadaj rangę'}
                        </button>

                        {!isSelf && (
                          memberBanned ? (
                            <button
                              type="button"
                              disabled={isSavingBan}
                              onClick={() => void handleUnbanUser(member)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Odblokuj
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openBanEditor(member)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                                isBanning
                                  ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300'
                                  : 'border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                              }`}
                            >
                              <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                              Zablokuj
                            </button>
                          )
                        )}

                        {!isSelf && (
                          <button
                            type="button"
                            disabled={busyUid === member.uid}
                            onClick={() => void handleToggleAdmin(member)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-50 ${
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
                    </div>

                    {isBanning && !isSelf && (
                      <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/20 p-4 space-y-3">
                        <p className="text-xs font-semibold text-rose-900 dark:text-rose-200">
                          Blokada konta: {member.displayName}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <label className="block">
                            <span className="block text-xs font-medium text-rose-800 dark:text-rose-300 mb-1">
                              Czas trwania
                            </span>
                            <select
                              value={banDuration}
                              onChange={(e) =>
                                setBanDuration(
                                  e.target.value as 'permanent' | '1' | '3' | '7' | '30'
                                )
                              }
                              className="w-full rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-[#13161C] px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                            >
                              <option value="1">1 dzień</option>
                              <option value="3">3 dni</option>
                              <option value="7">7 dni</option>
                              <option value="30">30 dni</option>
                              <option value="permanent">Bezterminowo</option>
                            </select>
                          </label>
                          <label className="block sm:col-span-2">
                            <span className="block text-xs font-medium text-rose-800 dark:text-rose-300 mb-1">
                              Powód blokady (opcjonalnie)
                            </span>
                            <input
                              type="text"
                              maxLength={240}
                              value={banReason}
                              onChange={(e) => setBanReason(e.target.value)}
                              placeholder="np. Spam w komentarzach, łamanie regulaminu…"
                              className="w-full rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-[#13161C] px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                            />
                          </label>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setBanningUid(null)}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-white/70 dark:hover:bg-slate-800"
                          >
                            Anuluj
                          </button>
                          <button
                            type="button"
                            disabled={isSavingBan}
                            onClick={() => void handleBanUser(member)}
                            className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
                          >
                            {isSavingBan ? 'Blokowanie…' : 'Zablokuj konto'}
                          </button>
                        </div>
                      </div>
                    )}

                    {isEditingRank && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] p-4 space-y-3">
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Gotowe rangi (kliknij, aby wstawić):
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {RANK_PRESETS.map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  setRankDraftText(preset.label);
                                  setRankDraftColor(preset.color);
                                }}
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-opacity hover:opacity-90 ${RANK_COLOR_STYLES[preset.color]}`}
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <label className="block sm:col-span-2">
                            <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                              Nazwa rangi (widoczna w profilu, przy zdjęciach i komentarzach)
                            </span>
                            <input
                              type="text"
                              maxLength={40}
                              value={rankDraftText}
                              onChange={(e) => setRankDraftText(e.target.value)}
                              placeholder="np. Fotograf, Twórca mapy, Moderator…"
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161C] px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                            />
                          </label>

                          <label className="block">
                            <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                              Kolor rangi
                            </span>
                            <select
                              value={rankDraftColor}
                              onChange={(e) => setRankDraftColor(e.target.value as RankColor)}
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161C] px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                            >
                              {(Object.entries(RANK_COLOR_LABELS) as [RankColor, string][]).map(
                                ([val, label]) => (
                                  <option key={val} value={val}>
                                    {label}
                                  </option>
                                )
                              )}
                            </select>
                          </label>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span>Podgląd:</span>
                            {rankDraftText.trim() ? (
                              <RankBadge
                                rank={rankDraftText.trim()}
                                color={rankDraftColor}
                                size="sm"
                              />
                            ) : (
                              <span className="italic">brak rangi</span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {member.customRank && (
                              <button
                                type="button"
                                disabled={isSavingRank}
                                onClick={() => void handleSaveRank(member, '', rankDraftColor)}
                                className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50"
                              >
                                Usuń rangę
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setEditingRankUid(null)}
                              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                            >
                              Anuluj
                            </button>
                            <button
                              type="button"
                              disabled={isSavingRank || !rankDraftText.trim()}
                              onClick={() => void handleSaveRank(member)}
                              className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
                            >
                              {isSavingRank ? 'Zapisywanie…' : 'Zapisz rangę'}
                            </button>
                          </div>
                        </div>
                      </div>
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
