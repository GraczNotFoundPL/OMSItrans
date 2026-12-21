export interface CompressedImageBundle {
  fullBlob: Blob;
  thumbBlob: Blob;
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

function renderToBlob(
  img: HTMLImageElement,
  maxWidth: number,
  quality: number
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

export async function compressScreenshot(file: File): Promise<CompressedImageBundle> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Wybierz plik graficzny (PNG, JPG lub WebP).');
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('Plik jest zbyt duży (maksymalnie 20 MB przed kompresją).');
  }

  const img = await loadImage(file);
  const full = await renderToBlob(img, 1440, 0.82);
  const thumb = await renderToBlob(img, 560, 0.72);
  const previewUrl = URL.createObjectURL(full.blob);

  return {
    fullBlob: full.blob,
    thumbBlob: thumb.blob,
    previewUrl,
    width: full.width,
    height: full.height,
    fileSizeKb: Math.max(1, Math.round(full.blob.size / 1024)),
    thumbSizeKb: Math.max(1, Math.round(thumb.blob.size / 1024)),
    mimeType: full.mimeType,
  };
}
