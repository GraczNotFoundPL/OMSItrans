import { Clock, Shield, Wrench } from 'lucide-react';
import { SiteConfig } from '../types';

interface MaintenanceScreenProps {
  config: SiteConfig;
  isSignedIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function MaintenanceScreen({
  config,
  isSignedIn,
  onSignIn,
  onSignOut,
}: MaintenanceScreenProps) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] dark:bg-[#0B0D11] px-4 py-12 text-[#0F172A] dark:text-[#F1F5F9]">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] p-7 sm:p-10 text-center space-y-6 shadow-sm">
        <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-700 dark:text-amber-400">
          <Wrench className="h-7 w-7" aria-hidden="true" />
        </div>

        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
            OMSItrans
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance">
            {config.maintenanceTitle || 'Przerwa techniczna'}
          </h1>
          <p className="text-sm sm:text-[15px] leading-relaxed text-slate-600 dark:text-slate-400 whitespace-pre-wrap">
            {config.maintenanceMessage ||
              'Trwają prace konserwacyjne. Strona będzie ponownie dostępna za chwilę.'}
          </p>
        </div>

        {config.maintenanceUntil && (
          <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D11] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>Planowany powrót: {config.maintenanceUntil}</span>
          </div>
        )}

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-center gap-3">
          {!isSignedIn ? (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[38px]"
            >
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              Logowanie administratora
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignOut}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[38px]"
            >
              Wyloguj się
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
