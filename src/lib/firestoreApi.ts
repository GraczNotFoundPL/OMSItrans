import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { uploadBlobToCloudinary } from './cloudinary';
import { CompressedImageBundle } from './imageUtils';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  AdminEntry,
  AnnouncementRecord,
  AnnouncementTone,
  AuthProvider,
  CollectionRecord,
  CommentRecord,
  DEFAULT_SITE_CONFIG,
  NotificationRecord,
  PhotoRecord,
  RankColor,
  ReportReason,
  ReportRecord,
  ReportStatus,
  ReportTargetType,
  SimulatorVersion,
  SiteConfig,
  UserProfile,
  VehicleCategory,
} from '../types';
import { clampText, FIELD_LIMITS, isStoredDataUrl, makeSafeId, sanitizeTags } from './validation';

const PHOTOS_COL = 'photos';
const PHOTO_BLOBS_COL = 'photoBlobs';
const USERS_COL = 'users';
const ADMINS_COL = 'admins';
const REPORTS_COL = 'reports';
const SITE_CONFIG_COL = 'siteConfig';
const ANNOUNCEMENTS_COL = 'announcements';
const COLLECTIONS_COL = 'collections';

const fullImageCache = new Map<string, string>();

export async function fetchFullPhotoUrl(photo: PhotoRecord): Promise<string> {
  const cached = fullImageCache.get(photo.id);
  if (cached) return cached;
  if (!isStoredDataUrl(photo.imageUrl)) {
    return photo.imageUrl;
  }
  try {
    const snap = await getDoc(doc(db, PHOTO_BLOBS_COL, photo.id));
    if (snap.exists()) {
      const data = snap.data() as { fullDataUrl?: unknown };
      if (typeof data.fullDataUrl === 'string' && data.fullDataUrl.length > 0) {
        fullImageCache.set(photo.id, data.fullDataUrl);
        return data.fullDataUrl;
      }
    }
  } catch {
    // gracefully fall back to embedded thumbnail
  }
  return photo.imageUrl;
}

