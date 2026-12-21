import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  MailCheck,
  MessageSquare,
  ShieldCheck,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { auth, googleProvider } from '../lib/firebase';
import { savePendingRegistrationProfile } from '../lib/firestoreApi';
import { clampText, FIELD_LIMITS } from '../lib/validation';
import { POPULAR_BRANDS, POPULAR_MAPS } from '../types';

interface RegisterViewProps {
  isSignedIn: boolean;
  onOpenLogin: () => void;
  onGoGallery: () => void;
  onGoProfile: () => void;
  onRegistered: (message: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

function mapRegisterError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'Podaj poprawny adres e-mail.';
    case 'auth/email-already-in-use':
      return 'Konto z tym adresem e-mail już istnieje. Przejdź do logowania.';
    case 'auth/weak-password':
      return 'Hasło jest zbyt słabe — użyj co najmniej 6 znaków.';
    case 'auth/too-many-requests':
      return 'Zbyt wiele prób. Odczekaj chwilę i spróbuj ponownie.';
    case 'auth/popup-closed-by-user':
      return 'Okno logowania Google zostało zamknięte przed zakończeniem.';
    case 'auth/operation-not-allowed':
      return 'Rejestracja e-mail/hasło nie jest jeszcze włączona w konsoli Firebase (Authentication → Sign-in method).';
    default:
      return 'Nie udało się utworzyć konta. Sprawdź dane i spróbuj ponownie.';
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

const COMMUNITY_RULES = [
  {
    Icon: Camera,
    title: 'Wyłącznie własne screeny',
    desc: 'Publikuj zrzuty ekranu wykonane samodzielnie w OMSI 2 lub OpenOMSI bez znaków wodnych.',
  },
  {
    Icon: CheckCircle2,
    title: 'Rzetelny opis taboru',
    desc: 'Uzupełniaj markę, model, przewoźnika, linię oraz nazwę mapy — ułatwia to wyszukiwanie w archiwum.',
  },
  {
    Icon: MessageSquare,
    title: 'Kultura dyskusji',
    desc: 'Oceniaj i komentuj rzeczowo. Szanuj autorów map, malowań i modyfikacji pojazdów.',
  },
  {
    Icon: MailCheck,
    title: 'Aktywacja przez e-mail',
    desc: 'Po rejestracji wyślemy link potwierdzający. Odblokuje on dodawanie screenów, ocen i komentarzy.',
  },
];

function getPasswordStrength(pw: string): { score: number; label: string; color: string } {
  if (!pw) return { score: 0, label: '', color: 'bg-slate-200 dark:bg-slate-800' };
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 1) return { score: 1, label: 'Słabe', color: 'bg-rose-500' };
  if (score === 2) return { score: 2, label: 'Średnie', color: 'bg-amber-500' };
  if (score === 3) return { score: 3, label: 'Dobre', color: 'bg-emerald-500' };
  return { score: 4, label: 'Silne', color: 'bg-emerald-600' };
}

export function RegisterView({
  isSignedIn,
  onOpenLogin,
  onGoGallery,
  onGoProfile,
  onRegistered,
  onNotify,
}: RegisterViewProps) {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [city, setCity] = useState('');
  const [favoriteMap, setFavoriteMap] = useState('');
  const [favoriteVehicle, setFavoriteVehicle] = useState('');
  const [bio, setBio] = useState('');

  const [acceptedRules, setAcceptedRules] = useState(false);
  const [confirmedOwnContent, setConfirmedOwnContent] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [completedEmail, setCompletedEmail] = useState<string | null>(null);

  const strength = useMemo(() => getPasswordStrength(password), [password]);
  const passwordsMismatch = passwordConfirm.length > 0 && password !== passwordConfirm;
  const previewName = displayName.trim() || 'TwojaNazwa';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = clampText(displayName, FIELD_LIMITS.displayName);
    if (cleanName.length < 3) {
      setErrorMsg('Nazwa użytkownika powinna mieć co najmniej 3 znaki.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Hasło powinno mieć co najmniej 6 znaków.');
      return;
    }
    if (password !== passwordConfirm) {
      setErrorMsg('Wpisane hasła nie są identyczne.');
      return;
    }
    if (!acceptedRules || !confirmedOwnContent) {
      setErrorMsg('Zaakceptuj regulamin oraz potwierdź zasadę publikowania własnych screenów.');
      return;
    }

    setBusy(true);
    try {
      const cleanEmail = email.trim();
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      savePendingRegistrationProfile({
        uid: cred.user.uid,
        displayName: cleanName,
        city: clampText(city, FIELD_LIMITS.city),
        favoriteMap: clampText(favoriteMap, FIELD_LIMITS.favoriteMap),
        favoriteVehicle: clampText(favoriteVehicle, FIELD_LIMITS.favoriteVehicle),
        bio: clampText(bio, FIELD_LIMITS.bio),
      });
      await updateProfile(cred.user, { displayName: cleanName });
      await sendEmailVerification(cred.user).catch(() => {});
      setCompletedEmail(cleanEmail);
      onRegistered('Konto zostało utworzone! Sprawdź e-mail i kliknij link aktywacyjny.');
    } catch (err) {
      setErrorMsg(mapRegisterError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignUp = async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onRegistered('Zalogowano przez Google.');
      onGoGallery();
    } catch (err) {
      setErrorMsg(mapRegisterError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      onNotify('Wysłaliśmy ponownie link aktywacyjny.');
    } catch {
      onNotify('Nie udało się wysłać linku. Odczekaj chwilę.', 'error');
    }
  };

  if (completedEmail) {
    return (
      <div className="mx-auto max-w-xl py-14 animate-fade-up">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] p-8 text-center space-y-5">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
            <MailCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              Potwierdź adres e-mail
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Wysłaliśmy link aktywacyjny na adres{' '}
              <strong className="font-medium text-slate-900 dark:text-slate-100">
                {completedEmail}
              </strong>
              . Po kliknięciu linku Twój profil, opis i ulubione mapy zapiszą się automatycznie w
              bazie OMSItrans.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => void handleResend()}
              className="px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Wyślij link ponownie
            </button>
            <button
              type="button"
              onClick={onGoGallery}
              className="px-5 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors"
            >
              Przejdź do galerii
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isSignedIn) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Jesteś już zalogowany
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Masz już aktywne konto w OMSItrans. Możesz uzupełnić swoją wizytówkę w profilu.
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onGoProfile}
            className="px-5 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold transition-colors"
          >
            Otwórz mój profil
          </button>
          <button
            type="button"
            onClick={onGoGallery}
            className="px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Wróć do galerii
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-12 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onGoGallery}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Powrót do galerii
        </button>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Masz już konto?{' '}
          <button
            type="button"
            onClick={onOpenLogin}
            className="font-semibold text-amber-700 dark:text-amber-400 hover:underline"
          >
            Zaloguj się
          </button>
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Community Charter & Live Signature Preview */}
        <aside className="lg:col-span-5 space-y-6 lg:sticky lg:top-20">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Rejestracja użytkownika
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance leading-[1.1]">
              Dołącz do archiwum OMSItrans
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-[46ch]">
              Wypełnij krótki formularz w stylu klasycznych galerii transportowych, aby wrzucać
              screeny z OMSI 2 i OpenOMSI, opisywać tabor oraz komentować zdjęcia społeczności.
            </p>
          </div>

          {/* Rules List */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
            <div className="px-5 py-3.5 flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <ShieldCheck className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              Zasady obowiązujące w galerii
            </div>
            {COMMUNITY_RULES.map(({ Icon, title, desc }) => (
              <div key={title} className="px-5 py-3.5 flex items-start gap-3">
                <Icon
                  className="h-4 w-4 mt-0.5 shrink-0 text-slate-400 dark:text-slate-500"
                  aria-hidden="true"
                />
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {desc}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Live Author Signature Preview */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] p-5 space-y-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Podgląd podpisu pod zdjęciem
            </p>
            <div className="flex items-center gap-3.5">
              <div className="h-11 w-11 rounded-xl bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 flex items-center justify-center font-display text-lg font-bold shrink-0">
                {previewName.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {previewName}
                  {city.trim() && (
                    <span className="ml-2 font-sans text-xs font-normal text-slate-500 dark:text-slate-400">
                      · {city.trim()}
                    </span>
                  )}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {favoriteMap.trim() || 'Ulubiona mapa'} ·{' '}
                  {favoriteVehicle.trim() || 'Ulubiony pojazd'}
                </p>
              </div>
            </div>
            {bio.trim() && (
              <p className="text-xs text-slate-600 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800/80 pt-3 line-clamp-2">
                {bio.trim()}
              </p>
            )}
          </div>
        </aside>

        {/* Right Column: Registration Form */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] overflow-hidden">
          <form onSubmit={handleSubmit} className="divide-y divide-slate-200 dark:divide-slate-800">
            {/* Section 1: Account Credentials */}
            <div className="p-6 sm:p-7 space-y-5">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400">
                  01
                </span>
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    Dane konta i logowania
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Pola oznaczone gwiazdką (*) są wymagane do założenia konta.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block sm:col-span-2">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Nazwa użytkownika (login / podpis pod zdjęciami) *
                  </span>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    minLength={3}
                    maxLength={FIELD_LIMITS.displayName}
                    required
                    autoComplete="nickname"
                    placeholder="np. Jan Kowalski lub Kierowca180"
                    className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0D11] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Adres e-mail *
                  </span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    placeholder="twoj@email.pl"
                    className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0D11] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <span className="mt-1 block text-[11px] text-slate-500 dark:text-slate-400">
                    Adres nie jest pokazywany publicznie — służy do logowania i aktywacji konta.
                  </span>
                </label>

                <div className="block">
                  <label htmlFor="reg-password" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Hasło *
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      placeholder="Min. 6 znaków"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0D11] pl-3.5 pr-10 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Ukryj hasło' : 'Pokaż hasło'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {password.length > 0 && (
                    <div className="mt-2 flex items-center gap-2">
                      <div className="flex flex-1 gap-1">
                        {[1, 2, 3, 4].map((step) => (
                          <span
                            key={step}
                            className={`h-1 flex-1 rounded-full transition-colors ${
                              step <= strength.score
                                ? strength.color
                                : 'bg-slate-200 dark:bg-slate-800'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {strength.label}
                      </span>
                    </div>
                  )}
                </div>

                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Powtórz hasło *
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={passwordConfirm}
                    onChange={(e) => setPasswordConfirm(e.target.value)}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    placeholder="Wpisz ponownie"
                    className={`mt-1.5 w-full rounded-lg border bg-[#F7F8FA] dark:bg-[#0B0D11] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 ${
                      passwordsMismatch
                        ? 'border-rose-400 focus:ring-rose-500'
                        : 'border-slate-200 dark:border-slate-700 focus:ring-amber-500'
                    }`}
                  />
                  {passwordsMismatch && (
                    <span className="mt-1 block text-[11px] text-rose-600 dark:text-rose-400">
                      Hasła nie są identyczne.
                    </span>
                  )}
                  {passwordConfirm.length > 0 && !passwordsMismatch && (
                    <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Hasła są zgodne
                    </span>
                  )}
                </label>
              </div>
            </div>

            {/* Section 2: Public Transit Profile */}
            <div className="p-6 sm:p-7 space-y-5">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400">
                  02
                </span>
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    Wizytówka w społeczności
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Opcjonalne — możesz uzupełnić lub zmienić te informacje w dowolnym momencie.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block sm:col-span-2">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Miejscowość / region
                  </span>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    maxLength={FIELD_LIMITS.city}
                    placeholder="np. Warszawa, Kraków, Górny Śląsk"
                    className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0D11] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Ulubiona mapa
                  </span>
                  <input
                    list="reg-maps"
                    value={favoriteMap}
                    onChange={(e) => setFavoriteMap(e.target.value)}
                    maxLength={FIELD_LIMITS.favoriteMap}
                    placeholder="np. Fikcyjna Warszawa"
                    className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0D11] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <datalist id="reg-maps">
                    {POPULAR_MAPS.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Ulubiony pojazd / marka
                  </span>
                  <input
                    list="reg-brands"
                    value={favoriteVehicle}
                    onChange={(e) => setFavoriteVehicle(e.target.value)}
                    maxLength={FIELD_LIMITS.favoriteVehicle}
                    placeholder="np. Solaris Urbino 18 IV"
                    className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0D11] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <datalist id="reg-brands">
                    {POPULAR_BRANDS.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </label>

                <label className="block sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Opis / zainteresowania
                    </span>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {bio.length}/{FIELD_LIMITS.bio}
                    </span>
                  </div>
                  <textarea
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    maxLength={FIELD_LIMITS.bio}
                    rows={3}
                    placeholder="Np. Interesuję się przegubowymi Solarisami, starymi Jelczami i nocnymi liniami w OMSI 2."
                    className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0B0D11] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </label>
              </div>
            </div>

            {/* Section 3: Rules & Submit */}
            <div className="p-6 sm:p-7 space-y-5 bg-slate-50/60 dark:bg-[#0F1218]/60">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400">
                  03
                </span>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Oświadczenia i akceptacja
                </h2>
              </div>

              <div className="space-y-3">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedRules}
                    onChange={(e) => setAcceptedRules(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 accent-amber-600"
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    Akceptuję regulamin i zasady netykiety serwisu OMSItrans oraz zobowiązuję się do
                    kulturalnego komentowania i rzetelnego opisywania taboru. *
                  </span>
                </label>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmedOwnContent}
                    onChange={(e) => setConfirmedOwnContent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 accent-amber-600"
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    Oświadczam, że będę publikować wyłącznie własne zrzuty ekranu wykonane w OMSI 2
                    lub OpenOMSI. *
                  </span>
                </label>
              </div>

              {errorMsg && (
                <p className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200">
                  {errorMsg}
                </p>
              )}

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 py-3 px-5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold transition-colors disabled:opacity-50"
                >
                  {busy ? 'Tworzenie konta…' : 'Utwórz konto w OMSItrans'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogleSignUp()}
                  className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161C] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  <GoogleIcon />
                  Kontynuuj przez Google
                </button>
              </div>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
