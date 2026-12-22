import { onAuthStateChanged, sendEmailVerification, signOut, User } from 'firebase/auth';
import {
  ArrowRight,
  Bell,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Megaphone,
  MessageSquare,
  Moon,
  Pin,
  Search,
  Shield,
  Shuffle,
  SlidersHorizontal,
  Star,
  Sun,
  Wrench,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminView } from './components/AdminView';
import { AuthModal } from './components/AuthModal';
import { CatalogView } from './components/CatalogView';
import { CollectionsView } from './components/CollectionsView';
import { FastImage } from './components/FastImage';
import { Header } from './components/Header';
import { MaintenanceScreen } from './components/MaintenanceScreen';
import { NotificationsPanel } from './components/NotificationsPanel';
import { PhotoDetailView } from './components/PhotoDetailView';
import { ProfileView } from './components/ProfileView';
import { RankingView } from './components/RankingView';
import { RegisterView } from './components/RegisterView';
import { UploadPrefill, UploadView } from './components/UploadView';
import { VehicleView } from './components/VehicleView';
import { groupPhotosByVehicle } from './lib/vehicleKey';
import { loadFavoriteIds, saveFavoriteIds } from './lib/favorites';
import { auth, testConnection } from './lib/firebase';
import {
  checkIsAdmin,
  deleteNotification,
  ensureUserProfile,
  fetchAllUsers,
  fetchCommunityPhotos,
  fetchFullPhotoUrl,
  fetchPhotoById,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeAnnouncements,
  subscribeCollections,
  subscribeSiteConfig,
  subscribeUserNotifications,
} from './lib/firestoreApi';
import {
  getBrowserNotificationPreference,
  isBrowserNotificationSupported,
  requestBrowserNotificationPermission,
  setBrowserNotificationPreference,
  showBrowserNotification,
} from './lib/notifications';
import { formatAverageRating, formatRelativeTime } from './lib/validation';
import {
  AnnouncementRecord,
  AppView,
  CATEGORY_LABELS,
  CollectionRecord,
  DEFAULT_SITE_CONFIG,
  NotificationRecord,
  PhotoRecord,
  SiteConfig,
  UserProfile,
  VehicleCategory,
} from './types';

interface ParsedRoute {
  view: AppView;
  param: string | null;
}

function parseHash(): ParsedRoute {
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw) return { view: 'gallery', param: null };
  const [segment, param] = raw.split('/');
  if (segment === 'pojazdy') return { view: 'vehicles', param: null };
  if (segment === 'pojazd' && param) return { view: 'vehicle', param };
  if (segment === 'mapy') return { view: 'maps', param: null };
  if (segment === 'kolekcje') return { view: 'collections', param: null };
  if (segment === 'kolekcja' && param) return { view: 'collection', param };
  if (segment === 'ranking') return { view: 'ranking', param: null };
  if (segment === 'dodaj') return { view: 'upload', param: null };
  if (segment === 'rejestracja') return { view: 'register', param: null };
  if (segment === 'profil') return { view: 'profile', param: param || null };
  if (segment === 'admin') return { view: 'admin', param: null };
  if (segment === 'zdjecie' && param) return { view: 'photo', param };
  return { view: 'gallery', param: null };
}

function buildHash(view: AppView, param?: string | null): string {
  switch (view) {
    case 'vehicles':
      return '#/pojazdy';
    case 'vehicle':
      return param ? `#/pojazd/${param}` : '#/pojazdy';
    case 'maps':
      return '#/mapy';
    case 'collections':
      return '#/kolekcje';
    case 'collection':
      return param ? `#/kolekcja/${param}` : '#/kolekcje';
    case 'ranking':
      return '#/ranking';
    case 'upload':
      return '#/dodaj';
    case 'register':
      return '#/rejestracja';
    case 'admin':
      return '#/admin';
    case 'profile':
      return param ? `#/profil/${param}` : '#/profil';
    case 'photo':
      return param ? `#/zdjecie/${param}` : '#/';
    default:
      return '#/';
  }
}

