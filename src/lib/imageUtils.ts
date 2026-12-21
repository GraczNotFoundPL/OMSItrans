export interface CompressedImageBundle {
  fullBlob: Blob;
  thumbBlob: Blob;
  previewUrl: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  fileSizeKb: number;
  thumbSizeKb: number;
  mimeType: string;
}

const CLOUDINARY_MAX_BYTES = 9.5 * 1024 * 1024; // stay safely under Cloudinary free tier 10 MB upload cap

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Nie udało się odczytać wybranego pliku graficznego.'));
    };
    img.src = url;
  });
}

function drawDiscreetWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  text: string
): void {
  const clean = text.trim();
  if (!clean) return;

  const fontSize = Math.max(13, Math.min(44, Math.round(width * 0.0125)));
  const margin = Math.max(12, Math.round(width * 0.016));
  const padX = Math.round(fontSize * 0.65);
  const padY = Math.round(fontSize * 0.38);

  ctx.save();
  ctx.font = `500 ${fontSize}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
  ctx.textBaseline = 'middle';
  const metrics = ctx.measureText(clean);
  const boxWidth = Math.ceil(metrics.width) + padX * 2;
  const boxHeight = fontSize + padY * 2;
  const x = width - boxWidth - margin;
  const y = height - boxHeight - margin;
  const radius = Math.min(10, Math.round(boxHeight * 0.35));

  ctx.fillStyle = 'rgba(11, 13, 17, 0.44)';
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + boxWidth - radius, y);
  ctx.quadraticCurveTo(x + boxWidth, y, x + boxWidth, y + radius);
  ctx.lineTo(x + boxWidth, y + boxHeight - radius);
  ctx.quadraticCurveTo(x + boxWidth, y + boxHeight, x + boxWidth - radius, y + boxHeight);
  ctx.lineTo(x + radius, y + boxHeight);
  ctx.quadraticCurveTo(x, y + boxHeight, x, y + boxHeight - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.fillText(clean, x + padX, y + boxHeight / 2 + 0.5);
  ctx.restore();
}

function renderToBlob(
  img: HTMLImageElement,
  maxWidth: number | null,
  quality: number,
  watermarkText?: string
): Promise<{ blob: Blob; width: number; height: number; mimeType: string }> {
  const ratio =
    maxWidth !== null && img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
  const width = Math.max(1, Math.round(img.naturalWidth * ratio));
  const height = Math.max(1, Math.round(img.naturalHeight * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return Promise.reject(new Error('Brak wsparcia Canvas 2D w przeglądarce.'));
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  if (watermarkText) {
    drawDiscreetWatermark(ctx, width, height, watermarkText);
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve({ blob, width, height, mimeType: blob.type || 'image/webp' });
        } else {
          canvas.toBlob(
            (fallbackBlob) => {
              if (!fallbackBlob) {
                reject(new Error('Konwersja obrazu do WebP nie powiodła się.'));
                return;
              }
              resolve({
                blob: fallbackBlob,
                width,
                height,
                mimeType: fallbackBlob.type || 'image/jpeg',
              });
            },
            'image/jpeg',
            quality
          );
        }
      },
      'image/webp',
      quality
    );
  });
}

async function encodeNativeResolutionWebP(
  img: HTMLImageElement,
  targetQuality: number,
  watermarkText?: string
): Promise<{ blob: Blob; width: number; height: number; mimeType: string }> {
  const clamped = Math.max(0.55, Math.min(0.95, targetQuality));
  const qualitySteps = Array.from(
    new Set([clamped, Math.min(clamped, 0.85), Math.min(clamped, 0.78), 0.7])
  ).sort((a, b) => b - a);
  let last: { blob: Blob; width: number; height: number; mimeType: string } | null = null;

  // Never alter resolution (e.g. 1920x1080 remains 1920x1080)
  for (const q of qualitySteps) {
    const rendered = await renderToBlob(img, null, q, watermarkText);
    last = rendered;
    if (rendered.blob.size <= CLOUDINARY_MAX_BYTES) {
      return rendered;
    }
  }

  if (!last) {
    throw new Error('Konwersja obrazu do WebP nie powiodła się.');
  }
  return last;
}

export interface CompressOptions {
  watermarkText?: string;
  quality?: number;
}

export async function compressScreenshot(
  file: File,
  options?: CompressOptions
): Promise<CompressedImageBundle> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Wybierz plik graficzny (PNG, JPG lub WebP).');
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('Plik jest zbyt duży (maksymalnie 25 MB przed konwersją).');
  }

  const targetQuality = options?.quality ?? 0.85;
  const img = await loadImage(file);
  const full =
    !options?.watermarkText &&
    file.type === 'image/webp' &&
    targetQuality >= 0.9 &&
    file.size <= CLOUDINARY_MAX_BYTES
      ? {
          blob: file,
          width: img.naturalWidth,
          height: img.naturalHeight,
          mimeType: 'image/webp',
        }
      : await encodeNativeResolutionWebP(img, targetQuality, options?.watermarkText);

  const thumb = await renderToBlob(img, 640, 0.78);
  const previewUrl = URL.createObjectURL(full.blob);

  return {
    fullBlob: full.blob,
    thumbBlob: thumb.blob,
    previewUrl,
    width: full.width,
    height: full.height,
    originalWidth: img.naturalWidth,
    originalHeight: img.naturalHeight,
    fileSizeKb: Math.max(1, Math.round(full.blob.size / 1024)),
    thumbSizeKb: Math.max(1, Math.round(thumb.blob.size / 1024)),
    mimeType: full.mimeType,
  };
}

export async function compressAvatar(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Wybierz plik graficzny (PNG, JPG lub WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Plik jest zbyt duży (maksymalnie 15 MB).');
  }

  const img = await loadImage(file);
  const size = 256;
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = Math.max(0, Math.floor((img.naturalWidth - side) / 2));
  const sy = Math.max(0, Math.floor((img.naturalHeight - side) / 2));

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Brak wsparcia Canvas 2D w przeglądarce.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          canvas.toBlob(
            (fallback) => {
              if (!fallback) {
                reject(new Error('Nie udało się przetworzyć zdjęcia profilowego.'));
                return;
              }
              resolve(fallback);
            },
            'image/jpeg',
            0.86
          );
        }
      },
      'image/webp',
      0.86
    );
  });
}
