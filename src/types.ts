export type VehicleCategory =
  | 'autobus'
  | 'przegubowy'
  | 'tramwaj'
  | 'trolejbus'
  | 'turystyczny'
  | 'zabytkowy';

export type SimulatorVersion = 'OMSI 2' | 'OpenOMSI';

export type NotificationType = 'comment' | 'rating' | 'reply';

export type ReportTargetType = 'photo' | 'comment';
export type ReportReason = 'spam' | 'copyright' | 'wrong_info' | 'other';
export type ReportStatus = 'open' | 'resolved' | 'dismissed';

export interface ReportRecord {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  photoId: string;
  photoTitle: string;
  commentText?: string;
  targetAuthorName: string;
  reason: ReportReason;
  details: string;
  reporterId: string;
  reporterName: string;
  status: ReportStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  spam: 'Niewłaściwa treść / spam',
  copyright: 'Naruszenie praw autorskich',
  wrong_info: 'Błędne dane pojazdu lub mapy',
  other: 'Inny powód',
};

export type AnnouncementTone = 'info' | 'warning' | 'success';

export interface AnnouncementRecord {
  id: string;
  title: string;
  body: string;
  tone: AnnouncementTone;
  pinned: boolean;
  authorId: string;
  authorName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SiteConfig {
  maintenanceEnabled: boolean;
  maintenanceTitle: string;
  maintenanceMessage: string;
  maintenanceUntil: string;
  updatedAt?: unknown;
  updatedBy?: string;
}

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  maintenanceEnabled: false,
  maintenanceTitle: 'Przerwa techniczna',
  maintenanceMessage: 'Trwają krótkie prace konserwacyjne nad OMSItrans. Wrócimy niebawem.',
  maintenanceUntil: '',
};

export type AppView =
  | 'gallery'
  | 'vehicles'
  | 'vehicle'
  | 'maps'
  | 'collections'
  | 'collection'
  | 'ranking'
  | 'upload'
  | 'profile'
  | 'photo'
  | 'admin'
  | 'register';

export interface CollectionRecord {
  id: string;
  title: string;
  description: string;
  coverUrl: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminEntry {
  uid: string;
  displayName: string;
  grantedBy: string;
  createdAt?: unknown;
}

export type RankColor = 'amber' | 'sky' | 'emerald' | 'rose' | 'violet' | 'slate';

export interface RankPreset {
  label: string;
  color: RankColor;
}

export const RANK_COLOR_LABELS: Record<RankColor, string> = {
  amber: 'Bursztynowy',
  sky: 'Niebieski',
  emerald: 'Szmaragdowy',
  rose: 'Czerwony',
  violet: 'Fioletowy',
  slate: 'Grafitowy',
};

export const RANK_COLOR_STYLES: Record<RankColor, string> = {
  amber: 'border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300',
  sky: 'border-sky-300 dark:border-sky-700/70 bg-sky-50 dark:bg-sky-500/15 text-sky-800 dark:text-sky-300',
  emerald: 'border-emerald-300 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300',
  rose: 'border-rose-300 dark:border-rose-700/70 bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300',
  violet: 'border-violet-300 dark:border-violet-700/70 bg-violet-50 dark:bg-violet-500/15 text-violet-800 dark:text-violet-300',
  slate: 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300',
};

export const RANK_PRESETS: RankPreset[] = [
  { label: 'Właściciel', color: 'amber' },
  { label: 'Administrator', color: 'rose' },
  { label: 'Moderator', color: 'violet' },
  { label: 'Redaktor', color: 'sky' },
  { label: 'Twórca dodatków', color: 'emerald' },
  { label: 'Fotograf', color: 'amber' },
  { label: 'Kierowca VIP', color: 'emerald' },
  { label: 'Zaufany użytkownik', color: 'sky' },
];

export type AuthProvider = 'google' | 'password';

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  bio: string;
  favoriteMap: string;
  favoriteVehicle: string;
  city?: string;
  role: 'user';
  authProvider?: AuthProvider;
  customRank?: string;
  rankColor?: RankColor;
  banned?: boolean;
  bannedUntil?: string;
  bannedUntilMs?: number;
  banReason?: string;
  photosCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PhotoRecord {
  id: string;
  authorId: string;
  authorName: string;
  imageUrl: string;
  thumbUrl: string;
  width: number;
  height: number;
  fileSizeKb: number;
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
  tags: string[];
  ratingSum: number;
  ratingCount: number;
  commentsCount: number;
  featured?: boolean;
  featuredLabel?: string;
  collectionIds?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
  isDemoShowcase?: boolean;
}

export interface CommentRecord {
  id: string;
  photoId: string;
  authorId: string;
  authorName: string;
  text: string;
  replyToId?: string;
  replyToAuthorId?: string;
  replyToAuthorName?: string;
  createdAt?: unknown;
}

export interface RatingRecord {
  photoId: string;
  userId: string;
  value: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationRecord {
  id: string;
  recipientId: string;
  actorId: string;
  actorName: string;
  photoId: string;
  photoTitle: string;
  type: NotificationType;
  message: string;
  read: boolean;
  createdAt?: unknown;
}

export const CATEGORY_LABELS: Record<VehicleCategory, string> = {
  autobus: 'Autobus',
  przegubowy: 'Przegubowy',
  tramwaj: 'Tramwaj',
  trolejbus: 'Trolejbus',
  turystyczny: 'Turystyczny',
  zabytkowy: 'Zabytkowy',
};

export const POPULAR_MAPS = [
  'Fikcyjna Warszawa',
  'Kraków MPK',
  'Projekt Szczecin',
  'Poznań',
  'Fikcyjny Szczecin',
  'Dolny Śląsk',
  'Warszawa Białołęka',
  'Golczewo',
  'Berlin X10',
  'Fikcyjne Pomorze',
];

export const POPULAR_BRANDS = [
  'Solaris',
  'Mercedes-Benz',
  'MAN',
  'Jelcz',
  'Ikarus',
  'Konstal',
  'Pesa',
  'Volvo',
  'Scania',
  'Autosan',
  'Neoplan',
  'Setra',
];
