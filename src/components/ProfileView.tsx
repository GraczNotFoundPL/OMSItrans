import { User } from 'firebase/auth';
import { Ban, Bell, Camera, Loader2, LogOut, Mail, Shield, Star, Trash2 } from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { uploadBlobToCloudinary } from '../lib/cloudinary';
import { fetchUserProfile, updateUserProfile } from '../lib/firestoreApi';
import { compressAvatar } from '../lib/imageUtils';
import { FIELD_LIMITS, formatAverageRating, isUserBanned } from '../lib/validation';
import { PhotoRecord, UserProfile } from '../types';
import { FastImage } from './FastImage';
import { RankBadge } from './RankBadge';

interface ProfileViewProps {
  viewedUid: string | null;
  currentUser: User | null;
  currentProfile: UserProfile | null;
  isAdmin: boolean;
  photos: PhotoRecord[];
  browserNotifEnabled: boolean;
  onToggleBrowserNotif: () => void;
  onOpenPhoto: (id: string) => void;
  onOpenAdmin: () => void;
  onProfileUpdated: (profile: UserProfile) => void;
  onSignIn: () => void;
  onOpenRegister: () => void;
  onSignOut: () => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export function ProfileView({
  viewedUid,
  currentUser,
  currentProfile,
  isAdmin,
  photos,
  browserNotifEnabled,
  onToggleBrowserNotif,
  onOpenPhoto,
  onOpenAdmin,
  onProfileUpdated,
  onSignIn,
  onOpenRegister,
  onSignOut,
  onNotify,
}: ProfileViewProps) {
  const targetUid = viewedUid || currentUser?.uid || null;
  const isOwnProfile = Boolean(currentUser && targetUid === currentUser.uid);

  const [profile, setProfile] = useState<UserProfile | null>(isOwnProfile ? currentProfile : null);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState('');
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
  const [favoriteMap, setFavoriteMap] = useState('');
  const [favoriteVehicle, setFavoriteVehicle] = useState('');

  useEffect(() => {
    let active = true;
    if (!targetUid) {
      setProfile(null);
      return;
    }
    if (isOwnProfile && currentProfile) {
      setProfile(currentProfile);
      setDisplayName(currentProfile.displayName);
      setCity(currentProfile.city || '');
      setBio(currentProfile.bio);
      setFavoriteMap(currentProfile.favoriteMap);
      setFavoriteVehicle(currentProfile.favoriteVehicle);
      return;
    }
    setLoading(true);
    fetchUserProfile(targetUid)
      .then((res) => {
        if (active) setProfile(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [targetUid, isOwnProfile, currentProfile]);

  if (!targetUid) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center space-y-4">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
          Profil użytkownika
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Zaloguj się, aby zarządzać swoimi screenami, ulubionymi mapami oraz powiadomieniami.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onSignIn}
            className="px-5 py-2.5 rounded-lg bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 text-sm font-semibold hover:bg-slate-800 dark:hover:bg-amber-400 transition-colors"
          >
            Zaloguj się
          </button>
          <button
            type="button"
            onClick={onOpenRegister}
            className="px-5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            Załóż konto
          </button>
        </div>
      </div>
    );
  }

  const userPhotos = photos.filter((p) => p.authorId === targetUid && !p.isDemoShowcase);
  const featuredCount = userPhotos.filter((p) => p.featured).length;
  const totalRatings = userPhotos.reduce((acc, p) => acc + p.ratingCount, 0);
  const totalRatingSum = userPhotos.reduce((acc, p) => acc + p.ratingSum, 0);
  const bannedActive = isUserBanned(profile);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser || !profile) return;
    setSaving(true);
    try {
      await updateUserProfile(currentUser.uid, {
        displayName,
        city,
        bio,
        favoriteMap,
        favoriteVehicle,
      });
      const updated: UserProfile = {
        ...profile,
        displayName: displayName.trim() || 'Kierowca OMSI',
        city: city.trim(),
        bio: bio.trim(),
        favoriteMap: favoriteMap.trim(),
        favoriteVehicle: favoriteVehicle.trim(),
      };
      setProfile(updated);
      onProfileUpdated(updated);
      setEditing(false);
      onNotify('Profil został zaktualizowany.');
    } catch {
      onNotify('Nie udało się zapisać profilu.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !currentUser || !profile) return;

    if (!currentUser.emailVerified) {
      onNotify('Potwierdź swój adres e-mail, aby zmienić zdjęcie profilowe.', 'error');
      return;
    }

    setAvatarBusy(true);
    try {
      const avatarBlob = await compressAvatar(file);
      const ext = avatarBlob.type.includes('webp') ? 'webp' : 'jpg';
      const uploaded = await uploadBlobToCloudinary(
        avatarBlob,
        `avatar_${currentUser.uid}.${ext}`,
        'omsitrans/avatars'
      );
      await currentUser.getIdToken(false).catch(() => {});
      await updateUserProfile(currentUser.uid, {
        displayName: profile.displayName,
        city: profile.city || '',
        bio: profile.bio,
        favoriteMap: profile.favoriteMap,
        favoriteVehicle: profile.favoriteVehicle,
        photoURL: uploaded.secureUrl,
      });
      const updated: UserProfile = {
        ...profile,
        photoURL: uploaded.secureUrl,
      };
      setProfile(updated);
      onProfileUpdated(updated);
      onNotify('Zdjęcie profilowe zostało zaktualizowane.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('CLOUDINARY_ERROR:')) {
        onNotify(`Nie udało się wgrać awatara (${msg.replace('CLOUDINARY_ERROR:', '').trim()}).`, 'error');
      } else if (msg.includes('Wybierz plik') || msg.includes('zbyt duży')) {
        onNotify(msg, 'error');
      } else {
        onNotify('Nie udało się zapisać zdjęcia profilowego.', 'error');
      }
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!currentUser || !profile || !profile.photoURL) return;
    setAvatarBusy(true);
    try {
      await currentUser.getIdToken(false).catch(() => {});
      await updateUserProfile(currentUser.uid, {
        displayName: profile.displayName,
        city: profile.city || '',
        bio: profile.bio,
        favoriteMap: profile.favoriteMap,
        favoriteVehicle: profile.favoriteVehicle,
        photoURL: '',
      });
      const updated: UserProfile = {
        ...profile,
        photoURL: '',
      };
      setProfile(updated);
      onProfileUpdated(updated);
      onNotify('Zdjęcie profilowe zostało usunięte.');
    } catch {
      onNotify('Nie udało się usunąć zdjęcia profilowego.', 'error');
    } finally {
      setAvatarBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
        Ładowanie profilu…
      </div>
    );
  }

  const shownName = profile?.displayName || userPhotos[0]?.authorName || 'Kierowca OMSI';

  return (
    <div className="space-y-8 pb-10">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="relative shrink-0">
              {profile?.photoURL ? (
                <img
                  src={profile.photoURL}
                  alt={shownName}
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 sm:h-20 sm:w-20 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                />
              ) : (
                <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center font-display text-2xl font-bold text-slate-700 dark:text-slate-200">
                  {shownName.slice(0, 1).toUpperCase()}
                </div>
              )}

              {isOwnProfile && (
                <>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleAvatarFile(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={avatarBusy}
                    onClick={() => avatarInputRef.current?.click()}
                    title="Zmień zdjęcie profilowe"
                    aria-label="Zmień zdjęcie profilowe"
                    className="absolute -bottom-1.5 -right-1.5 inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white dark:border-[#13161C] bg-slate-900 text-white hover:bg-amber-600 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 shadow-sm transition-colors disabled:opacity-60"
                  >
                    {avatarBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {shownName}
                </h1>
                {profile?.customRank && (
                  <RankBadge rank={profile.customRank} color={profile.rankColor} size="sm" />
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {userPhotos.length} screenów
                {featuredCount > 0 && (
                  <>
                    <span className="mx-1.5 text-slate-300 dark:text-slate-700" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-amber-700 dark:text-amber-400 font-medium">
                      {featuredCount} wyróżnionych
                    </span>
                  </>
                )}
                <span className="mx-1.5 text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                Średnia ocen {formatAverageRating(totalRatingSum, totalRatings)}
                {profile?.city && (
                  <>
                    <span className="mx-1.5 text-slate-300 dark:text-slate-700" aria-hidden="true">
                      ·
                    </span>
                    {profile.city}
                  </>
                )}
                {profile?.favoriteMap && (
                  <>
                    <span className="mx-1.5 text-slate-300 dark:text-slate-700" aria-hidden="true">
                      ·
                    </span>
                    Mapa: {profile.favoriteMap}
                  </>
                )}
                {profile?.favoriteVehicle && (
                  <>
                    <span className="mx-1.5 text-slate-300 dark:text-slate-700" aria-hidden="true">
                      ·
                    </span>
                    Pojazd: {profile.favoriteVehicle}
                  </>
                )}
                {(isOwnProfile || isAdmin) && profile?.authProvider && (
                  <>
                    <span className="mx-1.5 text-slate-300 dark:text-slate-700" aria-hidden="true">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 align-middle text-slate-600 dark:text-slate-300">
                      {profile.authProvider === 'google' ? (
                        <>
                          <span
                            aria-hidden="true"
                            className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-sm bg-slate-900 dark:bg-slate-100 text-[9px] font-bold text-white dark:text-slate-950 leading-none"
                          >
                            G
                          </span>
                          Konto Google
                        </>
                      ) : (
                        <>
                          <Mail className="h-3 w-3 shrink-0" aria-hidden="true" />
                          Konto e-mail
                        </>
                      )}
                    </span>
                  </>
                )}
              </p>
              {profile?.bio && (
                <p className="mt-3 text-sm text-slate-700 dark:text-slate-300 max-w-[65ch]">
                  {profile.bio}
                </p>
              )}
            </div>
          </div>

          {isOwnProfile && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors"
                >
                  <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                  Panel admina
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {editing ? 'Anuluj' : 'Edytuj profil'}
              </button>
              <button
                type="button"
                onClick={onToggleBrowserNotif}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                {browserNotifEnabled ? 'Alerty włączone' : 'Włącz alerty'}
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Wyloguj
              </button>
            </div>
          )}
        </div>

        {bannedActive && (
          <div className="mt-5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
            <Ban className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="font-semibold">
                To konto ma tymczasowo lub stale zablokowaną możliwość publikowania.
              </p>
              <p className="text-rose-700 dark:text-rose-300/90">
                {profile?.bannedUntil ? `Blokada do: ${profile.bannedUntil}. ` : 'Blokada bezterminowa. '}
                {profile?.banReason ? `Powód: ${profile.banReason}` : ''}
              </p>
            </div>
          </div>
        )}

        {editing && (
          <form
            onSubmit={handleSave}
            className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            <div className="sm:col-span-2 flex flex-wrap items-center gap-3 pb-2">
              <button
                type="button"
                disabled={avatarBusy}
                onClick={() => avatarInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
              >
                {avatarBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {avatarBusy ? 'Przesyłanie…' : 'Zmień zdjęcie profilowe'}
              </button>
              {profile?.photoURL && (
                <button
                  type="button"
                  disabled={avatarBusy}
                  onClick={() => void handleRemoveAvatar()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Usuń zdjęcie
                </button>
              )}
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Automatyczne kadrowanie do kwadratu 256×256 WebP
              </span>
            </div>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Nazwa użytkownika
              </span>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={FIELD_LIMITS.displayName}
                required
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Miejscowość / region
              </span>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                maxLength={FIELD_LIMITS.city}
                placeholder="np. Warszawa"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Ulubiona mapa
              </span>
              <input
                value={favoriteMap}
                onChange={(e) => setFavoriteMap(e.target.value)}
                maxLength={FIELD_LIMITS.favoriteMap}
                placeholder="np. Fikcyjna Warszawa"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Ulubiony pojazd
              </span>
              <input
                value={favoriteVehicle}
                onChange={(e) => setFavoriteVehicle(e.target.value)}
                maxLength={FIELD_LIMITS.favoriteVehicle}
                placeholder="np. Solaris Urbino 18 IV"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">O mnie</span>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={FIELD_LIMITS.bio}
                rows={3}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0D11] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </label>
            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {saving ? 'Zapisywanie…' : 'Zapisz profil'}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Opublikowane screeny ({userPhotos.length})
        </h2>

        {userPhotos.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Ten profil nie opublikował jeszcze żadnego zrzutu ekranu w bazie.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {userPhotos.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => onOpenPhoto(photo.id)}
                className="group text-left overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161C] hover:border-amber-500/60 transition-colors"
              >
                <div className="relative">
                  <FastImage
                    src={photo.thumbUrl || photo.imageUrl}
                    alt={photo.vehicleModel}
                    aspectClass="aspect-[16/10]"
                  />
                  {photo.featured && (
                    <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-md bg-black/75 text-amber-300 px-2 py-0.5 text-[10px] font-semibold backdrop-blur-sm">
                      <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                      {photo.featuredLabel || 'Zdjęcie tygodnia'}
                    </span>
                  )}
                </div>
                <div className="p-3.5">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {photo.vehicleModel}
                    {photo.fleetNumber ? ` #${photo.fleetNumber}` : ''}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                    {photo.mapName} · Linia {photo.line || '—'} ·{' '}
                    {formatAverageRating(photo.ratingSum, photo.ratingCount)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
