import {
  Bell,
  BusFront,
  FolderHeart,
  Images,
  Map as MapIcon,
  Moon,
  PlusSquare,
  Shield,
  Sun,
  Trophy,
  User,
} from 'lucide-react';
import { AppView } from '../types';

interface HeaderProps {
  activeView: AppView;
  isSignedIn: boolean;
  isAdmin?: boolean;
  darkMode?: boolean;
  unreadCount?: number;
  stats?: {
    photos: number;
    brands: number;
    maps: number;
    comments: number;
  };
  onNavigate: (view: AppView) => void;
  onSignIn: () => void;
  onToggleTheme?: () => void;
  onOpenNotifications?: () => void;
}

const NAV_ITEMS: { id: AppView; label: string; Icon: typeof Images }[] = [
  { id: 'gallery', label: 'Galeria', Icon: Images },
  { id: 'vehicles', label: 'Pojazdy', Icon: BusFront },
  { id: 'maps', label: 'Mapy', Icon: MapIcon },
  { id: 'collections', label: 'Kolekcje', Icon: FolderHeart },
  { id: 'ranking', label: 'Ranking', Icon: Trophy },
];

export function Header({
  activeView,
  isSignedIn,
  isAdmin = false,
  darkMode = false,
  unreadCount = 0,
  stats,
  onNavigate,
  onSignIn,
  onToggleTheme,
  onOpenNotifications,
}: HeaderProps) {
  const isNavActive = (id: AppView) =>
    activeView === id ||
    (id === 'gallery' && activeView === 'photo') ||
    (id === 'vehicles' && activeView === 'vehicle') ||
    (id === 'collections' && activeView === 'collection');

  return (
    <>
      {/* Desktop persistent left transit rail */}
      <aside
        aria-label="Nawigacja boczna"
        className="hidden lg:flex fixed inset-y-0 left-0 z-40 w-[252px] flex-col justify-between border-r border-[#DCE3EC] dark:border-[#1E2B3D] bg-white dark:bg-[#0D1522] px-4 py-5"
      >
        <div className="space-y-6">
          {/* Brand block */}
          <button
            type="button"
            onClick={() => onNavigate('gallery')}
            className="w-full flex items-center gap-3 px-2 py-1 text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5FFF]"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B5FFF] text-white shadow-sm shrink-0">
              <BusFront className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block font-display text-xl font-bold tracking-tight text-[#0F172A] dark:text-[#E8EEF5] leading-none">
                OMSItrans
              </span>
              <span className="mt-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-none">
                Archiwum OMSI 2
              </span>
            </span>
          </button>

          {/* Primary upload CTA */}
          <button
            type="button"
            onClick={() => onNavigate('upload')}
            className={`w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5FFF] ${
              activeView === 'upload'
                ? 'bg-[#094AD0] text-white shadow-sm'
                : 'bg-[#0B5FFF] text-white hover:bg-[#094AD0] shadow-sm'
            }`}
          >
            <PlusSquare className="h-4 w-4" aria-hidden="true" />
            Dodaj screena
          </button>

          {/* Vertical transit-route navigation */}
          <nav aria-label="Nawigacja główna" className="space-y-1">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const active = isNavActive(id);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onNavigate(id)}
                  className={`group relative w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5FFF] ${
                    active
                      ? 'bg-[#EBF2FF] text-[#0B5FFF] dark:bg-[#0B5FFF]/15 dark:text-[#60A5FA] font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#142033] hover:text-[#0F172A] dark:hover:text-[#E8EEF5]'
                  }`}
                >
                  {active && (
                    <span
                      className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#0B5FFF] dark:bg-[#3B82F6]"
                      aria-hidden="true"
                    />
                  )}
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}

            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className={`group relative w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5FFF] ${
                  activeView === 'admin'
                    ? 'bg-[#EBF2FF] text-[#0B5FFF] dark:bg-[#0B5FFF]/15 dark:text-[#60A5FA] font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#142033] hover:text-[#0F172A] dark:hover:text-[#E8EEF5]'
                }`}
              >
                {activeView === 'admin' && (
                  <span
                    className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#0B5FFF] dark:bg-[#3B82F6]"
                    aria-hidden="true"
                  />
                )}
                <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Panel admina</span>
              </button>
            )}
          </nav>
        </div>

        {/* Bottom rail: compact archive stats + theme/bell + profile */}
        <div className="space-y-4">
          {stats && (
            <div className="grid grid-cols-2 gap-px rounded-xl overflow-hidden border border-[#DCE3EC] dark:border-[#1E2B3D] bg-[#DCE3EC] dark:bg-[#1E2B3D]">
              {[
                { label: 'Zdjęć', value: stats.photos },
                { label: 'Marek', value: stats.brands },
                { label: 'Map', value: stats.maps },
                { label: 'Koment.', value: stats.comments },
              ].map((item) => (
                <div
                  key={item.label}
                  className="bg-[#F8FAFC] dark:bg-[#0A111D] px-3 py-2.5"
                >
                  <p className="font-mono text-sm font-bold text-[#0F172A] dark:text-[#E8EEF5] tabular-nums leading-none">
                    {item.value}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-none">
                    {item.label}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={darkMode ? 'Przełącz na jasny motyw' : 'Przełącz na ciemny motyw'}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-[#F8FAFC] dark:bg-[#121D2E] px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-[#0B5FFF] dark:hover:border-[#3B82F6] transition-colors"
              >
                {darkMode ? (
                  <>
                    <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                    Jasny
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                    Ciemny
                  </>
                )}
              </button>
            )}

            {onOpenNotifications && (
              <button
                type="button"
                onClick={onOpenNotifications}
                aria-label={`Powiadomienia (${unreadCount} nieprzeczytanych)`}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE3EC] dark:border-[#1E2B3D] bg-[#F8FAFC] dark:bg-[#121D2E] px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-[#0B5FFF] dark:hover:border-[#3B82F6] transition-colors"
              >
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                {unreadCount > 0 ? (
                  <span className="font-mono font-bold text-[#0B5FFF] dark:text-[#60A5FA] tabular-nums">
                    {unreadCount}
                  </span>
                ) : (
                  <span>Alerty</span>
                )}
              </button>
            )}
          </div>

          {isSignedIn ? (
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className={`w-full flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                activeView === 'profile'
                  ? 'border-[#0B5FFF] bg-[#0B5FFF] text-white'
                  : 'border-[#DCE3EC] dark:border-[#1E2B3D] bg-slate-900 text-white dark:bg-[#E8EEF5] dark:text-[#0F172A] hover:bg-[#0B5FFF] dark:hover:bg-[#3B82F6] dark:hover:text-white dark:hover:border-[#3B82F6]'
              }`}
            >
              <User className="h-4 w-4" aria-hidden="true" />
              Mój profil
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#0F172A] dark:border-[#E8EEF5] bg-[#0F172A] text-white dark:bg-[#E8EEF5] dark:text-[#0F172A] px-3 py-2.5 text-xs font-semibold hover:bg-[#0B5FFF] hover:border-[#0B5FFF] dark:hover:bg-[#3B82F6] dark:hover:text-white dark:hover:border-[#3B82F6] transition-colors"
            >
              <User className="h-4 w-4" aria-hidden="true" />
              Zaloguj się
            </button>
          )}
        </div>
      </aside>

      {/* Mobile / Tablet compact top header */}
      <header className="lg:hidden sticky top-0 z-40 border-b border-[#DCE3EC] dark:border-[#1E2B3D] bg-white/95 dark:bg-[#0D1522]/95 backdrop-blur-md">
        <div className="flex h-14 items-center justify-between gap-3 px-4">
          <button
            type="button"
            onClick={() => onNavigate('gallery')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5FFF] rounded-lg"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B5FFF] text-white shrink-0">
              <BusFront className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#E8EEF5]">
              OMSItrans
            </span>
          </button>

          <div className="flex items-center gap-1.5">
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                aria-label="Panel admina"
                className={`p-2 rounded-xl border transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center ${
                  activeView === 'admin'
                    ? 'border-[#0B5FFF] bg-[#0B5FFF] text-white'
                    : 'border-[#DCE3EC] dark:border-[#1E2B3D] text-[#0B5FFF] dark:text-[#60A5FA]'
                }`}
              >
                <Shield className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            {onOpenNotifications && (
              <button
                type="button"
                onClick={onOpenNotifications}
                aria-label={`Powiadomienia (${unreadCount} nieprzeczytanych)`}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-[#DCE3EC] dark:border-[#1E2B3D] text-slate-700 dark:text-slate-300 text-xs font-medium min-h-[36px]"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="font-mono font-bold text-[#0B5FFF] dark:text-[#60A5FA] tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
            )}

            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={darkMode ? 'Przełącz na jasny motyw' : 'Przełącz na ciemny motyw'}
                className="p-2 rounded-xl border border-[#DCE3EC] dark:border-[#1E2B3D] text-slate-700 dark:text-slate-300 min-h-[36px] min-w-[36px] flex items-center justify-center"
              >
                {darkMode ? (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            )}

            {isSignedIn ? (
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="px-3 py-2 text-xs font-semibold rounded-xl bg-[#0F172A] text-white dark:bg-[#E8EEF5] dark:text-[#0F172A] whitespace-nowrap min-h-[36px]"
              >
                Profil
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="px-3 py-2 text-xs font-semibold rounded-xl bg-[#0B5FFF] text-white whitespace-nowrap min-h-[36px]"
              >
                Zaloguj
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile / Tablet bottom dock */}
      <nav
        aria-label="Nawigacja mobilna"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#DCE3EC] dark:border-[#1E2B3D] bg-white/95 dark:bg-[#0D1522]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-14">
          {[
            { id: 'gallery' as AppView, label: 'Galeria', Icon: Images },
            { id: 'vehicles' as AppView, label: 'Pojazdy', Icon: BusFront },
            { id: 'upload' as AppView, label: 'Dodaj', Icon: PlusSquare },
            { id: 'collections' as AppView, label: 'Kolekcje', Icon: FolderHeart },
            { id: 'ranking' as AppView, label: 'Ranking', Icon: Trophy },
          ].map(({ id, label, Icon }) => {
            const active = isNavActive(id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors whitespace-nowrap min-h-[44px] ${
                  active
                    ? 'text-[#0B5FFF] dark:text-[#60A5FA] font-semibold'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
