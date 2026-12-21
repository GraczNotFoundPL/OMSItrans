import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { X } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { auth, googleProvider } from '../lib/firebase';
import { FIELD_LIMITS } from '../lib/validation';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onOpenRegister: () => void;
  onSuccess: (message: string) => void;
}

type AuthMode = 'login' | 'register' | 'reset';

function mapAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'Podaj poprawny adres e-mail.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Nieprawidłowy e-mail lub hasło.';
    case 'auth/email-already-in-use':
      return 'Konto z tym adresem e-mail już istnieje.';
    case 'auth/weak-password':
      return 'Hasło powinno mieć co najmniej 6 znaków.';
    case 'auth/too-many-requests':
      return 'Zbyt wiele prób. Odczekaj chwilę i spróbuj ponownie.';
    case 'auth/popup-closed-by-user':
      return 'Okno logowania zostało zamknięte przed zakończeniem.';
    case 'auth/operation-not-allowed':
      return 'Ta metoda logowania nie jest jeszcze włączona w konsoli Firebase (Authentication → Sign-in method).';
    default:
      return 'Nie udało się zalogować. Sprawdź konfigurację Firebase Auth i spróbuj ponownie.';
  }
}

function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function AuthModal({ open, onClose, onOpenRegister, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setInfoMsg('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        onSuccess('Zalogowano pomyślnie.');
        onClose();
      } else if (mode === 'register') {
        const cleanName = displayName.trim().slice(0, FIELD_LIMITS.displayName);
        if (!cleanName) {
          setErrorMsg('Podaj nazwę użytkownika.');
          setBusy(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: cleanName });
        await sendEmailVerification(cred.user).catch(() => {});
        onSuccess('Konto utworzone! Sprawdź skrzynkę e-mail i kliknij link weryfikacyjny.');
        onClose();
      } else {
        await sendPasswordResetEmail(auth, email.trim());
        setInfoMsg('Wysłaliśmy link do zresetowania hasła na podany adres e-mail.');
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onSuccess('Zalogowano przez Google.');
      onClose();
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="animate-fade-in fixed inset-0 bg-black/45 dark:bg-black/70 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Logowanie do OMSItrans"
        className="animate-toast-in relative z-10 w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              {mode === 'login'
                ? 'Zaloguj się'
                : mode === 'register'
                ? 'Załóż konto'
                : 'Reset hasła'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Dodawaj screeny, oceniaj, komentuj i odbieraj powiadomienia.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij okno logowania"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        {mode !== 'reset' && (
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B0D11]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
                setInfoMsg('');
              }}
              className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                mode === 'login'
                  ? 'bg-white dark:bg-[#1F2530] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Logowanie
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenRegister();
              }}
              className="py-1.5 rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors"
            >
              Rejestracja
            </button>
          </div>
        )}

        {/* Primary Email + Password Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Nazwa użytkownika
              </span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={FIELD_LIMITS.displayName}
                required
                autoComplete="nickname"
                placeholder="np. Kierowca180"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </label>
          )}

          <label className="block">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Adres e-mail
            </span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              placeholder="twoj@email.pl"
              className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </label>

          {mode !== 'reset' && (
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Hasło</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder="Min. 6 znaków"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </label>
          )}

          {mode === 'login' && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setMode('reset');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className="text-xs text-slate-500 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400"
              >
                Nie pamiętasz hasła?
              </button>
            </div>
          )}

          {errorMsg && (
            <p className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
              {errorMsg}
            </p>
          )}

          {infoMsg && (
            <p className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
              {infoMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold transition-colors disabled:opacity-50"
          >
            {busy
              ? 'Przetwarzanie…'
              : mode === 'login'
              ? 'Zaloguj się'
              : mode === 'register'
              ? 'Utwórz konto'
              : 'Wyślij link resetujący'}
          </button>

          {mode === 'reset' && (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
                setInfoMsg('');
              }}
              className="w-full py-1.5 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
            >
              Powrót do logowania
            </button>
          )}
        </form>

        {/* Secondary provider: Google */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" aria-hidden="true" />
            <span>lub</span>
            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" aria-hidden="true" />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGoogleSignIn()}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors disabled:opacity-50"
          >
            <GoogleIcon />
            Kontynuuj przez Google
          </button>
        </div>
      </div>
    </div>
  );
}
