import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { storage } from './firebase';
import { LIMITS } from './validation';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read media file.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Resizes and compresses an image file into a compact JPEG data URL.
 */
export async function compressImageToDataUrl(
  file: File,
  maxDimension = 960,
  quality = 0.72,
  maxChars: number = LIMITS.MEDIA_URL_MAX,
): Promise<string> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image.'));
      el.src = bitmapUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    let q = quality;
    let out = canvas.toDataURL('image/jpeg', q);
    while (out.length > maxChars && q > 0.3) {
      q -= 0.1;
      out = canvas.toDataURL('image/jpeg', q);
    }

    if (out.length > maxChars) {
      const shrink = Math.sqrt(maxChars / out.length) * 0.85;
      const sCanvas = document.createElement('canvas');
      sCanvas.width = Math.max(1, Math.round(canvas.width * shrink));
      sCanvas.height = Math.max(1, Math.round(canvas.height * shrink));
      const sCtx = sCanvas.getContext('2d');
      if (sCtx) {
        sCtx.drawImage(canvas, 0, 0, sCanvas.width, sCanvas.height);
        out = sCanvas.toDataURL('image/jpeg', 0.6);
      }
    }

    if (out.length > maxChars) {
      throw new Error('Image is still too large after compression. Try a smaller photo.');
    }
    return out;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export async function compressAvatar(file: File): Promise<string> {
  return compressImageToDataUrl(file, 320, 0.72, LIMITS.PHOTO_URL_MAX);
}

/**
 * Attempts upload to Firebase Storage first. If Storage rules are not yet enabled
 * on the project, gracefully falls back to a bounded inline data URL for photos
 * and voice notes so messaging works immediately.
 */
export async function uploadChatMedia(
  fileOrBlob: File | Blob,
  kind: 'image' | 'video' | 'voice' | 'audio' | 'document',
  storagePath: string,
  onProgress?: (percent: number) => void,
): Promise<string> {
  const tryStorageUpload = async (): Promise<string> => {
    const fileRef = ref(storage, storagePath);
    const task = uploadBytesResumable(fileRef, fileOrBlob, {
      contentType:
        fileOrBlob.type ||
        (kind === 'voice'
          ? 'audio/webm'
          : kind === 'audio'
            ? 'audio/mpeg'
            : kind === 'document'
              ? 'application/octet-stream'
              : undefined),
    });

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        task.cancel();
        reject(new Error('Storage upload timed out.'));
      }, 25000);

      task.on(
        'state_changed',
        (snap) => {
          if (snap.totalBytes > 0 && onProgress) {
            onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
          }
        },
        (err) => {
          clearTimeout(timeout);
          reject(err);
        },
        () => {
          clearTimeout(timeout);
          resolve();
        },
      );
    });

    return getDownloadURL(fileRef);
  };

  try {
    return await tryStorageUpload();
  } catch (storageError) {
    if (kind === 'image' && fileOrBlob instanceof File) {
      onProgress?.(100);
      return compressImageToDataUrl(fileOrBlob, 920, 0.7, LIMITS.MEDIA_URL_MAX);
    }
    if (kind === 'voice' || kind === 'audio') {
      const dataUrl = await blobToDataUrl(fileOrBlob);
      if (dataUrl.length <= LIMITS.MEDIA_URL_MAX) {
        onProgress?.(100);
        return dataUrl;
      }
      throw new Error(
        kind === 'audio'
          ? 'Audio file is larger than 400 KB inline limit. Enable Firebase Storage rules for larger audio files.'
          : 'Voice note is too large for inline backup. Enable Firebase Storage rules for longer recordings.',
      );
    }
    if (kind === 'document') {
      const dataUrl = await blobToDataUrl(fileOrBlob);
      if (dataUrl.length <= LIMITS.MEDIA_URL_MAX) {
        onProgress?.(100);
        return dataUrl;
      }
      throw new Error(
        'Document is larger than 400 KB inline limit. Enable Firebase Storage rules in your Firebase console for larger files.',
      );
    }
    if (kind === 'video') {
      const message =
        storageError instanceof Error ? storageError.message : 'Storage unavailable';
      throw new Error(
        `Video upload needs Firebase Storage enabled in your Firebase console (${message}).`,
      );
    }
    throw storageError;
  }
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}
