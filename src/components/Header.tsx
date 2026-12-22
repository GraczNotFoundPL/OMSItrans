import { BusFront, Images, PlusSquare, Trophy, User } from 'lucide-react';
import { AppView } from '../types';

interface HeaderProps {
  activeView: AppView;
  isSignedIn: boolean;
  onNavigate: (view: AppView) => void;
  onSignIn: () => void;
}

const NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: 'gallery', label: 'Galeria' },
  { id: 'vehicles', label: 'Pojazdy' },
  { id: 'maps', label: 'Mapy' },
  { id: 'collections', label: 'Kolekcje' },
  { id: 'ranking', label: 'Ranking' },
  { id: 'upload', label: 'Dodaj' },
];

export function Header({ activeView, isSignedIn, onNavigate, onSignIn }: HeaderProps) {
  const isNavActive = (id: AppView) =>
    activeView === id ||
    (id === 'gallery' && activeView === 'photo') ||
    (id === 'vehicles' && activeView === 'vehicle') ||
    (id === 'collections' && activeView === 'collection');

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800/80 bg-[#F7F8FA]/95 dark:bg-[#0B0D11]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('gallery')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-sm"
          >
            OMSItrans
          </button>

          {/* Zone 2: 4 clean single-line text links */}
          <nav
            aria-label="Nawigacja główna"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const active = isNavActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative py-1 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-sm ${
                    active
                      ? 'text-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-amber-600 dark:bg-amber-500"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            {isSignedIn ? (
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                Mój profil
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                Zaloguj się
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile bottom navigation bar (<=15% sticky height combined with 56px header) */}
      <nav
        aria-label="Nawigacja mobilna"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-[#F7F8FA]/95 dark:bg-[#0B0D11]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-14">
          {[
            { id: 'gallery' as AppView, label: 'Galeria', Icon: Images },
            { id: 'vehicles' as AppView, label: 'Pojazdy', Icon: BusFront },
            { id: 'upload' as AppView, label: 'Dodaj', Icon: PlusSquare },
            { id: 'ranking' as AppView, label: 'Ranking', Icon: Trophy },
            { id: 'profile' as AppView, label: 'Profil', Icon: User },
          ].map(({ id, label, Icon }) => {
            const active = isNavActive(id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors whitespace-nowrap min-h-[44px] ${
                  active
                    ? 'text-amber-600 dark:text-amber-500'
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