export const BOOTSTRAP_ADMIN_EMAIL = 'milosz.gaik0@gmail.com';

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email === BOOTSTRAP_ADMIN_EMAIL) return true;
  const path = `${ADMINS_COL}/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, ADMINS_COL, user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchAllUsers(maxItems = 100): Promise<UserProfile[]> {
  const path = USERS_COL;
  try {
    const q = query(collection(db, USERS_COL), where('role', '==', 'user'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAdminEntries(maxItems = 50): Promise<AdminEntry[]> {
  const path = ADMINS_COL;
  try {
    const q = query(collection(db, ADMINS_COL), limit(Math.min(maxItems, 100)));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AdminEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function grantAdminRole(
  actor: User,
  targetUid: string,
  targetDisplayName: string
): Promise<AdminEntry> {
  const path = `${ADMINS_COL}/${targetUid}`;
  const entry: AdminEntry = {
    uid: targetUid,
    displayName: clampText(targetDisplayName || 'Administrator', FIELD_LIMITS.displayName),
    grantedBy: actor.uid,
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, ADMINS_COL, targetUid), entry);
    return { ...entry, createdAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function revokeAdminRole(targetUid: string): Promise<void> {
  const path = `${ADMINS_COL}/${targetUid}`;
  try {
    await deleteDoc(doc(db, ADMINS_COL, targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function setUserRank(
  targetUid: string,
  customRank: string,
  rankColor: RankColor
): Promise<{ customRank: string; rankColor: RankColor }> {
  const path = `${USERS_COL}/${targetUid}`;
  const cleanRank = clampText(customRank, 40);
  try {
    await updateDoc(doc(db, USERS_COL, targetUid), {
      customRank: cleanRank,
      rankColor,
      updatedAt: serverTimestamp(),
    });
    return { customRank: cleanRank, rankColor };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setUserBanStatus(
  targetUid: string,
  input: {
    banned: boolean;
    bannedUntil: string;
    bannedUntilMs: number;
    banReason: string;
  }
): Promise<{
  banned: boolean;
  bannedUntil: string;
  bannedUntilMs: number;
  banReason: string;
}> {
  const path = `${USERS_COL}/${targetUid}`;
  const cleanUntil = input.banned ? clampText(input.bannedUntil, 40) : '';
  const cleanMs = input.banned && input.bannedUntilMs > 0 ? input.bannedUntilMs : 0;
  const cleanReason = input.banned ? clampText(input.banReason, 240) : '';
  try {
    await updateDoc(doc(db, USERS_COL, targetUid), {
      banned: input.banned,
      bannedUntil: cleanUntil,
      bannedUntilMs: cleanMs,
      banReason: cleanReason,
      updatedAt: serverTimestamp(),
    });
    return {
      banned: input.banned,
      bannedUntil: cleanUntil,
      bannedUntilMs: cleanMs,
      banReason: cleanReason,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

const PENDING_PROFILE_KEY = 'omsitrans-pending-profile';

export interface PendingRegistrationProfile {
  uid: string;
  displayName: string;
  city: string;
  favoriteMap: string;
  favoriteVehicle: string;
  bio: string;
}

export function savePendingRegistrationProfile(data: PendingRegistrationProfile): void {
  try {
    localStorage.setItem(PENDING_PROFILE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

function readPendingRegistrationProfile(uid: string): PendingRegistrationProfile | null {
  try {
    const raw = localStorage.getItem(PENDING_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingRegistrationProfile>;
    if (parsed.uid !== uid) return null;
    return {
      uid,
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : '',
      city: typeof parsed.city === 'string' ? parsed.city : '',
      favoriteMap: typeof parsed.favoriteMap === 'string' ? parsed.favoriteMap : '',
      favoriteVehicle: typeof parsed.favoriteVehicle === 'string' ? parsed.favoriteVehicle : '',
      bio: typeof parsed.bio === 'string' ? parsed.bio : '',
    };
  } catch {
    return null;
  }
}

function clearPendingRegistrationProfile(uid: string): void {
  try {
    const pending = readPendingRegistrationProfile(uid);
    if (pending) localStorage.removeItem(PENDING_PROFILE_KEY);
  } catch {
    // ignore storage errors
  }
}

function detectAuthProvider(user: User): AuthProvider {
  if (user.providerData.some((p) => p.providerId === 'google.com')) {
    return 'google';
  }
  return 'password';
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `${USERS_COL}/${user.uid}`;
  const authProvider = detectAuthProvider(user);
  try {
    const snap = await getDoc(doc(db, USERS_COL, user.uid));
    if (snap.exists()) {
      clearPendingRegistrationProfile(user.uid);
      const existingData = snap.data() as UserProfile;
      if (!existingData.authProvider && user.emailVerified) {
        try {
          await updateDoc(doc(db, USERS_COL, user.uid), {
            authProvider,
            updatedAt: serverTimestamp(),
          });
          return { ...existingData, authProvider };
        } catch {
          return existingData;
        }
      }
      return existingData;
    }
    const pending = readPendingRegistrationProfile(user.uid);
    const newProfile: UserProfile = {
      uid: user.uid,
      displayName:
        clampText(pending?.displayName || user.displayName || 'Kierowca OMSI', FIELD_LIMITS.displayName) ||
        'Kierowca OMSI',
      photoURL: clampText(user.photoURL || '', 500),
      bio: clampText(pending?.bio || '', FIELD_LIMITS.bio),
      city: clampText(pending?.city || '', FIELD_LIMITS.city),
      favoriteMap: clampText(pending?.favoriteMap || '', FIELD_LIMITS.favoriteMap),
      favoriteVehicle: clampText(pending?.favoriteVehicle || '', FIELD_LIMITS.favoriteVehicle),
      role: 'user',
      authProvider,
      photosCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (!user.emailVerified) {
      return { ...newProfile, createdAt: new Date(), updatedAt: new Date() };
    }
    await setDoc(doc(db, USERS_COL, user.uid), newProfile);
    clearPendingRegistrationProfile(user.uid);
    return { ...newProfile, createdAt: new Date(), updatedAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  if (!uid || uid === 'showcase_archive') return null;
  const path = `${USERS_COL}/${uid}`;
  try {
    const snap = await getDoc(doc(db, USERS_COL, uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    displayName: string;
    city: string;
    bio: string;
    favoriteMap: string;
    favoriteVehicle: string;
    photoURL?: string;
  }
): Promise<void> {
  const path = `${USERS_COL}/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      displayName: clampText(updates.displayName, FIELD_LIMITS.displayName) || 'Kierowca OMSI',
      city: clampText(updates.city, FIELD_LIMITS.city),
      bio: clampText(updates.bio, FIELD_LIMITS.bio),
      favoriteMap: clampText(updates.favoriteMap, FIELD_LIMITS.favoriteMap),
      favoriteVehicle: clampText(updates.favoriteVehicle, FIELD_LIMITS.favoriteVehicle),
      updatedAt: serverTimestamp(),
    };
    if (typeof updates.photoURL === 'string') {
      payload.photoURL = clampText(updates.photoURL, 500);
    }
    await updateDoc(doc(db, USERS_COL, uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchCommunityPhotos(maxItems = 80): Promise<PhotoRecord[]> {
  const path = PHOTOS_COL;
  try {
    const q = query(
      collection(db, PHOTOS_COL),
      orderBy('createdAt', 'desc'),
      limit(Math.min(maxItems, 100))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as PhotoRecord), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPhotoById(photoId: string): Promise<PhotoRecord | null> {
  if (!photoId) return null;
  const path = `${PHOTOS_COL}/${photoId}`;
  try {
    const snap = await getDoc(doc(db, PHOTOS_COL, photoId));
    return snap.exists() ? ({ ...(snap.data() as PhotoRecord), id: snap.id }) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface UploadPhotoInput {
  bundle: CompressedImageBundle | null;
  externalImageUrl: string;
  vehicleBrand: string;
  vehicleModel: string;
  category: VehicleCategory;
  fleetNumber: string;
  registration: string;
  operator: string;
  line: string;
  mapName: string;
  location: string;
  simulator: SimulatorVersion;
  livery: string;
  description: string;
  photoDate: string;
  tagsRaw: string;
}

export async function uploadScreenshotAndCreateDoc(
  user: User,
  authorName: string,
  input: UploadPhotoInput
): Promise<PhotoRecord> {
  // Make sure Firebase Auth email verification state and ID token are fresh
  if (!user.emailVerified) {
    await user.reload().catch(() => {});
    if (!user.emailVerified) {
      throw new Error('EMAIL_NOT_VERIFIED: Potwierdź swój adres e-mail przed dodaniem screena.');
    }
  }
  await user.getIdToken(true).catch(() => {});
  await ensureUserProfile(user);

  const photoId = makeSafeId('shot');
  let imageUrl = clampText(input.externalImageUrl.trim(), FIELD_LIMITS.imageUrl);
  let thumbUrl = imageUrl;
  let width = 1280;
  let height = 720;
  let fileSizeKb = 0;

  if (input.bundle) {
    const ext = input.bundle.mimeType.includes('webp') ? 'webp' : 'jpg';
    const [fullUploaded, thumbUploaded] = await Promise.all([
      uploadBlobToCloudinary(input.bundle.fullBlob, `${photoId}.${ext}`, 'omsitrans/photos'),
      uploadBlobToCloudinary(input.bundle.thumbBlob, `${photoId}_thumb.webp`, 'omsitrans/thumbs'),
    ]);
    imageUrl = fullUploaded.secureUrl;
    thumbUrl = thumbUploaded.secureUrl;
    width = input.bundle.width || fullUploaded.width;
    height = input.bundle.height || fullUploaded.height;
    fileSizeKb = Math.max(1, Math.round(fullUploaded.bytes / 1024));
  }

  const record: PhotoRecord = {
    id: photoId,
    authorId: user.uid,
    authorName: clampText(authorName || user.displayName || 'Kierowca OMSI', FIELD_LIMITS.displayName),
    imageUrl,
    thumbUrl,
    width,
    height,
    fileSizeKb,
    vehicleBrand: clampText(input.vehicleBrand, FIELD_LIMITS.vehicleBrand),
    vehicleModel: clampText(input.vehicleModel, FIELD_LIMITS.vehicleModel),
    category: input.category,
    fleetNumber: clampText(input.fleetNumber, FIELD_LIMITS.fleetNumber),
    registration: clampText(input.registration.toUpperCase(), FIELD_LIMITS.registration),
    operator: clampText(input.operator, FIELD_LIMITS.operator),
    line: clampText(input.line, FIELD_LIMITS.line),
    mapName: clampText(input.mapName, FIELD_LIMITS.mapName),
    location: clampText(input.location, FIELD_LIMITS.location),
    simulator: input.simulator,
    livery: clampText(input.livery, FIELD_LIMITS.livery),
    description: clampText(input.description, FIELD_LIMITS.description),
    photoDate: clampText(input.photoDate || new Date().toISOString().slice(0, 10), FIELD_LIMITS.photoDate),
    tags: sanitizeTags(input.tagsRaw),
    ratingSum: 0,
    ratingCount: 0,
    commentsCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const path = `${PHOTOS_COL}/${photoId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, PHOTOS_COL, photoId), record);
    batch.update(doc(db, USERS_COL, user.uid), {
      photosCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { ...record, createdAt: new Date(), updatedAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updatePhotoMetadata(
  photoId: string,
  updates: Pick<
    PhotoRecord,
    | 'vehicleBrand'
    | 'vehicleModel'
    | 'category'
    | 'fleetNumber'
    | 'registration'
    | 'operator'
    | 'line'
    | 'mapName'
    | 'location'
    | 'simulator'
    | 'livery'
    | 'description'
    | 'photoDate'
    | 'tags'
  >
): Promise<void> {
  const path = `${PHOTOS_COL}/${photoId}`;
  try {
    await updateDoc(doc(db, PHOTOS_COL, photoId), {
      vehicleBrand: clampText(updates.vehicleBrand, FIELD_LIMITS.vehicleBrand),
      vehicleModel: clampText(updates.vehicleModel, FIELD_LIMITS.vehicleModel),
      category: updates.category,
      fleetNumber: clampText(updates.fleetNumber, FIELD_LIMITS.fleetNumber),
      registration: clampText(updates.registration.toUpperCase(), FIELD_LIMITS.registration),
      operator: clampText(updates.operator, FIELD_LIMITS.operator),
      line: clampText(updates.line, FIELD_LIMITS.line),
      mapName: clampText(updates.mapName, FIELD_LIMITS.mapName),
      location: clampText(updates.location, FIELD_LIMITS.location),
      simulator: updates.simulator,
      livery: clampText(updates.livery, FIELD_LIMITS.livery),
      description: clampText(updates.description, FIELD_LIMITS.description),
      photoDate: clampText(updates.photoDate, FIELD_LIMITS.photoDate),
      tags: updates.tags.slice(0, FIELD_LIMITS.maxTags),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePhotoRecord(photo: PhotoRecord): Promise<void> {
  const path = `${PHOTOS_COL}/${photo.id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, PHOTOS_COL, photo.id));
    if (isStoredDataUrl(photo.imageUrl)) {
      batch.delete(doc(db, PHOTO_BLOBS_COL, photo.id));
    }
    if (photo.authorId) {
      batch.update(doc(db, USERS_COL, photo.authorId), {
        photosCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    fullImageCache.delete(photo.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserRating(photoId: string, uid: string): Promise<number | null> {
  const path = `${PHOTOS_COL}/${photoId}/ratings/${uid}`;
  try {
    const snap = await getDoc(doc(db, PHOTOS_COL, photoId, 'ratings', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return typeof data.value === 'number' ? data.value : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function submitPhotoRating(
  photo: PhotoRecord,
  user: User,
  actorName: string,
  newValue: number,
  previousValue: number | null
): Promise<{ ratingSum: number; ratingCount: number }> {
  const intVal = Math.max(1, Math.min(5, Math.round(newValue)));
  const path = `${PHOTOS_COL}/${photo.id}/ratings/${user.uid}`;
  try {
    const batch = writeBatch(db);
    const ratingRef = doc(db, PHOTOS_COL, photo.id, 'ratings', user.uid);
    const photoRef = doc(db, PHOTOS_COL, photo.id);

    if (previousValue === null) {
      batch.set(ratingRef, {
        photoId: photo.id,
        userId: user.uid,
        value: intVal,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(photoRef, {
        ratingSum: increment(intVal),
        ratingCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    } else {
      const delta = intVal - previousValue;
      batch.update(ratingRef, {
        value: intVal,
        updatedAt: serverTimestamp(),
      });
      batch.update(photoRef, {
        ratingSum: increment(delta),
        ratingCount: increment(0),
        updatedAt: serverTimestamp(),
      });
    }

    if (photo.authorId !== user.uid && previousValue === null) {
      const notifId = makeSafeId('ntf');
      const notifRef = doc(db, USERS_COL, photo.authorId, 'notifications', notifId);
      const photoTitle = clampText(
        `${photo.vehicleModel}${photo.fleetNumber ? ` #${photo.fleetNumber}` : ''}`,
        FIELD_LIMITS.photoTitle
      );
      batch.set(notifRef, {
        id: notifId,
        recipientId: photo.authorId,
        actorId: user.uid,
        actorName: clampText(actorName || 'Użytkownik', FIELD_LIMITS.displayName),
        photoId: photo.id,
        photoTitle,
        type: 'rating',
        message: clampText(
          `${actorName || 'Użytkownik'} ocenił(a) Twoje zdjęcie na ${intVal}/5.`,
          FIELD_LIMITS.notificationMessage
        ),
        read: false,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return {
      ratingSum:
        previousValue === null ? photo.ratingSum + intVal : photo.ratingSum + (intVal - previousValue),
      ratingCount: previousValue === null ? photo.ratingCount + 1 : photo.ratingCount,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribePhotoComments(
  photoId: string,
  onData: (comments: CommentRecord[]) => void
): () => void {
  const path = `${PHOTOS_COL}/${photoId}/comments`;
  const q = query(
    collection(db, PHOTOS_COL, photoId, 'comments'),
    where('photoId', '==', photoId),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => ({ ...(d.data() as CommentRecord), id: d.id })));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export interface CommentReplyTarget {
  id: string;
  authorId: string;
  authorName: string;
}

export async function addPhotoComment(
  photo: PhotoRecord,
  user: User,
  authorName: string,
  rawText: string,
  replyTarget?: CommentReplyTarget | null
): Promise<void> {
  const text = clampText(rawText, FIELD_LIMITS.commentText);
  if (!text) return;

  const commentId = makeSafeId('cmt');
  const path = `${PHOTOS_COL}/${photo.id}/comments/${commentId}`;
  const cleanAuthor = clampText(authorName || user.displayName || 'Użytkownik', FIELD_LIMITS.displayName);
  const photoTitle = clampText(
    `${photo.vehicleModel}${photo.fleetNumber ? ` #${photo.fleetNumber}` : ''}`,
    FIELD_LIMITS.photoTitle
  );
  const snippet = `${text.slice(0, 120)}${text.length > 120 ? '…' : ''}`;

  try {
    const batch = writeBatch(db);
    const commentPayload: Record<string, unknown> = {
      id: commentId,
      photoId: photo.id,
      authorId: user.uid,
      authorName: cleanAuthor,
      text,
      createdAt: serverTimestamp(),
    };
    if (replyTarget) {
      commentPayload.replyToId = replyTarget.id;
      commentPayload.replyToAuthorId = replyTarget.authorId;
      commentPayload.replyToAuthorName = clampText(
        replyTarget.authorName || 'Użytkownik',
        FIELD_LIMITS.displayName
      );
    }

    batch.set(doc(db, PHOTOS_COL, photo.id, 'comments', commentId), commentPayload);
    batch.update(doc(db, PHOTOS_COL, photo.id), {
      commentsCount: increment(1),
      updatedAt: serverTimestamp(),
    });

    if (replyTarget && replyTarget.authorId !== user.uid) {
      const replyNotifId = makeSafeId('ntf');
      batch.set(doc(db, USERS_COL, replyTarget.authorId, 'notifications', replyNotifId), {
        id: replyNotifId,
        recipientId: replyTarget.authorId,
        actorId: user.uid,
        actorName: cleanAuthor,
        photoId: photo.id,
        photoTitle,
        type: 'reply',
        message: clampText(
          `${cleanAuthor} odpowiedział(a) na Twój komentarz: „${snippet}”`,
          FIELD_LIMITS.notificationMessage
        ),
        read: false,
        createdAt: serverTimestamp(),
      });
    }

    const shouldNotifyPhotoAuthor =
      photo.authorId !== user.uid && (!replyTarget || replyTarget.authorId !== photo.authorId);

    if (shouldNotifyPhotoAuthor) {
      const notifId = makeSafeId('ntf');
      batch.set(doc(db, USERS_COL, photo.authorId, 'notifications', notifId), {
        id: notifId,
        recipientId: photo.authorId,
        actorId: user.uid,
        actorName: cleanAuthor,
        photoId: photo.id,
        photoTitle,
        type: 'comment',
        message: clampText(
          `${cleanAuthor} skomentował(a): „${snippet}”`,
          FIELD_LIMITS.notificationMessage
        ),
        read: false,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePhotoComment(photoId: string, commentId: string): Promise<void> {
  const path = `${PHOTOS_COL}/${photoId}/comments/${commentId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, PHOTOS_COL, photoId, 'comments', commentId));
    batch.update(doc(db, PHOTOS_COL, photoId), {
      commentsCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeUserNotifications(
  uid: string,
  onData: (items: NotificationRecord[]) => void
): () => void {
  const path = `${USERS_COL}/${uid}/notifications`;
  const q = query(
    collection(db, USERS_COL, uid, 'notifications'),
    where('recipientId', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(30)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => ({ ...(d.data() as NotificationRecord), id: d.id })));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
  const path = `${USERS_COL}/${uid}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, USERS_COL, uid, 'notifications', notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(uid: string, ids: string[]): Promise<void> {
  if (!ids.length) return;
  const path = `${USERS_COL}/${uid}/notifications`;
  try {
    const batch = writeBatch(db);
    for (const id of ids.slice(0, 30)) {
      batch.update(doc(db, USERS_COL, uid, 'notifications', id), { read: true });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNotification(uid: string, notificationId: string): Promise<void> {
  const path = `${USERS_COL}/${uid}/notifications/${notificationId}`;
  try {
    await deleteDoc(doc(db, USERS_COL, uid, 'notifications', notificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface SubmitReportInput {
  targetType: ReportTargetType;
  targetId: string;
  photoId: string;
  photoTitle: string;
  commentText?: string;
  targetAuthorName: string;
  reason: ReportReason;
  details: string;
}

export async function submitReport(
  user: User,
  reporterName: string,
  input: SubmitReportInput
): Promise<ReportRecord> {
  if (!user.emailVerified) {
    await user.reload().catch(() => {});
    if (!user.emailVerified) {
      throw new Error('EMAIL_NOT_VERIFIED: Potwierdź e-mail, aby wysłać zgłoszenie.');
    }
  }
  await user.getIdToken(false).catch(() => {});

  const reportId = makeSafeId('rpt');
  const payload: ReportRecord = {
    id: reportId,
    targetType: input.targetType,
    targetId: input.targetId,
    photoId: input.photoId,
    photoTitle: clampText(input.photoTitle || 'Zdjęcie', FIELD_LIMITS.photoTitle),
    targetAuthorName: clampText(input.targetAuthorName || 'Użytkownik', FIELD_LIMITS.displayName),
    reason: input.reason,
    details: clampText(input.details, 500),
    reporterId: user.uid,
    reporterName: clampText(reporterName || user.displayName || 'Użytkownik', FIELD_LIMITS.displayName),
    status: 'open',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.targetType === 'comment' && input.commentText) {
    payload.commentText = clampText(input.commentText, 300);
  }

  const path = `${REPORTS_COL}/${reportId}`;
  try {
    await setDoc(doc(db, REPORTS_COL, reportId), payload);
    return { ...payload, createdAt: new Date(), updatedAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchReports(maxItems = 80): Promise<ReportRecord[]> {
  const path = REPORTS_COL;
  try {
    const q = query(
      collection(db, REPORTS_COL),
      orderBy('createdAt', 'desc'),
      limit(Math.min(maxItems, 100))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as ReportRecord), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateReportStatus(reportId: string, status: ReportStatus): Promise<void> {
  const path = `${REPORTS_COL}/${reportId}`;
  try {
    await updateDoc(doc(db, REPORTS_COL, reportId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteReport(reportId: string): Promise<void> {
  const path = `${REPORTS_COL}/${reportId}`;
  try {
    await deleteDoc(doc(db, REPORTS_COL, reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeSiteConfig(onData: (config: SiteConfig) => void): () => void {
  return onSnapshot(
    doc(db, SITE_CONFIG_COL, 'global'),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_SITE_CONFIG);
        return;
      }
      const data = snap.data() as Partial<SiteConfig>;
      onData({
        maintenanceEnabled: Boolean(data.maintenanceEnabled),
        maintenanceTitle:
          typeof data.maintenanceTitle === 'string' && data.maintenanceTitle.trim()
            ? data.maintenanceTitle
            : DEFAULT_SITE_CONFIG.maintenanceTitle,
        maintenanceMessage:
          typeof data.maintenanceMessage === 'string'
            ? data.maintenanceMessage
            : DEFAULT_SITE_CONFIG.maintenanceMessage,
        maintenanceUntil: typeof data.maintenanceUntil === 'string' ? data.maintenanceUntil : '',
        updatedAt: data.updatedAt,
        updatedBy: data.updatedBy,
      });
    },
    () => {
      // Fail open if config doc cannot be read
      onData(DEFAULT_SITE_CONFIG);
    }
  );
}

export async function saveSiteConfig(
  user: User,
  config: Pick<SiteConfig, 'maintenanceEnabled' | 'maintenanceTitle' | 'maintenanceMessage' | 'maintenanceUntil'>
): Promise<void> {
  const path = `${SITE_CONFIG_COL}/global`;
  const payload = {
    maintenanceEnabled: Boolean(config.maintenanceEnabled),
    maintenanceTitle: clampText(config.maintenanceTitle, 120) || DEFAULT_SITE_CONFIG.maintenanceTitle,
    maintenanceMessage: clampText(config.maintenanceMessage, 600),
    maintenanceUntil: clampText(config.maintenanceUntil, 100),
    updatedAt: serverTimestamp(),
    updatedBy: user.uid,
  };
  try {
    await setDoc(doc(db, SITE_CONFIG_COL, 'global'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeAnnouncements(
  onData: (items: AnnouncementRecord[]) => void,
  maxItems = 20
): () => void {
  const q = query(
    collection(db, ANNOUNCEMENTS_COL),
    orderBy('createdAt', 'desc'),
    limit(Math.min(maxItems, 30))
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as AnnouncementRecord), id: d.id })));
    },
    () => {
      onData([]);
    }
  );
}

export async function createAnnouncement(
  user: User,
  authorName: string,
  input: {
    title: string;
    body: string;
    tone: AnnouncementTone;
    pinned: boolean;
  }
): Promise<AnnouncementRecord> {
  const id = makeSafeId('ann');
  const path = `${ANNOUNCEMENTS_COL}/${id}`;
  const payload: AnnouncementRecord = {
    id,
    title: clampText(input.title, 120),
    body: clampText(input.body, 1000),
    tone: input.tone,
    pinned: Boolean(input.pinned),
    authorId: user.uid,
    authorName: clampText(authorName || user.displayName || 'Administrator', FIELD_LIMITS.displayName),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, ANNOUNCEMENTS_COL, id), payload);
    return { ...payload, createdAt: new Date(), updatedAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleAnnouncementPin(id: string, pinned: boolean): Promise<void> {
  const path = `${ANNOUNCEMENTS_COL}/${id}`;
  try {
    await updateDoc(doc(db, ANNOUNCEMENTS_COL, id), {
      pinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAnnouncement(id: string): Promise<void> {
  const path = `${ANNOUNCEMENTS_COL}/${id}`;
  try {
    await deleteDoc(doc(db, ANNOUNCEMENTS_COL, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function setPhotoFeatured(
  photoId: string,
  featured: boolean,
  featuredLabel = 'Zdjęcie tygodnia'
): Promise<{ featured: boolean; featuredLabel: string }> {
  const path = `${PHOTOS_COL}/${photoId}`;
  const cleanLabel = featured ? clampText(featuredLabel || 'Zdjęcie tygodnia', 40) : '';
  try {
    await updateDoc(doc(db, PHOTOS_COL, photoId), {
      featured,
      featuredLabel: cleanLabel,
      updatedAt: serverTimestamp(),
    });
    return { featured, featuredLabel: cleanLabel };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setPhotoCollections(
  photoId: string,
  collectionIds: string[]
): Promise<string[]> {
  const path = `${PHOTOS_COL}/${photoId}`;
  const cleanIds = Array.from(new Set(collectionIds.filter(Boolean))).slice(0, 12);
  try {
    await updateDoc(doc(db, PHOTOS_COL, photoId), {
      collectionIds: cleanIds,
      updatedAt: serverTimestamp(),
    });
    return cleanIds;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeCollections(
  onData: (items: CollectionRecord[]) => void,
  maxItems = 40
): () => void {
  const q = query(
    collection(db, COLLECTIONS_COL),
    orderBy('createdAt', 'desc'),
    limit(Math.min(maxItems, 50))
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as CollectionRecord), id: d.id })));
    },
    () => {
      onData([]);
    }
  );
}

export async function createCollection(
  user: User,
  input: { title: string; description: string; coverUrl?: string }
): Promise<CollectionRecord> {
  const id = makeSafeId('col');
  const path = `${COLLECTIONS_COL}/${id}`;
  const payload: CollectionRecord = {
    id,
    title: clampText(input.title, 80),
    description: clampText(input.description, 400),
    coverUrl: clampText(input.coverUrl || '', 500),
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, COLLECTIONS_COL, id), payload);
    return { ...payload, createdAt: new Date(), updatedAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCollection(
  id: string,
  input: { title: string; description: string; coverUrl?: string }
): Promise<void> {
  const path = `${COLLECTIONS_COL}/${id}`;
  try {
    await updateDoc(doc(db, COLLECTIONS_COL, id), {
      title: clampText(input.title, 80),
      description: clampText(input.description, 400),
      coverUrl: clampText(input.coverUrl || '', 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCollection(id: string): Promise<void> {
  const path = `${COLLECTIONS_COL}/${id}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS_COL, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
