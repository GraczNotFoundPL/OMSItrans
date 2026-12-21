export interface CompressedImageBundle {
  fullBlob: Blob;
  thumbBlob: Blob;
  fullDataUrl: string;
  thumbDataUrl: string;
  previewUrl: string;
  width: number;
  height: number;
  fileSizeKb: number;
  thumbSizeKb: number;
  mimeType: string;
}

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

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Nie udało się zakodować obrazu.'));
    };
    reader.onerror = () => reject(new Error('Błąd odczytu skompresowanego obrazu.'));
    reader.readAsDataURL(blob);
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

  const fontSize = Math.max(12, Math.min(20, Math.round(width * 0.0135)));
  const margin = Math.max(12, Math.round(width * 0.018));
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
  const radius = Math.min(8, Math.round(boxHeight * 0.35));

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
  maxWidth: number,
  quality: number,
  watermarkText?: string
): Promise<{ blob: Blob; width: number; height: number; mimeType: string }> {
  const ratio = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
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
                reject(new Error('Kompresja obrazu nie powiodła się.'));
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

async function renderCapped(
  img: HTMLImageElement,
  widthSteps: number[],
  qualitySteps: number[],
  maxDataUrlLength: number,
  watermarkText?: string
): Promise<{ blob: Blob; dataUrl: string; width: number; height: number; mimeType: string }> {
  let last: { blob: Blob; dataUrl: string; width: number; height: number; mimeType: string } | null =
    null;

  for (const w of widthSteps) {
    for (const q of qualitySteps) {
      const rendered = await renderToBlob(img, w, q, watermarkText);
      const dataUrl = await blobToDataUrl(rendered.blob);
      last = { ...rendered, dataUrl };
      if (dataUrl.length <= maxDataUrlLength) {
        return last;
      }
    }
  }

  if (!last) {
    throw new Error('Kompresja obrazu nie powiodła się.');
  }
  return last;
}

export interface CompressOptions {
  watermarkText?: string;
}

export async function compressScreenshot(
  file: File,
  options?: CompressOptions
): Promise<CompressedImageBundle> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Wybierz plik graficzny (PNG, JPG lub WebP).');
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('Plik jest zbyt duży (maksymalnie 20 MB przed kompresją).');
  }

  const img = await loadImage(file);
  // Fit cleanly inside Firestore's free-tier 1 MiB document limit (no Storage upgrade required)
  const full = await renderCapped(
    img,
    [1280, 1120, 960, 800],
    [0.8, 0.72, 0.62, 0.52, 0.42],
    720000,
    options?.watermarkText
  );
  const thumb = await renderCapped(
    img,
    [520, 440, 360],
    [0.68, 0.58, 0.48, 0.38],
    85000
  );
  const previewUrl = URL.createObjectURL(full.blob);

  return {
    fullBlob: full.blob,
    thumbBlob: thumb.blob,
    fullDataUrl: full.dataUrl,
    thumbDataUrl: thumb.dataUrl,
    previewUrl,
    width: full.width,
    height: full.height,
    fileSizeKb: Math.max(1, Math.round(full.blob.size / 1024)),
    thumbSizeKb: Math.max(1, Math.round(thumb.blob.size / 1024)),
    mimeType: full.mimeType,
  };
}
