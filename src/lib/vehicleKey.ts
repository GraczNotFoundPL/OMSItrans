import { PhotoRecord } from '../types';

function slugifyPart(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Generates a deterministic, URL-safe key identifying a specific vehicle
 * across multiple screenshots by fleet number / registration (or model if neither is set).
 */
export function getVehicleKey(photo: Pick<
  PhotoRecord,
  'vehicleBrand' | 'vehicleModel' | 'fleetNumber' | 'registration' | 'operator'
>): string {
  const brand = slugifyPart(photo.vehicleBrand) || 'pojazd';
  const fleet = slugifyPart(photo.fleetNumber);
  const reg = slugifyPart(photo.registration);
  const op = slugifyPart(photo.operator);
  const model = slugifyPart(photo.vehicleModel) || 'model';

  if (fleet) {
    return `${brand}-${op || 'op'}-nr-${fleet}`;
  }
  if (reg) {
    return `${brand}-rej-${reg}`;
  }
  return `${brand}-${model}-${op || 'op'}`;
}

export interface VehicleSummary {
  key: string;
  brand: string;
  model: string;
  category: PhotoRecord['category'];
  fleetNumber: string;
  registration: string;
  operator: string;
  count: number;
  ratingSum: number;
  ratingCount: number;
  maps: string[];
  lines: string[];
  liveries: string[];
  simulators: string[];
  latestPhoto: PhotoRecord;
  photos: PhotoRecord[];
}

export function groupPhotosByVehicle(photos: PhotoRecord[]): VehicleSummary[] {
  const map = new Map<string, VehicleSummary>();

  for (const photo of photos) {
    const key = getVehicleKey(photo);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        key,
        brand: photo.vehicleBrand,
        model: photo.vehicleModel,
        category: photo.category,
        fleetNumber: photo.fleetNumber,
        registration: photo.registration,
        operator: photo.operator,
        count: 1,
        ratingSum: photo.ratingSum,
        ratingCount: photo.ratingCount,
        maps: photo.mapName ? [photo.mapName] : [],
        lines: photo.line ? [photo.line] : [],
        liveries: photo.livery ? [photo.livery] : [],
        simulators: [photo.simulator],
        latestPhoto: photo,
        photos: [photo],
      });
    } else {
      existing.count += 1;
      existing.ratingSum += photo.ratingSum;
      existing.ratingCount += photo.ratingCount;
      existing.photos.push(photo);
      if (!existing.registration && photo.registration) existing.registration = photo.registration;
      if (!existing.fleetNumber && photo.fleetNumber) existing.fleetNumber = photo.fleetNumber;
      if (photo.mapName && !existing.maps.includes(photo.mapName)) existing.maps.push(photo.mapName);
      if (photo.line && !existing.lines.includes(photo.line)) existing.lines.push(photo.line);
      if (photo.livery && !existing.liveries.includes(photo.livery)) existing.liveries.push(photo.livery);
      if (!existing.simulators.includes(photo.simulator)) existing.simulators.push(photo.simulator);
      if (photo.photoDate > existing.latestPhoto.photoDate) {
        existing.latestPhoto = photo;
      }
    }
  }

  return Array.from(map.values()).sort(
    (a, b) =>
      b.count - a.count ||
      a.brand.localeCompare(b.brand, 'pl') ||
      a.fleetNumber.localeCompare(b.fleetNumber, 'pl', { numeric: true })
  );
}
