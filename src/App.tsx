import { onAuthStateChanged, sendEmailVerification, signOut, User } from 'firebase/auth';
import {
  ArrowRight,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  FolderHeart,
  LayoutGrid,
  List,
  Megaphone,
  MessageSquare,
  Pin,
  PlusSquare,
  Search,
  Shuffle,
  SlidersHorizontal,
  Star,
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
      <div className="min-h-screen bg-[#F1F5F9] dark:bg-[#070D17]" aria-busy="true" />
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
            className={`animate-toast-in fixed bottom-6 right-4 z-50 max-w-sm rounded-2xl border px-4 py-3 text-xs font-medium shadow-lg ${
              toast.tone === 'error'
                ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950 text-rose-900 dark:text-rose-100'
                : 'border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] text-[#0F172A] dark:text-[#E8EEF5]'
            }`}
          >
            {toast.msg}
          </div>
        )}
      </>
    );
  }

  const secondarySpotlight = spotlightPhotos
    .filter((_, idx) => idx !== safeSpotlightIndex)
    .slice(0, 2);

  return (
    <div className="min-h-screen flex flex-col bg-[#F1F5F9] text-[#0F172A] dark:bg-[#070D17] dark:text-[#E8EEF5] pb-16 lg:pb-0 lg:pl-[252px]">
      <Header
        activeView={route.view}
        isSignedIn={Boolean(user)}
        isAdmin={isAdmin}
        darkMode={darkMode}
        unreadCount={unreadCount}
        stats={{
          photos: allPhotos.length,
          brands: availableBrands.length,
          maps: availableMaps.length,
          comments: totalCommentsCount,
        }}
        onNavigate={(view) => navigate(view)}
        onSignIn={() => void handleSignIn()}
        onToggleTheme={toggleTheme}
        onOpenNotifications={() => {
          if (!user) {
            void handleSignIn();
          } else {
            setNotifOpen(true);
          }
        }}
      />

      {/* Sticky command search strip */}
      <div className="sticky top-14 lg:top-0 z-30 border-b border-[#DCE3EC] dark:border-[#1E2B3D] bg-[#F1F5F9]/90 dark:bg-[#070D17]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="relative flex-1 max-w-xl">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (route.view !== 'gallery') navigate('gallery');
              }}
              placeholder="Szukaj modelu, linii, #taboru, operatora lub mapy…"
              aria-label="Szukaj w galerii"
              className="w-full rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] pl-10 pr-4 py-2 text-sm text-[#0F172A] dark:text-[#E8EEF5] placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0B5FFF] transition-shadow"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openRandomPhoto}
              disabled={allPhotos.length === 0}
              title="Losowe zdjęcie"
              aria-label="Otwórz losowe zdjęcie"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0B5FFF] hover:text-[#0B5FFF] dark:hover:text-[#60A5FA] disabled:opacity-40 transition-colors min-h-[38px]"
            >
              <Shuffle className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Losuj kadr</span>
            </button>
          </div>
        </div>
      </div>

      {/* Email verification / Maintenance admin banners */}
      {user && !emailVerified && (
        <div className="border-b border-[#BFDBFE] dark:border-[#1E3A8A] bg-[#EFF6FF] dark:bg-[#0B1D3A]">
          <div className="mx-auto max-w-[1380px] px-4 py-2.5 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-2 text-xs text-[#0F172A] dark:text-blue-100">
            <span>
              Potwierdź swój adres e-mail ({user.email}), aby dodawać zdjęcia, oceny i komentarze.
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => void handleResendVerification()}
                className="font-semibold underline hover:text-[#0B5FFF] dark:hover:text-[#60A5FA]"
              >
                Wyślij link ponownie
              </button>
              <button
                type="button"
                onClick={() => void handleRefreshVerification()}
                className="px-3 py-1 rounded-xl bg-[#0B5FFF] text-white font-semibold hover:bg-[#094AD0]"
              >
                Sprawdź ponownie
              </button>
            </div>
          </div>
        </div>
      )}

      {siteConfig.maintenanceEnabled && isAdmin && (
        <div className="border-b border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40">
          <div className="mx-auto max-w-[1380px] px-4 py-2 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900 dark:text-rose-200">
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
        className="animate-view-enter mx-auto w-full max-w-[1380px] flex-1 px-4 pt-6 sm:px-6 lg:px-8"
      >
        {route.view === 'gallery' && (
          <div className="space-y-8 pb-12">
            {/* Clean Bento Announcements */}
            {visibleAnnouncements.length > 0 && (
              <section aria-label="Ogłoszenia administracji" className="space-y-2.5">
                {visibleAnnouncements.map((ann) => {
                  const toneLabel =
                    ann.tone === 'warning'
                      ? 'Ważne'
                      : ann.tone === 'success'
                      ? 'Nowość'
                      : 'Informacja';
                  const toneClasses =
                    ann.tone === 'warning'
                      ? 'border-rose-200 dark:border-rose-900/70 bg-rose-50/90 dark:bg-rose-950/30'
                      : ann.tone === 'success'
                      ? 'border-teal-200 dark:border-teal-900/70 bg-teal-50/90 dark:bg-teal-950/30'
                      : 'border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522]';
                  const badgeClasses =
                    ann.tone === 'warning'
                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300'
                      : ann.tone === 'success'
                      ? 'bg-teal-100 text-teal-700 dark:bg-teal-900/50 dark:text-teal-300'
                      : 'bg-[#EBF2FF] text-[#0B5FFF] dark:bg-[#0B5FFF]/20 dark:text-[#60A5FA]';
                  return (
                    <div
                      key={ann.id}
                      className={`rounded-2xl border px-4 py-3.5 flex items-start gap-3 ${toneClasses}`}
                    >
                      <span
                        className={`mt-0.5 flex h-7 w-7 items-center justify-center rounded-lg shrink-0 ${badgeClasses}`}
                      >
                        <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${badgeClasses}`}>
                            {toneLabel}
                          </span>
                          <h2 className="font-semibold text-[#0F172A] dark:text-[#E8EEF5]">
                            {ann.title}
                          </h2>
                          {ann.pinned && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0B5FFF] dark:text-[#60A5FA]">
                              <Pin className="h-3 w-3" aria-hidden="true" />
                              Przypięte
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {formatRelativeTime(ann.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs sm:text-[13px] leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                          {ann.body}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => dismissAnnouncement(ann.id)}
                        aria-label={`Zamknij ogłoszenie ${ann.title}`}
                        className="p-1 rounded-lg text-slate-400 hover:text-[#0F172A] dark:hover:text-white transition-colors shrink-0"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </section>
            )}

            {/* Asymmetric Bento Showcase Hero */}
            {!hasActiveFilters && featuredPhoto && (
              <section
                aria-label="Wyróżnione kadry"
                className="space-y-4"
                onMouseEnter={() => setSpotlightPaused(true)}
                onMouseLeave={() => setSpotlightPaused(false)}
              >
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
                  {/* Main 8-col Featured Photo Stage */}
                  <div className="xl:col-span-8 relative overflow-hidden rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-slate-900 min-h-[300px] sm:min-h-[380px] group">
                    <button
                      type="button"
                      onClick={() => navigate('photo', featuredPhoto.id)}
                      aria-label={`Otwórz zdjęcie ${featuredPhoto.vehicleModel}`}
                      className="block h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0B5FFF]"
                    >
                      <div key={featuredPhoto.id} className="animate-stage-in h-full w-full">
                        <div className="h-full w-full transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]">
                          <FastImage
                            src={featuredFullUrl || featuredPhoto.imageUrl}
                            alt={`${featuredPhoto.vehicleModel} na mapie ${featuredPhoto.mapName}`}
                            aspectClass="aspect-[16/10] sm:aspect-[16/9] xl:aspect-auto xl:h-[400px]"
                            priority
                            fallbackTitle={featuredPhoto.vehicleModel}
                          />
                        </div>
                      </div>
                      <div
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-[#070D17]/90 via-[#070D17]/40 to-transparent"
                        aria-hidden="true"
                      />
                    </button>

                    {/* Top-left featured badge */}
                    <div className="pointer-events-none absolute top-4 left-4 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B5FFF] px-2.5 py-1 text-xs font-semibold text-white shadow-sm">
                        <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        {featuredPhoto.featured
                          ? featuredPhoto.featuredLabel || 'Zdjęcie tygodnia'
                          : 'Wyróżniony kadr'}
                      </span>
                      <span className="inline-flex items-center rounded-lg bg-[#070D17]/70 backdrop-blur-md px-2.5 py-1 font-mono text-[11px] font-semibold text-white">
                        {featuredPhoto.simulator}
                      </span>
                    </div>

                    {/* Top-right slide controls */}
                    {spotlightPhotos.length > 1 && (
                      <div className="absolute top-4 right-4 flex items-center gap-1.5">
                        <span className="rounded-lg bg-[#070D17]/65 backdrop-blur-md px-2.5 py-1.5 font-mono text-[11px] font-semibold text-white tabular-nums">
                          {String(safeSpotlightIndex + 1).padStart(2, '0')}/{String(spotlightPhotos.length).padStart(2, '0')}
                        </span>
                        <button
                          type="button"
                          aria-label="Poprzedni slajd"
                          onClick={() =>
                            setSpotlightIndex(
                              (prev) =>
                                (prev - 1 + spotlightPhotos.length) % spotlightPhotos.length
                            )
                          }
                          className="p-1.5 rounded-lg bg-[#070D17]/65 hover:bg-[#0B5FFF] backdrop-blur-md text-white transition-colors"
                        >
                          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label="Następny slajd"
                          onClick={() =>
                            setSpotlightIndex((prev) => (prev + 1) % spotlightPhotos.length)
                          }
                          className="p-1.5 rounded-lg bg-[#070D17]/65 hover:bg-[#0B5FFF] backdrop-blur-md text-white transition-colors"
                        >
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    )}

                    {/* Bottom overlay caption plate */}
                    <div
                      key={`meta-${featuredPhoto.id}`}
                      className="animate-fade-up pointer-events-none absolute inset-x-0 bottom-0 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white leading-tight truncate">
                            {featuredPhoto.vehicleModel}
                          </h1>
                          {featuredPhoto.fleetNumber && (
                            <span className="inline-flex items-center rounded-lg bg-white/15 backdrop-blur-md border border-white/20 px-2 py-0.5 font-mono text-sm font-bold text-white tabular-nums">
                              #{featuredPhoto.fleetNumber}
                            </span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-200 truncate">
                          {featuredPhoto.mapName}
                          {featuredPhoto.line ? ` · Linia ${featuredPhoto.line}` : ''}
                          {` · ${featuredPhoto.operator}`}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate('photo', featuredPhoto.id)}
                        className="pointer-events-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-white text-[#0F172A] hover:bg-[#0B5FFF] hover:text-white px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 shadow-sm"
                      >
                        Zobacz kadr
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    {/* Slide progress bar along bottom edge */}
                    {spotlightPhotos.length > 1 && (
                      <div className="absolute inset-x-0 bottom-0 h-1 bg-white/15">
                        {!spotlightPaused && (
                          <span
                            key={`bar-${safeSpotlightIndex}`}
                            className="animate-progress-fill block h-full w-full bg-[#3B82F6]"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    )}
                  </div>

                  {/* Right 4-col Stacked Quick-Jump Bento Cards */}
                  <div className="xl:col-span-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-5">
                    {secondarySpotlight.length > 0 ? (
                      secondarySpotlight.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigate('photo', item.id)}
                          className="group relative overflow-hidden rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] flex flex-col justify-between text-left hover:border-[#0B5FFF]/50 dark:hover:border-[#3B82F6]/60 hover:shadow-md transition-all min-h-[180px]"
                        >
                          <div className="relative h-full w-full flex-1 overflow-hidden bg-slate-200 dark:bg-slate-900">
                            <div className="h-full w-full transition-transform duration-500 group-hover:scale-[1.05]">
                              <FastImage
                                src={item.thumbUrl || item.imageUrl}
                                alt={item.vehicleModel}
                                aspectClass="h-full w-full"
                                fallbackTitle={item.vehicleModel}
                              />
                            </div>
                            <div
                              className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-[#070D17]/85 via-[#070D17]/30 to-transparent"
                              aria-hidden="true"
                            />
                            <div className="absolute inset-x-0 bottom-0 p-3.5 flex items-end justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-display text-base font-bold text-white truncate leading-tight">
                                  {item.vehicleModel}
                                </p>
                                <p className="text-[11px] text-slate-200 truncate">
                                  {item.mapName}
                                  {item.fleetNumber ? ` · #${item.fleetNumber}` : ''}
                                </p>
                              </div>
                              <span className="inline-flex items-center gap-1 rounded-lg bg-[#070D17]/70 backdrop-blur-sm px-2 py-1 font-mono text-[11px] font-bold text-white tabular-nums shrink-0">
                                <Star className="h-3 w-3 fill-[#3B82F6] text-[#3B82F6]" aria-hidden="true" />
                                {formatAverageRating(item.ratingSum, item.ratingCount)}
                              </span>
                            </div>
                          </div>
                        </button>
                      ))
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => navigate('upload')}
                          className="rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] p-5 text-left flex flex-col justify-between hover:border-[#0B5FFF] transition-colors"
                        >
                          <PlusSquare className="h-6 w-6 text-[#0B5FFF]" aria-hidden="true" />
                          <div className="mt-6">
                            <p className="font-display text-lg font-bold text-[#0F172A] dark:text-[#E8EEF5]">
                              Dodaj swój kadr
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Podziel się screenem z OMSI 2 lub OpenOMSI.
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('collections')}
                          className="rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] p-5 text-left flex flex-col justify-between hover:border-[#0B5FFF] transition-colors"
                        >
                          <FolderHeart className="h-6 w-6 text-[#0D9488]" aria-hidden="true" />
                          <div className="mt-6">
                            <p className="font-display text-lg font-bold text-[#0F172A] dark:text-[#E8EEF5]">
                              Kolekcje tematyczne
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Przeglądaj wybrane serie zdjęć z archiwum.
                            </p>
                          </div>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Compact Maps & Brands Route Ribbon */}
                {(availableMaps.length > 0 || availableBrands.length > 0) && (
                  <div
                    aria-label="Szybki przegląd map i marek"
                    className="marquee-wrapper overflow-hidden rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] py-2.5"
                  >
                    <div className="animate-marquee gap-4 pr-4 text-xs font-medium">
                      {[0, 1].map((dup) => (
                        <div key={dup} className="flex items-center gap-2.5 shrink-0">
                          {availableMaps.map((m) => (
                            <button
                              key={`${dup}-map-${m}`}
                              type="button"
                              onClick={() => setMapFilter(m)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F1F5F9] dark:bg-[#142033] px-2.5 py-1 text-slate-700 dark:text-slate-300 hover:bg-[#0B5FFF] hover:text-white transition-colors whitespace-nowrap"
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-[#0B5FFF] dark:bg-[#3B82F6]" aria-hidden="true" />
                              <span>{m}</span>
                            </button>
                          ))}
                          {availableBrands.map((b) => (
                            <button
                              key={`${dup}-brand-${b}`}
                              type="button"
                              onClick={() => setBrandFilter(b)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F1F5F9] dark:bg-[#142033] px-2.5 py-1 text-slate-700 dark:text-slate-300 hover:bg-[#0D9488] hover:text-white transition-colors whitespace-nowrap"
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-[#0D9488]" aria-hidden="true" />
                              <span>{b}</span>
                            </button>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Route-Tag Filter Bar + Compact Blueprint Dropdowns */}
            <section
              aria-label="Filtrowanie i sortowanie"
              className="rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] p-4 space-y-3.5"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('all')}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      categoryFilter === 'all'
                        ? 'bg-[#0B5FFF] text-white'
                        : 'bg-[#F1F5F9] dark:bg-[#142033] text-slate-600 dark:text-slate-300 hover:text-[#0B5FFF] dark:hover:text-[#60A5FA]'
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
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                          categoryFilter === key
                            ? 'bg-[#0B5FFF] text-white'
                            : 'bg-[#F1F5F9] dark:bg-[#142033] text-slate-600 dark:text-slate-300 hover:text-[#0B5FFF] dark:hover:text-[#60A5FA]'
                        }`}
                      >
                        {label}
                      </button>
                    )
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen((v) => !v)}
                  className="sm:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#DCE3EC] dark:border-[#1E2B3D] text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  Filtry
                </button>
              </div>

              <div
                className={`${
                  mobileFiltersOpen ? 'grid' : 'hidden sm:flex'
                } grid-cols-1 sm:flex-row flex-wrap items-center gap-2 pt-3 border-t border-[#EDF2F7] dark:border-[#162235]`}
              >
                <select
                  aria-label="Filtruj według marki pojazdu"
                  value={brandFilter}
                  onChange={(e) => setBrandFilter(e.target.value)}
                  className="rounded-xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-[#F8FAFC] dark:bg-[#121D2E] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0B5FFF]"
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
                  className="rounded-xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-[#F8FAFC] dark:bg-[#121D2E] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0B5FFF]"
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
                  className="rounded-xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-[#F8FAFC] dark:bg-[#121D2E] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0B5FFF]"
                >
                  <option value="all">Symulator: oba</option>
                  <option value="OMSI 2">OMSI 2</option>
                  <option value="OpenOMSI">OpenOMSI</option>
                </select>

                <select
                  aria-label="Sortuj zdjęcia"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'newest' | 'rating' | 'comments')}
                  className="rounded-xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-[#F8FAFC] dark:bg-[#121D2E] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0B5FFF]"
                >
                  <option value="newest">Sortuj: najnowsze</option>
                  <option value="rating">Sortuj: najwyżej oceniane</option>
                  <option value="comments">Sortuj: najczęściej komentowane</option>
                </select>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0B5FFF] dark:text-[#60A5FA] hover:underline whitespace-nowrap"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Wyczyść filtry
                  </button>
                )}

                <div className="sm:ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOnlyFavorites((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                      onlyFavorites
                        ? 'border-[#0B5FFF] bg-[#0B5FFF] text-white'
                        : 'border-[#DCE3EC] dark:border-[#1E2B3D] bg-[#F8FAFC] dark:bg-[#121D2E] text-slate-700 dark:text-slate-200 hover:border-[#0B5FFF]'
                    }`}
                  >
                    <Bookmark
                      className={`h-3.5 w-3.5 ${onlyFavorites ? 'fill-current' : ''}`}
                      aria-hidden="true"
                    />
                    Zapisane ({favoriteIds.length})
                  </button>

                  <div className="inline-flex items-center overflow-hidden border border-[#DCE3EC] dark:border-[#1E2B3D] rounded-xl bg-[#F8FAFC] dark:bg-[#121D2E]">
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      aria-label="Widok siatki"
                      className={`p-1.5 transition-colors ${
                        viewMode === 'grid'
                          ? 'bg-[#0B5FFF] text-white'
                          : 'text-slate-500 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                      }`}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      aria-label="Widok listy"
                      className={`p-1.5 transition-colors ${
                        viewMode === 'list'
                          ? 'bg-[#0B5FFF] text-white'
                          : 'text-slate-500 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                      }`}
                    >
                      <List className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <span className="font-mono text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap pl-1">
                    {filteredPhotos.length}
                  </span>
                </div>
              </div>
            </section>

            {/* Gallery Grid / List */}
            {photosLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div
                    key={n}
                    className="overflow-hidden rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522]"
                  >
                    <div className="aspect-[16/10] img-skeleton" />
                    <div className="p-4 space-y-2.5">
                      <div className="h-4 w-2/3 rounded img-skeleton" />
                      <div className="h-3 w-1/2 rounded img-skeleton" />
                    </div>
                  </div>
                ))}
              </div>
            ) : photosError && filteredPhotos.length === 0 ? (
              <div className="animate-fade-up rounded-2xl border border-rose-300 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/20 py-14 px-6 text-center space-y-4">
                <p className="font-display text-2xl font-bold text-rose-900 dark:text-rose-200">
                  {photosError}
                </p>
                <p className="mx-auto max-w-md text-xs sm:text-sm text-rose-700 dark:text-rose-300/90">
                  Twoje zdjęcia nie zostały usunięte — przeglądarka nie mogła ich teraz pobrać. Spróbuj ponownie.
                </p>
                <button
                  type="button"
                  onClick={() => void loadPhotos()}
                  className="px-4 py-2 rounded-xl bg-[#0B5FFF] hover:bg-[#094AD0] text-white text-xs font-semibold transition-colors"
                >
                  Odśwież galerię
                </button>
              </div>
            ) : filteredPhotos.length === 0 ? (
              <div className="animate-fade-up rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] py-20 px-6 text-center space-y-4">
                <p className="font-display text-2xl font-bold text-[#0F172A] dark:text-[#E8EEF5]">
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
                      className="px-5 py-2.5 rounded-xl bg-[#0B5FFF] hover:bg-[#094AD0] text-white text-sm font-semibold transition-colors"
                    >
                      Dodaj pierwszy screen
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="px-4 py-2 rounded-xl bg-[#0B5FFF] hover:bg-[#094AD0] text-white text-xs font-semibold"
                    >
                      Pokaż wszystkie zdjęcia
                    </button>
                  )}
                </div>
              </div>
            ) : viewMode === 'list' ? (
              <section aria-label="Lista zrzutów ekranu" className="space-y-2.5">
                {filteredPhotos.map((photo, index) => {
                  const saved = favoriteSet.has(photo.id);
                  return (
                    <div
                      key={photo.id}
                      style={{ animationDelay: `${Math.min(index * 25, 220)}ms` }}
                      className="animate-fade-up flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] p-3 hover:border-[#0B5FFF]/50 dark:hover:border-[#3B82F6]/60 hover:shadow-sm transition-all"
                    >
                      <button
                        type="button"
                        onClick={() => navigate('photo', photo.id)}
                        className="w-full sm:w-32 shrink-0 overflow-hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5FFF]"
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
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-display text-base font-bold text-[#0F172A] dark:text-[#E8EEF5] truncate leading-tight">
                            {photo.vehicleModel}
                          </p>
                          {photo.fleetNumber && (
                            <span className="inline-flex items-center rounded-md bg-[#EBF2FF] dark:bg-[#0B5FFF]/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0B5FFF] dark:text-[#60A5FA] tabular-nums">
                              #{photo.fleetNumber}
                            </span>
                          )}
                          {photo.featured && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 dark:bg-teal-950/60 px-1.5 py-0.5 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                              <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                              {photo.featuredLabel || 'Zdjęcie tygodnia'}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                          {photo.registration ? `${photo.registration} · ` : ''}
                          {photo.mapName}
                          {photo.line ? ` · Linia ${photo.line}` : ''} · {photo.operator}
                        </p>
                      </button>

                      <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        <span className="font-sans rounded-lg bg-[#F1F5F9] dark:bg-[#142033] px-2 py-1 text-[11px] font-medium">
                          {photo.simulator}
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A] dark:text-[#E8EEF5]">
                          <Star className="h-3.5 w-3.5 fill-[#0B5FFF] text-[#0B5FFF] dark:fill-[#60A5FA] dark:text-[#60A5FA]" aria-hidden="true" />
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
                          className={`p-1.5 rounded-lg transition-colors ${
                            saved
                              ? 'text-[#0B5FFF] dark:text-[#60A5FA]'
                              : 'text-slate-400 hover:text-[#0B5FFF] dark:hover:text-[#60A5FA]'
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
                className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5"
              >
                {filteredPhotos.map((photo, index) => {
                  const saved = favoriteSet.has(photo.id);
                  return (
                    <article
                      key={photo.id}
                      style={{ animationDelay: `${Math.min(index * 40, 300)}ms` }}
                      className="animate-fade-up relative group flex flex-col overflow-hidden rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] hover:border-[#0B5FFF]/50 dark:hover:border-[#3B82F6]/60 hover:shadow-md transition-all"
                    >
                      <button
                        type="button"
                        onClick={() => toggleFavorite(photo.id)}
                        aria-label={saved ? 'Usuń z zapisanych' : 'Zapisz w ulubionych'}
                        className={`absolute top-3 right-3 z-10 p-2 rounded-xl backdrop-blur-md transition-all ${
                          saved
                            ? 'bg-[#0B5FFF] text-white'
                            : 'bg-[#070D17]/55 text-white opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-[#0B5FFF]'
                        }`}
                      >
                        <Bookmark className={`h-3.5 w-3.5 ${saved ? 'fill-current' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate('photo', photo.id)}
                        className="flex h-full w-full flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0B5FFF]"
                      >
                        <div className="overflow-hidden bg-slate-200 dark:bg-slate-900">
                          <div className="h-full w-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]">
                            <FastImage
                              src={photo.thumbUrl || photo.imageUrl}
                              alt={`${photo.vehicleModel} #${photo.fleetNumber} — ${photo.mapName}`}
                              aspectClass="aspect-[16/10]"
                              priority={index < 3}
                              fallbackTitle={photo.vehicleModel}
                            />
                          </div>
                        </div>

                        <div className="p-4 flex-1 flex flex-col gap-2">
                          {photo.featured && (
                            <p className="inline-flex items-center gap-1 self-start rounded-md bg-teal-50 dark:bg-teal-950/60 px-2 py-0.5 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                              <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                              {photo.featuredLabel || 'Zdjęcie tygodnia'}
                            </p>
                          )}

                          <div className="flex items-start justify-between gap-2">
                            <h2 className="font-display text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#E8EEF5] truncate transition-colors group-hover:text-[#0B5FFF] dark:group-hover:text-[#60A5FA] leading-snug">
                              {photo.vehicleModel}
                            </h2>
                            {photo.fleetNumber && (
                              <span className="inline-flex items-center rounded-md bg-[#EBF2FF] dark:bg-[#0B5FFF]/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0B5FFF] dark:text-[#60A5FA] tabular-nums shrink-0 mt-0.5">
                                #{photo.fleetNumber}
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {photo.mapName}
                            {photo.line ? ` · Linia ${photo.line}` : ''}
                            {` · ${photo.operator}`}
                          </p>

                          <div className="mt-auto pt-3 border-t border-[#EDF2F7] dark:border-[#162235] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            <span className="truncate font-medium text-slate-600 dark:text-slate-300">
                              {photo.authorName}
                            </span>
                            <div className="flex items-center gap-3 font-mono shrink-0">
                              <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A] dark:text-[#E8EEF5]">
                                <Star
                                  className="h-3.5 w-3.5 fill-[#0B5FFF] text-[#0B5FFF] dark:fill-[#60A5FA] dark:text-[#60A5FA]"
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
          <div className="rounded-2xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] py-16 text-center space-y-3">
            <h1 className="font-display text-xl font-bold text-[#0F172A] dark:text-[#E8EEF5]">
              Nie znaleziono zdjęcia
            </h1>
            <button
              type="button"
              onClick={() => navigate('gallery')}
              className="px-4 py-2 rounded-xl bg-[#0B5FFF] text-white text-xs font-semibold hover:bg-[#094AD0] transition-colors"
            >
              Wróć do galerii
            </button>
          </div>
        )}
      </main>

      {/* Clean blueprint footer */}
      <footer className="mt-12 border-t border-[#DCE3EC] dark:border-[#1E2B3D] bg-white/60 dark:bg-[#0D1522]/60">
        <div className="mx-auto flex flex-col sm:flex-row max-w-[1380px] items-center justify-between gap-4 px-4 py-6 sm:px-6 lg:px-8 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="font-display text-base font-bold tracking-tight text-[#0F172A] dark:text-[#E8EEF5]">
              OMSItrans
            </span>
            <span aria-hidden="true">·</span>
            <p>© 2026 Archiwum polskiej społeczności OMSI 2 i OpenOMSI</p>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-medium">
            <button type="button" onClick={() => navigate('gallery')} className="hover:text-[#0B5FFF] dark:hover:text-[#60A5FA] transition-colors">
              Galeria
            </button>
            <button type="button" onClick={() => navigate('vehicles')} className="hover:text-[#0B5FFF] dark:hover:text-[#60A5FA] transition-colors">
              Pojazdy
            </button>
            <button type="button" onClick={() => navigate('maps')} className="hover:text-[#0B5FFF] dark:hover:text-[#60A5FA] transition-colors">
              Mapy
            </button>
            <button type="button" onClick={() => navigate('collections')} className="hover:text-[#0B5FFF] dark:hover:text-[#60A5FA] transition-colors">
              Kolekcje
            </button>
            <button type="button" onClick={() => navigate('ranking')} className="hover:text-[#0B5FFF] dark:hover:text-[#60A5FA] transition-colors">
              Ranking
            </button>
            <button type="button" onClick={() => navigate('upload')} className="hover:text-[#0B5FFF] dark:hover:text-[#60A5FA] transition-colors">
              Dodaj
            </button>
            {!user && (
              <button
                type="button"
                onClick={() => navigate('register')}
                className="hover:text-[#0B5FFF] dark:hover:text-[#60A5FA] transition-colors"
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
          className={`animate-toast-in fixed bottom-20 lg:bottom-6 right-4 z-50 max-w-sm rounded-2xl border px-4 py-3 text-xs font-medium shadow-lg ${
            toast.tone === 'error'
              ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950 text-rose-900 dark:text-rose-100'
              : 'border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] text-[#0F172A] dark:text-[#E8EEF5]'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