export default function App() {
  const [route, setRoute] = useState<ParsedRoute>(() => parseHash());
  const [darkMode, setDarkMode] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [communityPhotos, setCommunityPhotos] = useState<PhotoRecord[]>([]);
  const [photosLoading, setPhotosLoading] = useState(true);
  const [photosError, setPhotosError] = useState<string | null>(null);
  const [directPhoto, setDirectPhoto] = useState<PhotoRecord | null>(null);
  const [directPhotoLoading, setDirectPhotoLoading] = useState(false);

  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [browserNotifEnabled, setBrowserNotifEnabled] = useState(() =>
    getBrowserNotificationPreference()
  );
  const [browserNotifPermission, setBrowserNotifPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => (isBrowserNotificationSupported() ? Notification.permission : 'unsupported'));
  const seenNotifIdsRef = useRef<Set<string> | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<VehicleCategory | 'all'>('all');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [mapFilter, setMapFilter] = useState<string>('all');
  const [simFilter, setSimFilter] = useState<'all' | 'OMSI 2' | 'OpenOMSI'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'rating' | 'comments'>('newest');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteIds());

  const [toast, setToast] = useState<{ msg: string; tone: 'info' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [spotlightPaused, setSpotlightPaused] = useState(false);
  const [uploadPrefill, setUploadPrefill] = useState<UploadPrefill | null>(null);

  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [collections, setCollections] = useState<CollectionRecord[]>([]);
  const [usersById, setUsersById] = useState<Record<string, UserProfile>>({});
  const [dismissedAnnouncementIds, setDismissedAnnouncementIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('omsitrans-dismissed-announcements');
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  const notify = useCallback((msg: string, tone: 'info' | 'error' = 'info') => {
    setToast({ msg, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  const navigate = useCallback((view: AppView, param?: string | null) => {
    const targetHash = buildHash(view, param);
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    } else {
      setRoute({ view, param: param || null });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onHashChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    void testConnection();
  }, []);

  useEffect(() => {
    return onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setEmailVerified(Boolean(nextUser?.emailVerified));
      if (nextUser) {
        try {
          if (nextUser.emailVerified) {
            await nextUser.getIdToken(false).catch(() => {});
          }
          const [p, adminFlag] = await Promise.all([
            ensureUserProfile(nextUser),
            checkIsAdmin(nextUser).catch(() => false),
          ]);
          setProfile(p);
          setIsAdmin(adminFlag);
        } catch (err) {
          console.error('Auth profile sync error:', err);
          setProfile(null);
          setIsAdmin(false);
        }
      } else {
        setProfile(null);
        setIsAdmin(false);
        setNotifications([]);
        seenNotifIdsRef.current = null;
      }
      setAuthReady(true);
    });
  }, []);

  const loadPhotos = useCallback(async () => {
    setPhotosLoading(true);
    setPhotosError(null);
    try {
      const items = await fetchCommunityPhotos(80);
      setCommunityPhotos(items);
    } catch (err) {
      console.error('Load photos error:', err);
      const msg = 'Nie udało się pobrać listy zdjęć z bazy Firestore.';
      setPhotosError(msg);
      notify(msg, 'error');
    } finally {
      setPhotosLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadPhotos();
  }, [loadPhotos]);

  useEffect(() => {
    const unsubConfig = subscribeSiteConfig(setSiteConfig);
    const unsubAnnouncements = subscribeAnnouncements(setAnnouncements, 20);
    const unsubCollections = subscribeCollections(setCollections, 40);
    fetchAllUsers(100)
      .then((list) => {
        const map: Record<string, UserProfile> = {};
        for (const u of list) map[u.uid] = u;
        setUsersById(map);
      })
      .catch(() => {});
    return () => {
      unsubConfig();
      unsubAnnouncements();
      unsubCollections();
    };
  }, []);

  const dismissAnnouncement = useCallback((id: string) => {
    setDismissedAnnouncementIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id].slice(-50);
      try {
        localStorage.setItem('omsitrans-dismissed-announcements', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const visibleAnnouncements = useMemo(() => {
    const dismissed = new Set(dismissedAnnouncementIds);
    return announcements
      .filter((ann) => !dismissed.has(ann.id))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [announcements, dismissedAnnouncementIds]);

  useEffect(() => {
    if (!authReady || !user) return;
    return subscribeUserNotifications(user.uid, (items) => {
      if (seenNotifIdsRef.current === null) {
        seenNotifIdsRef.current = new Set(items.map((i) => i.id));
      } else {
        for (const item of items) {
          if (!seenNotifIdsRef.current.has(item.id) && !item.read) {
            seenNotifIdsRef.current.add(item.id);
            showBrowserNotification(
              item.photoTitle,
              item.message,
              `#/zdjecie/${item.photoId}`
            );
          }
        }
      }
      setNotifications(items);
    });
  }, [authReady, user]);

  const toggleTheme = () => {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('omsitrans-theme', next ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  };

  const handleSignIn = () => {
    setAuthModalOpen(true);
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      notify('Wysłaliśmy ponownie link weryfikacyjny na Twój e-mail.');
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
      if (code === 'auth/too-many-requests') {
        notify('Link był już niedawno wysłany. Sprawdź skrzynkę (również Spam) i odczekaj minutę.', 'info');
      } else {
        notify('Nie udało się wysłać linku weryfikacyjnego. Spróbuj za chwilę.', 'error');
      }
    }
  };

  const handleRefreshVerification = async () => {
    const current = auth.currentUser;
    if (!current) return;
    try {
      await current.reload();
    } catch (err) {
      console.error('Auth reload error:', err);
      notify('Nie udało się połączyć z Firebase Auth, aby sprawdzić status konta.', 'error');
      return;
    }

    const refreshed = auth.currentUser;
    if (!refreshed) return;
    setUser(refreshed);
    setEmailVerified(Boolean(refreshed.emailVerified));

    if (!refreshed.emailVerified) {
      notify('E-mail nie został jeszcze potwierdzony. Sprawdź skrzynkę i folder Spam.', 'info');
      return;
    }

    // Force-refresh ID token so Firestore rules immediately see email_verified == true
    try {
      await refreshed.getIdToken(true);
    } catch (err) {
      console.error('Token refresh error:', err);
    }

    try {
      const [p, adminFlag] = await Promise.all([
        ensureUserProfile(refreshed),
        checkIsAdmin(refreshed).catch(() => false),
      ]);
      setProfile(p);
      setIsAdmin(adminFlag);
      notify('Adres e-mail zweryfikowany! Pełny dostęp aktywny.');
    } catch (err) {
      console.error('Profile activation error:', err);
      notify('E-mail potwierdzony, ale odśwież stronę (F5), aby dokończyć aktywację profilu.', 'info');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setNotifOpen(false);
    notify('Wylogowano.');
    if (route.view === 'profile' || route.view === 'upload') {
      navigate('gallery');
    }
  };

  const handleToggleBrowserNotif = async () => {
    if (!isBrowserNotificationSupported()) {
      notify('Ta przeglądarka nie obsługuje powiadomień systemowych.', 'error');
      return;
    }
    if (browserNotifEnabled) {
      setBrowserNotificationPreference(false);
      setBrowserNotifEnabled(false);
      notify('Wyłączono powiadomienia systemowe.');
      return;
    }
    const perm = await requestBrowserNotificationPermission();
    setBrowserNotifPermission(perm);
    if (perm === 'granted') {
      setBrowserNotifEnabled(true);
      notify('Włączono powiadomienia systemowe.');
    } else {
      notify('Powiadomienia zostały zablokowane w ustawieniach przeglądarki.', 'error');
    }
  };

  const allPhotos = communityPhotos;

  const availableBrands = useMemo(
    () => Array.from(new Set(allPhotos.map((p) => p.vehicleBrand))).sort((a, b) => a.localeCompare(b, 'pl')),
    [allPhotos]
  );

  const availableMaps = useMemo(
    () => Array.from(new Set(allPhotos.map((p) => p.mapName))).sort((a, b) => a.localeCompare(b, 'pl')),
    [allPhotos]
  );

  const toggleFavorite = useCallback((id: string) => {
    setFavoriteIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      saveFavoriteIds(next);
      return next;
    });
  }, []);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const filteredPhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allPhotos.filter((p) => {
      if (onlyFavorites && !favoriteSet.has(p.id)) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (brandFilter !== 'all' && p.vehicleBrand !== brandFilter) return false;
      if (mapFilter !== 'all' && p.mapName !== mapFilter) return false;
      if (simFilter !== 'all' && p.simulator !== simFilter) return false;
      if (q) {
        const haystack = [
          p.vehicleBrand,
          p.vehicleModel,
          p.fleetNumber,
          p.registration,
          p.operator,
          p.line,
          p.mapName,
          p.location,
          p.authorName,
          p.tags.join(' '),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'rating') {
      sorted.sort((a, b) => {
        const avgA = a.ratingCount > 0 ? a.ratingSum / a.ratingCount : 0;
        const avgB = b.ratingCount > 0 ? b.ratingSum / b.ratingCount : 0;
        return avgB - avgA || b.ratingCount - a.ratingCount;
      });
    } else if (sortBy === 'comments') {
      sorted.sort((a, b) => b.commentsCount - a.commentsCount);
    }
    return sorted;
  }, [allPhotos, searchQuery, categoryFilter, brandFilter, mapFilter, simFilter, sortBy, onlyFavorites, favoriteSet]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    onlyFavorites ||
    categoryFilter !== 'all' ||
    brandFilter !== 'all' ||
    mapFilter !== 'all' ||
    simFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setOnlyFavorites(false);
    setCategoryFilter('all');
    setBrandFilter('all');
    setMapFilter('all');
    setSimFilter('all');
  };

  const openRandomPhoto = () => {
    if (allPhotos.length === 0) return;
    const pool = activePhoto ? allPhotos.filter((p) => p.id !== activePhoto.id) : allPhotos;
    const target = pool[Math.floor(Math.random() * pool.length)] || allPhotos[0];
    navigate('photo', target.id);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const totalCommentsCount = allPhotos.reduce((acc, p) => acc + p.commentsCount, 0);
  const spotlightPhotos = useMemo(() => {
    const prioritized = [...allPhotos].sort(
      (a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured))
    );
    return prioritized.slice(0, Math.min(prioritized.length, 5));
  }, [allPhotos]);
  const safeSpotlightIndex =
    spotlightPhotos.length > 0 ? spotlightIndex % spotlightPhotos.length : 0;
  const featuredPhoto = spotlightPhotos[safeSpotlightIndex] || null;
  const [featuredFullUrl, setFeaturedFullUrl] = useState('');

  useEffect(() => {
    if (!featuredPhoto) {
      setFeaturedFullUrl('');
      return;
    }
    let active = true;
    setFeaturedFullUrl(featuredPhoto.imageUrl);
    fetchFullPhotoUrl(featuredPhoto)
      .then((resolved) => {
        if (active && resolved) setFeaturedFullUrl(resolved);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [featuredPhoto]);

  useEffect(() => {
    if (route.view !== 'gallery' || hasActiveFilters || spotlightPaused || spotlightPhotos.length <= 1) {
      return;
    }
    const timer = window.setInterval(() => {
      setSpotlightIndex((prev) => (prev + 1) % spotlightPhotos.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [route.view, hasActiveFilters, spotlightPaused, spotlightPhotos.length]);

  const activePhotoIndex =
    route.view === 'photo' && route.param
      ? allPhotos.findIndex((p) => p.id === route.param)
      : -1;
  const activePhoto =
    activePhotoIndex >= 0
      ? allPhotos[activePhotoIndex]
      : route.view === 'photo' && route.param && directPhoto?.id === route.param
      ? directPhoto
      : null;

  useEffect(() => {
    if (route.view !== 'photo' || !route.param) {
      setDirectPhoto(null);
      return;
    }
    if (activePhotoIndex >= 0) {
      setDirectPhoto(null);
      return;
    }
    let active = true;
    setDirectPhotoLoading(true);
    fetchPhotoById(route.param)
      .then((found) => {
        if (active) setDirectPhoto(found);
      })
      .catch(() => {
        if (active) setDirectPhoto(null);
      })
      .finally(() => {
        if (active) setDirectPhotoLoading(false);
      });
    return () => {
      active = false;
    };
  }, [route.view, route.param, activePhotoIndex]);
  const vehicleSummaries = useMemo(() => groupPhotosByVehicle(allPhotos), [allPhotos]);
  const activeVehicle =
    route.view === 'vehicle' && route.param
      ? vehicleSummaries.find((v) => v.key === route.param) || null
      : null;

  if (siteConfig.maintenanceEnabled && !authReady) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#0B0D11]" aria-busy="true" />
    );
  }

  if (siteConfig.maintenanceEnabled && !isAdmin) {
    return (
      <>
        <MaintenanceScreen
          config={siteConfig}
          isSignedIn={Boolean(user)}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
        />
        <AuthModal
          open={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          onOpenRegister={() => {
            setAuthModalOpen(false);
            notify('Rejestracja jest tymczasowo wstrzymana na czas przerwy technicznej.', 'info');
          }}
          onSuccess={(msg) => notify(msg)}
        />
        {toast && (
          <div
            role="status"
            className={`animate-toast-in fixed bottom-6 right-4 z-50 max-w-sm rounded-xl border px-4 py-3 text-xs font-medium shadow-lg ${
              toast.tone === 'error'
                ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950 text-rose-900 dark:text-rose-100'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1C212B] text-slate-900 dark:text-slate-100'
            }`}
          >
            {toast.msg}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-[#0F172A] dark:bg-[#0B0D11] dark:text-[#F1F5F9] pb-16 md:pb-0">
      <Header
        activeView={route.view}
        isSignedIn={Boolean(user)}
        onNavigate={(view) => navigate(view)}
        onSignIn={() => void handleSignIn()}
      />

      {/* Slim workspace utility bar: search, notifications, dark theme */}
      <div className="border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0F1218]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (route.view !== 'gallery') navigate('gallery');
              }}
              placeholder="Szukaj modelu, linii, #taboru lub mapy…"
              aria-label="Szukaj w galerii"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F7F8FA] dark:bg-[#13161C] pl-9 pr-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('admin')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap min-h-[36px] ${
                  route.view === 'admin'
                    ? 'border-amber-500 bg-amber-600 text-white'
                    : 'border-amber-500/40 bg-amber-50/70 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/20'
                }`}
              >
                <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Panel admina</span>
              </button>
            )}

            <button
              type="button"
              onClick={openRandomPhoto}
              disabled={allPhotos.length === 0}
              title="Losowe zdjęcie"
              aria-label="Otwórz losowe zdjęcie"
              className="inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors min-h-[36px] min-w-[36px]"
            >
              <Shuffle className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (!user) {
                  void handleSignIn();
                } else {
                  setNotifOpen(true);
                }
              }}
              aria-label={`Powiadomienia (${unreadCount} nieprzeczytanych)`}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[36px]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400 font-semibold">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={darkMode ? 'Przełącz na jasny motyw' : 'Przełącz na ciemny motyw'}
              className="group inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[36px] min-w-[36px]"
            >
              <span
                key={darkMode ? 'sun' : 'moon'}
                className="inline-flex transition-transform duration-300 group-hover:rotate-12"
              >
                {darkMode ? (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      {user && !emailVerified && (
        <div className="border-b border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30">
          <div className="mx-auto max-w-7xl px-4 py-2.5 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
            <span>
              Potwierdź swój adres e-mail ({user.email}), aby dodawać zdjęcia, oceny i komentarze.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleResendVerification()}
                className="font-semibold underline hover:no-underline"
              >
                Wyślij link ponownie
              </button>
              <button
                type="button"
                onClick={() => void handleRefreshVerification()}
                className="px-2.5 py-1 rounded-md bg-amber-600 text-white font-semibold hover:bg-amber-700"
              >
                Sprawdź ponownie
              </button>
            </div>
          </div>
        </div>
      )}

      {siteConfig.maintenanceEnabled && isAdmin && (
        <div className="border-b border-amber-300 dark:border-amber-800 bg-amber-100/90 dark:bg-amber-950/50">
          <div className="mx-auto max-w-7xl px-4 py-2 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 dark:text-amber-200">
            <span className="inline-flex items-center gap-2 font-medium">
              <Wrench className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Przerwa techniczna aktywna — inni użytkownicy widzą ekran blokady.
            </span>
            <button
              type="button"
              onClick={() => navigate('admin')}
              className="font-semibold underline hover:no-underline"
            >
              Zarządzaj w panelu admina
            </button>
          </div>
        </div>
      )}

      <main
        key={`${route.view}:${route.param || ''}`}
        className="animate-view-enter mx-auto w-full max-w-7xl flex-1 px-4 pt-6 sm:px-6 lg:px-8"
      >
        {route.view === 'gallery' && (
          <div className="space-y-8 pb-10">
            {/* Homepage Announcements */}
            {visibleAnnouncements.length > 0 && (
              <section aria-label="Ogłoszenia administracji" className="space-y-2.5">
                {visibleAnnouncements.map((ann) => {
                  const borderAccent =
                    ann.tone === 'warning'
                      ? 'border-l-amber-500 bg-amber-50/70 dark:bg-amber-950/20 border-amber-200/80 dark:border-amber-900/50'
                      : ann.tone === 'success'
                      ? 'border-l-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-900/50'
                      : 'border-l-sky-500 bg-white dark:bg-[#13161C] border-slate-200 dark:border-slate-800';
                  const iconColor =
                    ann.tone === 'warning'
                      ? 'text-amber-700 dark:text-amber-400'
                      : ann.tone === 'success'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-sky-700 dark:text-sky-400';
                  return (
                    <div
                      key={ann.id}
                      className={`rounded-xl border border-l-4 px-4 py-3.5 flex items-start gap-3 ${borderAccent}`}
                    >
                      <Megaphone
                        className={`h-4 w-4 mt-0.5 shrink-0 ${iconColor}`}
                        aria-hidden="true"
                      />
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {ann.title}
                          </h2>
                          {ann.pinned && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                              <Pin className="h-3 w-3" aria-hidden="true" />
                              Przypięte
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {formatRelativeTime(ann.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs sm:text-[13px] leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                          {ann.body}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => dismissAnnouncement(ann.id)}
                        aria-label={`Zamknij ogłoszenie ${ann.title}`}
                        className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </section>
            )}

            {/* Cinema Spotlight Showcase + Thumbnail Switcher + Marquee */}
            {!hasActiveFilters && featuredPhoto && (
              <section className="space-y-4">
                <div
                  className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#0B0D11]"
                  onMouseEnter={() => setSpotlightPaused(true)}
                  onMouseLeave={() => setSpotlightPaused(false)}
                >
                  <div
                    key={featuredPhoto.id}
                    className="animate-stage-in relative aspect-[16/10] sm:aspect-[21/10] lg:aspect-[24/9] w-full overflow-hidden"
                  >
                    <div className="h-full w-full animate-ken-burns">
                      <FastImage
                        src={featuredFullUrl || featuredPhoto.imageUrl}
                        alt={`${featuredPhoto.vehicleModel} na mapie ${featuredPhoto.mapName}`}
                        aspectClass="h-full w-full"
                        priority
                        fallbackTitle={featuredPhoto.vehicleModel}
                      />
                    </div>
                  </div>

                  {/* Measured dark contrast scrim */}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/15" />

                  {/* Carousel controls */}
                  {spotlightPhotos.length > 1 && (
                    <div className="hidden sm:flex items-center gap-1.5 absolute top-4 right-4 z-10">
                      <button
                        type="button"
                        aria-label="Poprzedni slajd"
                        onClick={() =>
                          setSpotlightIndex(
                            (prev) => (prev - 1 + spotlightPhotos.length) % spotlightPhotos.length
                          )
                        }
                        className="p-2 rounded-lg bg-black/55 hover:bg-black/80 text-white backdrop-blur-sm transition-all hover:scale-105 active:scale-95"
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Następny slajd"
                        onClick={() =>
                          setSpotlightIndex((prev) => (prev + 1) % spotlightPhotos.length)
                        }
                        className="p-2 rounded-lg bg-black/55 hover:bg-black/80 text-white backdrop-blur-sm transition-all hover:scale-105 active:scale-95"
                      >
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  {/* Spotlight content anchored bottom */}
                  <div
                    key={`meta-${featuredPhoto.id}`}
                    className="animate-fade-up absolute inset-x-0 bottom-0 p-5 sm:p-8 lg:p-10 flex flex-col md:flex-row md:items-end justify-between gap-5"
                  >
                    <div className="max-w-2xl space-y-2">
                      {featuredPhoto.featured && (
                        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                          <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                          {featuredPhoto.featuredLabel || 'Zdjęcie tygodnia'}
                        </p>
                      )}
                      <p className="text-xs font-medium text-amber-300/95">
                        OMSI 2 &amp; OpenOMSI
                        <span className="mx-2 text-white/40" aria-hidden="true">
                          ·
                        </span>
                        {featuredPhoto.mapName}
                        {featuredPhoto.line ? ` · Linia ${featuredPhoto.line}` : ''}
                        <span className="mx-2 text-white/40" aria-hidden="true">
                          ·
                        </span>
                        {featuredPhoto.operator}
                      </p>
                      <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white text-balance leading-[1.06]">
                        {featuredPhoto.vehicleModel}
                        {featuredPhoto.fleetNumber && (
                          <span className="ml-2.5 font-mono text-xl sm:text-3xl font-medium text-amber-400 tabular-nums">
                            #{featuredPhoto.fleetNumber}
                          </span>
                        )}
                      </h1>
                      {featuredPhoto.description && (
                        <p className="hidden sm:block text-sm text-slate-200/90 max-w-[58ch] line-clamp-2">
                          {featuredPhoto.description}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => navigate('photo', featuredPhoto.id)}
                        className="group inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-semibold transition-all hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap"
                      >
                        Zobacz szczegóły
                        <ArrowRight
                          className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('upload')}
                        className="px-4 py-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white backdrop-blur-sm text-sm font-medium transition-colors whitespace-nowrap"
                      >
                        Dodaj screena
                      </button>
                    </div>
                  </div>
                </div>

                {/* Interactive thumbnail switcher strip with animated progress bar */}
                {spotlightPhotos.length > 1 && (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {spotlightPhotos.map((item, idx) => {
                      const active = idx === safeSpotlightIndex;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSpotlightIndex(idx)}
                          className={`group relative overflow-hidden rounded-xl border text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                            active
                              ? 'border-amber-500 bg-white dark:bg-[#161A22] shadow-sm'
                              : 'border-slate-200 dark:border-slate-800/80 bg-white/70 dark:bg-[#11141A] opacity-75 hover:opacity-100 hover:-translate-y-0.5'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 p-2">
                            <div className="w-14 shrink-0 overflow-hidden rounded-md">
                              <FastImage
                                src={item.thumbUrl || item.imageUrl}
                                alt={item.vehicleModel}
                                aspectClass="aspect-[16/10]"
                                fallbackTitle={item.vehicleBrand}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {item.vehicleBrand}
                                {item.fleetNumber ? ` #${item.fleetNumber}` : ''}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {item.mapName}
                              </p>
                            </div>
                          </div>
                          {active && !spotlightPaused && (
                            <span
                              key={`bar-${safeSpotlightIndex}`}
                              className="animate-progress-fill block h-[2px] w-full bg-amber-500"
                              aria-hidden="true"
                            />
                          )}
                          {active && spotlightPaused && (
                            <span
                              className="block h-[2px] w-full bg-amber-500/70"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Animated transit routes & maps ribbon */}
                <div
                  aria-label="Szybki przegląd map i marek"
                  className="marquee-wrapper overflow-hidden border-y border-slate-200 dark:border-slate-800/80 py-3"
                >
                  <div className="animate-marquee gap-8 pr-8 text-xs font-medium text-slate-500 dark:text-slate-400">
                    {[0, 1].map((dup) => (
                      <div key={dup} className="flex items-center gap-8 shrink-0">
                        {availableMaps.map((m) => (
                          <button
                            key={`${dup}-map-${m}`}
                            type="button"
                            onClick={() => setMapFilter(m)}
                            className="inline-flex items-center gap-2 hover:text-amber-600 dark:hover:text-amber-400 transition-colors whitespace-nowrap"
                          >
                            <span className="font-mono text-slate-300 dark:text-slate-700" aria-hidden="true">
                              /
                            </span>
                            <span>{m}</span>
                          </button>
                        ))}
                        {availableBrands.map((b) => (
                          <button
                            key={`${dup}-brand-${b}`}
                            type="button"
                            onClick={() => setBrandFilter(b)}
                            className="inline-flex items-center gap-2 hover:text-amber-600 dark:hover:text-amber-400 transition-colors whitespace-nowrap"
                          >
                            <span className="font-mono text-slate-300 dark:text-slate-700" aria-hidden="true">
                              ·
                            </span>
                            <span>{b}</span>
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Inline archive summary (clean unboxed numerals) */}
                <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                    <span>
                      <strong className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {allPhotos.length}
                      </strong>{' '}
                      zdjęć
                    </span>
                    <span>
                      <strong className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {availableBrands.length}
                      </strong>{' '}
                      marek pojazdów
                    </span>
                    <span>
                      <strong className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {availableMaps.length}
                      </strong>{' '}
                      map
                    </span>
                    <span>
                      <strong className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {totalCommentsCount}
                      </strong>{' '}
                      komentarzy
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('vehicles')}
                    className="font-medium text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap"
                  >
                    Zobacz katalog pojazdów
                  </button>
                </div>
              </section>
            )}

            {/* Category + Vehicle / Map Filter Bar */}
            <section aria-label="Filtrowanie i sortowanie" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0 -mx-1 px-1">
                  <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#13161C]">
                    <button
                      type="button"
                      onClick={() => setCategoryFilter('all')}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        categoryFilter === 'all'
                          ? 'bg-white dark:bg-[#1F2530] text-slate-900 dark:text-slate-100 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      Wszystkie
                    </button>
                    {(Object.entries(CATEGORY_LABELS) as [VehicleCategory, string][]).map(
                      ([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setCategoryFilter(key)}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                            categoryFilter === key
                              ? 'bg-white dark:bg-[#1F2530] text-slate-900 dark:text-slate-100 shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                          }`}
                        >
                          {label}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen((v) => !v)}
                  className="sm:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  Filtry
                </button>
              </div>

              <div
                className={`${
                  mobileFiltersOpen ? 'grid' : 'hidden sm:flex'
                } grid-cols-1 sm:flex-row flex-wrap items-center gap-2.5`}
              >
                <select
                  aria-label="Filtruj według marki pojazdu"
                  value={brandFilter}
                  onChange={(e) => setBrandFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="all">Pojazd: wszystkie marki</option>
                  {availableBrands.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filtruj według mapy"
                  value={mapFilter}
                  onChange={(e) => setMapFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="all">Mapa: wszystkie</option>
                  {availableMaps.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filtruj według symulatora"
                  value={simFilter}
                  onChange={(e) => setSimFilter(e.target.value as 'all' | 'OMSI 2' | 'OpenOMSI')}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="all">Symulator: oba</option>
                  <option value="OMSI 2">OMSI 2</option>
                  <option value="OpenOMSI">OpenOMSI</option>
                </select>

                <select
                  aria-label="Sortuj zdjęcia"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'newest' | 'rating' | 'comments')}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="newest">Sortuj: najnowsze</option>
                  <option value="rating">Sortuj: najwyżej oceniane</option>
                  <option value="comments">Sortuj: najczęściej komentowane</option>
                </select>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Wyczyść filtry
                  </button>
                )}

                <div className="sm:ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOnlyFavorites((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                      onlyFavorites
                        ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Bookmark
                      className={`h-3.5 w-3.5 ${onlyFavorites ? 'fill-current' : ''}`}
                      aria-hidden="true"
                    />
                    Zapisane ({favoriteIds.length})
                  </button>

                  <div className="inline-flex items-center p-0.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C]">
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      aria-label="Widok siatki"
                      className={`p-1.5 rounded-md transition-colors ${
                        viewMode === 'grid'
                          ? 'bg-slate-200 dark:bg-[#1F2530] text-slate-900 dark:text-slate-100'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      aria-label="Widok listy"
                      className={`p-1.5 rounded-md transition-colors ${
                        viewMode === 'list'
                          ? 'bg-slate-200 dark:bg-[#1F2530] text-slate-900 dark:text-slate-100'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <List className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    {filteredPhotos.length} wyników
                  </span>
                </div>
              </div>
            </section>

            {/* Gallery Grid */}
            {photosLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div
                    key={n}
                    className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C]"
                  >
                    <div className="aspect-[16/10] img-skeleton" />
                    <div className="p-4 space-y-2">
                      <div className="h-4 w-2/3 rounded img-skeleton" />
                      <div className="h-3 w-1/2 rounded img-skeleton" />
                    </div>
                  </div>
                ))}
              </div>
            ) : photosError && filteredPhotos.length === 0 ? (
              <div className="animate-fade-up rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/20 py-14 px-6 text-center space-y-4">
                <p className="font-display text-xl font-bold text-rose-900 dark:text-rose-200">
                  {photosError}
                </p>
                <p className="mx-auto max-w-md text-xs sm:text-sm text-rose-700 dark:text-rose-300/90">
                  Twoje zdjęcia nie zostały usunięte — przeglądarka nie mogła ich teraz pobrać. Spróbuj ponownie.
                </p>
                <button
                  type="button"
                  onClick={() => void loadPhotos()}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors"
                >
                  Odśwież galerię
                </button>
              </div>
            ) : filteredPhotos.length === 0 ? (
              <div className="animate-fade-up rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] py-20 px-6 text-center space-y-4">
                <p className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {allPhotos.length === 0
                    ? 'Galeria czeka na pierwszy screen'
                    : 'Brak zdjęć pasujących do filtrów'}
                </p>
                <p className="mx-auto max-w-md text-sm text-slate-500 dark:text-slate-400">
                  {allPhotos.length === 0
                    ? 'Zaloguj się i wrzuć swój pierwszy zrzut ekranu z OMSI 2 lub OpenOMSI.'
                    : 'Zmień kryteria wyszukiwania albo dodaj pierwszy screen z tego pojazdu lub mapy.'}
                </p>
                <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                  {allPhotos.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => navigate('upload')}
                      className="px-5 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold transition-colors"
                    >
                      Dodaj pierwszy screen
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-semibold"
                    >
                      Pokaż wszystkie zdjęcia
                    </button>
                  )}
                </div>
              </div>
            ) : viewMode === 'list' ? (
              <section
                aria-label="Lista zrzutów ekranu"
                className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] divide-y divide-slate-100 dark:divide-slate-800/80"
              >
                {filteredPhotos.map((photo, index) => {
                  const saved = favoriteSet.has(photo.id);
                  return (
                    <div
                      key={photo.id}
                      style={{ animationDelay: `${Math.min(index * 35, 300)}ms` }}
                      className="animate-fade-up flex flex-col sm:flex-row sm:items-center gap-4 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => navigate('photo', photo.id)}
                        className="w-full sm:w-32 shrink-0 overflow-hidden rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                      >
                        <FastImage
                          src={photo.thumbUrl || photo.imageUrl}
                          alt={photo.vehicleModel}
                          aspectClass="aspect-[16/10]"
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate('photo', photo.id)}
                        className="flex-1 min-w-0 text-left"
                      >
                        <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {photo.vehicleModel}
                          {photo.fleetNumber && (
                            <span className="ml-2 font-mono text-xs text-amber-700 dark:text-amber-400 tabular-nums">
                              #{photo.fleetNumber}
                            </span>
                          )}
                          {photo.featured && (
                            <span className="ml-2 inline-flex items-center gap-1 font-sans text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                              <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                              {photo.featuredLabel || 'Zdjęcie tygodnia'}
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                          {photo.registration ? `${photo.registration} · ` : ''}
                          {photo.mapName}
                          {photo.line ? ` · Linia ${photo.line}` : ''} · {photo.operator}
                        </p>
                      </button>

                      <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        <span className="font-sans">{photo.simulator}</span>
                        <span className="inline-flex items-center gap-1 text-slate-900 dark:text-slate-100">
                          <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" aria-hidden="true" />
                          {formatAverageRating(photo.ratingSum, photo.ratingCount)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                          {photo.commentsCount}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleFavorite(photo.id)}
                          aria-label={saved ? 'Usuń z zapisanych' : 'Zapisz w ulubionych'}
                          className={`p-1.5 rounded-md transition-colors ${
                            saved
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                          }`}
                        >
                          <Bookmark className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </section>
            ) : (
              <section
                aria-label="Galeria zrzutów ekranu"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 auto-rows-fr"
              >
                {filteredPhotos.map((photo, index) => {
                  const isBentoLead = !hasActiveFilters && index === 0 && filteredPhotos.length >= 3;
                  const saved = favoriteSet.has(photo.id);
                  return (
                    <article
                      key={photo.id}
                      style={{ animationDelay: `${Math.min(index * 60, 420)}ms` }}
                      className={`animate-fade-up relative group overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] hover:border-amber-500/70 dark:hover:border-amber-500/60 hover:-translate-y-1 hover:shadow-xl transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        isBentoLead ? 'sm:col-span-2 lg:col-span-2 lg:row-span-2' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleFavorite(photo.id)}
                        aria-label={saved ? 'Usuń z zapisanych' : 'Zapisz w ulubionych'}
                        className={`absolute top-3 right-3 z-10 p-2 rounded-lg backdrop-blur-sm transition-all ${
                          saved
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-black/45 text-white opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-black/70'
                        }`}
                      >
                        <Bookmark className={`h-3.5 w-3.5 ${saved ? 'fill-current' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate('photo', photo.id)}
                        className="flex h-full w-full flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-inset"
                      >
                        <div className={`overflow-hidden ${isBentoLead ? 'flex-1 min-h-[260px]' : ''}`}>
                          <div className="h-full w-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.05]">
                            <FastImage
                              src={isBentoLead ? photo.imageUrl : photo.thumbUrl || photo.imageUrl}
                              alt={`${photo.vehicleModel} #${photo.fleetNumber} — ${photo.mapName}`}
                              aspectClass={isBentoLead ? 'aspect-[16/10] lg:h-full lg:aspect-auto' : 'aspect-[16/10]'}
                              priority={index < 3}
                              fallbackTitle={photo.vehicleModel}
                            />
                          </div>
                        </div>
                        <div className={`space-y-1.5 ${isBentoLead ? 'p-5' : 'p-4'}`}>
                          <div className="flex items-baseline justify-between gap-2">
                            <h2
                              className={`font-display font-semibold text-slate-900 dark:text-slate-100 truncate transition-colors group-hover:text-amber-700 dark:group-hover:text-amber-400 ${
                                isBentoLead ? 'text-lg sm:text-xl' : 'text-[15px]'
                              }`}
                            >
                              {photo.vehicleModel}
                            </h2>
                            {photo.fleetNumber && (
                              <span className="font-mono text-xs font-medium text-amber-700 dark:text-amber-400 tabular-nums shrink-0">
                                #{photo.fleetNumber}
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {photo.mapName}
                            {photo.line ? ` · Linia ${photo.line}` : ''}
                            {` · ${photo.operator}`}
                          </p>

                          {photo.featured && (
                            <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                              <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                              {photo.featuredLabel || 'Zdjęcie tygodnia'}
                            </p>
                          )}

                          {isBentoLead && photo.description && (
                            <p className="pt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-2 max-w-[62ch]">
                              {photo.description}
                            </p>
                          )}

                          <div className="pt-2.5 mt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            <span>{photo.simulator}</span>
                            <div className="flex items-center gap-3 font-mono">
                              <span className="inline-flex items-center gap-1">
                                <Star
                                  className="h-3.5 w-3.5 fill-amber-500 text-amber-500 transition-transform group-hover:scale-110"
                                  aria-hidden="true"
                                />
                                {formatAverageRating(photo.ratingSum, photo.ratingCount)}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                                {photo.commentsCount}
                              </span>
                            </div>
                          </div>
                        </div>
                      </button>
                    </article>
                  );
                })}
              </section>
            )}
          </div>
        )}

        {route.view === 'vehicles' && (
          <CatalogView
            mode="vehicles"
            photos={allPhotos}
            onSelect={(brand) => {
              setBrandFilter(brand);
              navigate('gallery');
            }}
            onOpenVehicle={(key) => navigate('vehicle', key)}
          />
        )}

        {route.view === 'vehicle' && (
          <VehicleView
            vehicle={activeVehicle}
            onBack={() => navigate('vehicles')}
            onOpenPhoto={(id) => navigate('photo', id)}
            onFilterByMap={(mapName) => {
              setMapFilter(mapName);
              navigate('gallery');
            }}
            onAddPhotoForVehicle={(v) => {
              setUploadPrefill({
                vehicleBrand: v.brand,
                vehicleModel: v.model,
                category: v.category,
                fleetNumber: v.fleetNumber,
                registration: v.registration,
                operator: v.operator,
              });
              navigate('upload');
            }}
          />
        )}

        {route.view === 'maps' && (
          <CatalogView
            mode="maps"
            photos={allPhotos}
            onSelect={(mapName) => {
              setMapFilter(mapName);
              navigate('gallery');
            }}
          />
        )}

        {(route.view === 'collections' || route.view === 'collection') && (
          <CollectionsView
            collections={collections}
            photos={allPhotos}
            activeCollectionId={route.view === 'collection' ? route.param : null}
            onOpenCollection={(id) => navigate('collection', id)}
            onBackToList={() => navigate('collections')}
            onOpenPhoto={(id) => navigate('photo', id)}
          />
        )}

        {route.view === 'upload' && (
          <UploadView
            user={user}
            currentProfile={profile}
            displayName={profile?.displayName || user?.displayName || 'Kierowca OMSI'}
            existingPhotos={allPhotos}
            prefill={uploadPrefill}
            onPrefillConsumed={() => setUploadPrefill(null)}
            onSignIn={() => void handleSignIn()}
            onUploaded={(created) => {
              setCommunityPhotos((prev) => [created, ...prev]);
              if (profile) {
                const updated = { ...profile, photosCount: profile.photosCount + 1 };
                setProfile(updated);
                setUsersById((prev) => ({ ...prev, [updated.uid]: updated }));
              }
              navigate('photo', created.id);
            }}
            onNotify={notify}
          />
        )}

        {route.view === 'profile' && (
          <ProfileView
            viewedUid={route.param}
            currentUser={user}
            currentProfile={profile}
            isAdmin={isAdmin}
            photos={allPhotos}
            browserNotifEnabled={browserNotifEnabled}
            onToggleBrowserNotif={() => void handleToggleBrowserNotif()}
            onOpenPhoto={(id) => navigate('photo', id)}
            onOpenAdmin={() => navigate('admin')}
            onProfileUpdated={(updated) => {
              setProfile(updated);
              setUsersById((prev) => ({ ...prev, [updated.uid]: updated }));
            }}
            onSignIn={() => void handleSignIn()}
            onOpenRegister={() => navigate('register')}
            onSignOut={() => void handleSignOut()}
            onNotify={notify}
          />
        )}

        {route.view === 'register' && (
          <RegisterView
            isSignedIn={Boolean(user)}
            onOpenLogin={() => void handleSignIn()}
            onGoGallery={() => navigate('gallery')}
            onGoProfile={() => navigate('profile')}
            onRegistered={(msg) => notify(msg)}
            onNotify={notify}
          />
        )}

        {route.view === 'admin' && (
          <AdminView
            user={user}
            displayName={profile?.displayName || user?.displayName || 'Administrator'}
            isAdmin={isAdmin}
            photos={allPhotos}
            collections={collections}
            siteConfig={siteConfig}
            announcements={announcements}
            onSignIn={() => void handleSignIn()}
            onOpenPhoto={(id) => navigate('photo', id)}
            onOpenCollection={(id) => navigate('collection', id)}
            onPhotoUpdated={(updated) =>
              setCommunityPhotos((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
            }
            onPhotoDeleted={(id) => setCommunityPhotos((prev) => prev.filter((p) => p.id !== id))}
            onUserRankUpdated={(uid, customRank, rankColor) => {
              if (user && uid === user.uid) {
                setProfile((prev) => (prev ? { ...prev, customRank, rankColor } : prev));
              }
              setUsersById((prev) =>
                prev[uid] ? { ...prev, [uid]: { ...prev[uid], customRank, rankColor } } : prev
              );
            }}
            onUserBanUpdated={(uid, ban) => {
              if (user && uid === user.uid) {
                setProfile((prev) => (prev ? { ...prev, ...ban } : prev));
              }
              setUsersById((prev) =>
                prev[uid] ? { ...prev, [uid]: { ...prev[uid], ...ban } } : prev
              );
            }}
            onNotify={notify}
          />
        )}

        {route.view === 'ranking' && (
          <RankingView
            photos={allPhotos}
            usersById={usersById}
            onOpenPhoto={(id) => navigate('photo', id)}
            onFilterByBrand={(brand) => {
              setBrandFilter(brand);
              navigate('gallery');
            }}
            onFilterByMap={(mapName) => {
              setMapFilter(mapName);
              navigate('gallery');
            }}
            onOpenProfile={(uid) => navigate('profile', uid)}
          />
        )}

        {route.view === 'photo' && activePhoto && (
          <PhotoDetailView
            photo={activePhoto}
            allPhotos={allPhotos}
            collections={collections}
            usersById={usersById}
            currentProfile={profile}
            relatedPhotos={allPhotos.filter(
              (p) =>
                p.id !== activePhoto.id &&
                (p.mapName === activePhoto.mapName || p.vehicleBrand === activePhoto.vehicleBrand)
            )}
            isFavorite={favoriteSet.has(activePhoto.id)}
            user={user}
            isAdmin={isAdmin}
            displayName={profile?.displayName || user?.displayName || 'Kierowca OMSI'}
            hasPrev={activePhotoIndex > 0}
            hasNext={activePhotoIndex >= 0 && activePhotoIndex < allPhotos.length - 1}
            onBack={() => navigate('gallery')}
            onPrev={() => navigate('photo', allPhotos[activePhotoIndex - 1].id)}
            onNext={() => navigate('photo', allPhotos[activePhotoIndex + 1].id)}
            onOpenPhoto={(id) => navigate('photo', id)}
            onOpenCollection={(id) => navigate('collection', id)}
            onToggleFavorite={toggleFavorite}
            onSignIn={() => void handleSignIn()}
            onFilterByVehicle={(brand) => {
              setBrandFilter(brand);
              navigate('gallery');
            }}
            onFilterByMap={(mapName) => {
              setMapFilter(mapName);
              navigate('gallery');
            }}
            onOpenVehicle={(key) => navigate('vehicle', key)}
            onOpenProfile={(uid) => navigate('profile', uid)}
            onUseVehicleData={(prefill) => {
              setUploadPrefill(prefill);
              navigate('upload');
              notify('Dane pojazdu skopiowane do formularza dodawania.');
            }}
            onPhotoUpdated={(updated) => {
              setCommunityPhotos((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
            }}
            onPhotoDeleted={(id) => {
              setCommunityPhotos((prev) => prev.filter((p) => p.id !== id));
              navigate('gallery');
            }}
            onNotify={notify}
          />
        )}

        {route.view === 'photo' && !activePhoto && (photosLoading || directPhotoLoading) && (
          <div className="py-12 space-y-4">
            <div className="aspect-[16/9] max-h-[60vh] w-full rounded-xl img-skeleton" />
            <div className="h-6 w-1/3 rounded img-skeleton" />
            <div className="h-4 w-1/2 rounded img-skeleton" />
          </div>
        )}

        {route.view === 'photo' && !activePhoto && !photosLoading && !directPhotoLoading && (
          <div className="py-16 text-center space-y-3">
            <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              Nie znaleziono zdjęcia
            </h1>
            <button
              type="button"
              onClick={() => navigate('gallery')}
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-semibold"
            >
              Wróć do galerii
            </button>
          </div>
        )}
      </main>

      {/* Quiet minimal footer */}
      <footer className="mt-12 border-t border-slate-200 dark:border-slate-800/80">
        <div className="mx-auto flex flex-col sm:flex-row max-w-7xl items-center justify-between gap-3 px-4 py-6 sm:px-6 lg:px-8 text-xs text-slate-500 dark:text-slate-400">
          <p>© 2026 OMSItrans · Archiwum polskiej społeczności OMSI 2 i OpenOMSI</p>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => navigate('gallery')} className="hover:text-slate-900 dark:hover:text-slate-100">
              Galeria
            </button>
            <button type="button" onClick={() => navigate('vehicles')} className="hover:text-slate-900 dark:hover:text-slate-100">
              Pojazdy
            </button>
            <button type="button" onClick={() => navigate('maps')} className="hover:text-slate-900 dark:hover:text-slate-100">
              Mapy
            </button>
            <button type="button" onClick={() => navigate('collections')} className="hover:text-slate-900 dark:hover:text-slate-100">
              Kolekcje
            </button>
            <button type="button" onClick={() => navigate('ranking')} className="hover:text-slate-900 dark:hover:text-slate-100">
              Ranking
            </button>
            <button type="button" onClick={() => navigate('upload')} className="hover:text-slate-900 dark:hover:text-slate-100">
              Dodaj
            </button>
            {!user && (
              <button
                type="button"
                onClick={() => navigate('register')}
                className="hover:text-slate-900 dark:hover:text-slate-100"
              >
                Rejestracja
              </button>
            )}
          </div>
        </div>
      </footer>

      <NotificationsPanel
        open={notifOpen}
        notifications={notifications}
        browserNotifEnabled={browserNotifEnabled}
        browserNotifPermission={browserNotifPermission}
        onClose={() => setNotifOpen(false)}
        onToggleBrowserNotif={() => void handleToggleBrowserNotif()}
        onOpenPhoto={(photoId, item) => {
          setNotifOpen(false);
          if (user && !item.read) {
            void markNotificationRead(user.uid, item.id);
          }
          navigate('photo', photoId);
        }}
        onMarkAllRead={() => {
          if (!user) return;
          const ids = notifications.filter((n) => !n.read).map((n) => n.id);
          void markAllNotificationsRead(user.uid, ids);
        }}
        onDelete={(id) => {
          if (!user) return;
          void deleteNotification(user.uid, id);
        }}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onOpenRegister={() => navigate('register')}
        onSuccess={(msg) => notify(msg)}
      />

      {/* Non-intrusive inline toast */}
      {toast && (
        <div
          role="status"
          className={`animate-toast-in fixed bottom-20 md:bottom-6 right-4 z-50 max-w-sm rounded-xl border px-4 py-3 text-xs font-medium shadow-lg ${
            toast.tone === 'error'
              ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950 text-rose-900 dark:text-rose-100'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1C212B] text-slate-900 dark:text-slate-100'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
