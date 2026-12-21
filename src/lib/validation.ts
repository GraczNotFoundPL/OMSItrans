export const FIELD_LIMITS = {
  id: 128,
  displayName: 60,
  bio: 300,
  city: 60,
  favoriteMap: 80,
  favoriteVehicle: 80,
  imageUrl: 600,
  vehicleBrand: 40,
  vehicleModel: 80,
  fleetNumber: 20,
  registration: 20,
  operator: 80,
  line: 20,
  mapName: 80,
  location: 120,
  livery: 80,
  description: 1000,
  photoDate: 30,
  commentText: 1000,
  notificationMessage: 240,
  photoTitle: 120,
  maxTags: 8,
  tagLength: 32,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;

export function clampText(input: string, maxLength: number): string {
  return input.trim().slice(0, maxLength);
}

export function isValidImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > FIELD_LIMITS.imageUrl) return false;
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('/src/assets/images/')
  );
}

export function isStoredDataUrl(url: string): boolean {
  return url.startsWith('data:image/webp;base64,') || url.startsWith('data:image/jpeg;base64,');
}

export function sanitizeTags(raw: string): string[] {
  return raw
    .split(/[,#]+/)
    .map((t) => t.trim().slice(0, FIELD_LIMITS.tagLength))
    .filter((t) => t.length >= 1)
    .slice(0, FIELD_LIMITS.maxTags);
}

export function makeSafeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  const raw = `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
  return raw.slice(0, FIELD_LIMITS.id);
}

export function formatAverageRating(sum: number, count: number): string {
  if (!count || count <= 0) return '—';
  return (sum / count).toFixed(2).replace('.', ',');
}

export function formatPolishDate(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('pl-PL', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    }
    return value;
  }
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    const fn = (value as { toDate?: () => Date }).toDate;
    if (typeof fn === 'function') {
      return fn().toLocaleDateString('pl-PL', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  }
  return '';
}

export function formatRelativeTime(value: unknown): string {
  if (!value || typeof value !== 'object' || !('toDate' in value)) return 'teraz';
  const fn = (value as { toDate?: () => Date }).toDate;
  if (typeof fn !== 'function') return 'teraz';
  const diffSec = Math.max(0, Math.floor((Date.now() - fn().getTime()) / 1000));
  if (diffSec < 60) return 'przed chwilą';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min temu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} godz. temu`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay} dni temu`;
  return fn().toLocaleDateString('pl-PL');
}
