'use client';

/**
 * Prepares a local File (image or PDF) or remote URL into an uploadable AI scan payload.
 * Downscales oversized image files client-side so requests never hit API body limits,
 * while passing PDFs cleanly as `data:application/pdf;base64,...` and URLs directly for
 * server-side Admin Storage resolution.
 */
export async function prepareScanPayload(source: File | string): Promise<string> {
  if (typeof source === 'string') {
    return source;
  }

  const lowerName = (source.name || '').toLowerCase();
  const isPdf = source.type === 'application/pdf' || lowerName.endsWith('.pdf');

  const rawDataUri = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve((e.target?.result as string) || '');
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(source);
  });

  if (!rawDataUri) {
    throw new Error('Could not read the selected file.');
  }

  if (isPdf) {
    if (rawDataUri.startsWith('data:application/pdf;')) return rawDataUri;
    const base64Part = rawDataUri.split(',')[1] || '';
    return `data:application/pdf;base64,${base64Part}`;
  }

  // Downscale large camera/screenshot images (> 2 MB) to keep OCR crisp and under payload limits
  if (source.size > 2 * 1024 * 1024 && typeof document !== 'undefined') {
    try {
      const compressed = await new Promise<string>((resolve, reject) => {
        const img = new window.Image();
        img.onload = () => {
          const maxDim = 1800;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawDataUri);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.9));
        };
        img.onerror = () => reject(new Error('Failed to decode image for optimization.'));
        img.src = rawDataUri;
      });
      if (compressed) return compressed;
    } catch {
      return rawDataUri;
    }
  }

  return rawDataUri;
}

/** Extracts an actionable server error message from failed fetch responses. */
export async function readApiErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const json = await res.json();
    if (json?.error && typeof json.error === 'string') return json.error;
    if (json?.message && typeof json.message === 'string') return json.message;
  } catch {}
  return `${fallback} (HTTP ${res.status})`;
}

/** Converts DD/MM/YYYY or DD-MM-YYYY strings returned by OCR into YYYY-MM-DD for date inputs. */
export function normalizeIsoDate(raw?: string | null): string {
  const val = (raw || '').trim();
  if (!val) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
  const dmy = val.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  return val;
}

/**
 * Resizes image uploads with react-image-file-resizer while passing PDFs through untouched
 * so PDF receipts and ID documents do not hang or crash image resizing pipelines.
 */
export async function prepareFileWithResizer(
  file: File,
  resizer: { imageFileResizer: (...args: any[]) => void },
  maxSize = 1024
): Promise<{ blobOrFile: Blob | File; extension: 'pdf' | 'png' }> {
  const isPdf = file.type === 'application/pdf' || (file.name || '').toLowerCase().endsWith('.pdf');
  if (isPdf) {
    return { blobOrFile: file, extension: 'pdf' };
  }
  const blob = await new Promise<Blob>((resolve) => {
    resizer.imageFileResizer(file, maxSize, maxSize, 'PNG', 100, 0, (b: Blob) => resolve(b), 'blob');
  });
  return { blobOrFile: blob, extension: 'png' };
}
