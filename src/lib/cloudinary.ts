export interface CloudinaryConfig {
  cloudName: string;
  uploadPreset: string;
}

/**
 * Public unsigned Cloudinary configuration (safe for client-side / GitHub Pages).
 * Never store API secrets here — only the public cloud name and an unsigned upload preset.
 */
export const CLOUDINARY_CONFIG: CloudinaryConfig = {
  cloudName: (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || 'tfj04lr7').trim(),
  uploadPreset: (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || 'OMSItrans').trim(),
};

export function isCloudinaryConfigured(): boolean {
  return Boolean(CLOUDINARY_CONFIG.cloudName && CLOUDINARY_CONFIG.uploadPreset);
}

export interface CloudinaryUploadResult {
  secureUrl: string;
  width: number;
  height: number;
  bytes: number;
  format: string;
}

export async function uploadBlobToCloudinary(
  blob: Blob,
  filename: string,
  folder = 'omsitrans'
): Promise<CloudinaryUploadResult> {
  if (!isCloudinaryConfigured()) {
    throw new Error(
      'CLOUDINARY_NOT_CONFIGURED: Cloudinary nie jest jeszcze skonfigurowany (brak cloudName lub unsigned uploadPreset).'
    );
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(
    CLOUDINARY_CONFIG.cloudName
  )}/image/upload`;

  const formData = new FormData();
  formData.append('file', blob, filename);
  formData.append('upload_preset', CLOUDINARY_CONFIG.uploadPreset);
  formData.append('folder', folder);

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      body: formData,
    });
  } catch {
    throw new Error('CLOUDINARY_ERROR: Brak połączenia z serwerem Cloudinary.');
  }

  const payload = (await response.json().catch(() => null)) as {
    secure_url?: unknown;
    width?: unknown;
    height?: unknown;
    bytes?: unknown;
    format?: unknown;
    error?: { message?: unknown };
  } | null;

  if (!response.ok || !payload || typeof payload.secure_url !== 'string') {
    const detail =
      typeof payload?.error?.message === 'string'
        ? payload.error.message
        : `HTTP ${response.status}`;
    throw new Error(`CLOUDINARY_ERROR: ${detail}`);
  }

  if (!payload.secure_url.startsWith('https://')) {
    throw new Error('CLOUDINARY_ERROR: Nieprawidłowy adres zwrócony przez Cloudinary.');
  }

  return {
    secureUrl: payload.secure_url,
    width: typeof payload.width === 'number' ? payload.width : 0,
    height: typeof payload.height === 'number' ? payload.height : 0,
    bytes: typeof payload.bytes === 'number' ? payload.bytes : blob.size,
    format: typeof payload.format === 'string' ? payload.format : 'webp',
  };
}
