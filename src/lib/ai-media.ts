import { getAdminServices } from '@/lib/firebase-admin-sdk';
import { extractStorageObjectPathFromUrl } from '@/lib/storage-path';

/**
 * Sniffs MIME type from binary magic bytes when Storage metadata or client headers report
 * generic `application/octet-stream` or empty MIME types.
 */
export function detectMimeTypeFromBuffer(buf: Buffer, fallbackMime?: string | null): string {
  if (buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return 'image/png';
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === 'GIF8') {
    return 'image/gif';
  }
  const cleanFallback = (fallbackMime || '').split(';')[0].trim().toLowerCase();
  if (
    cleanFallback &&
    cleanFallback !== 'application/octet-stream' &&
    cleanFallback !== 'binary/octet-stream'
  ) {
    return cleanFallback;
  }
  return 'image/jpeg';
}

/**
 * Normalizes a client-supplied `data:` URI or remote `http(s)://` URL into a valid
 * Gemini/Genkit `data:<mime>;base64,<encoded>` media URI supporting Images & PDFs.
 */
export async function resolveMediaDataUri(input: string): Promise<string> {
  const trimmed = (input || '').trim();
  if (!trimmed) {
    throw new Error('No image or PDF document was provided for scanning.');
  }

  // Case 1: Remote HTTPS/HTTP URL (e.g., existing Firebase Storage download URL)
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    const storagePath = extractStorageObjectPathFromUrl(trimmed);
    if (storagePath) {
      try {
        const { adminStorage } = getAdminServices();
        if (adminStorage) {
          const bucketName =
            process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'docuextract-q8vaa.firebasestorage.app';
          const file = adminStorage.bucket(bucketName).file(storagePath);
          const [exists] = await file.exists();
          if (exists) {
            const [meta] = await file.getMetadata().catch(() => [{} as any]);
            const [buf] = await file.download();
            const mime = detectMimeTypeFromBuffer(buf, meta?.contentType);
            return `data:${mime};base64,${buf.toString('base64')}`;
          }
        }
      } catch (storageErr) {
        console.warn('[resolveMediaDataUri] Admin Storage fetch fallback to HTTP:', storageErr);
      }
    }

    const res = await fetch(trimmed);
    if (!res.ok) {
      throw new Error(`Could not download attachment for scanning (HTTP ${res.status}).`);
    }
    const arrayBuffer = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuffer);
    if (buf.length === 0) {
      throw new Error('Downloaded attachment file is empty.');
    }
    const mime = detectMimeTypeFromBuffer(buf, res.headers.get('content-type'));
    return `data:${mime};base64,${buf.toString('base64')}`;
  }

  // Case 2: Data URI — validate & fix generic/missing MIME (e.g., `data:application/octet-stream;base64,...`)
  const dataMatch = trimmed.match(/^data:([^;,]*)(?:;charset=[^;,]*)?;base64,([\s\S]+)$/i);
  if (!dataMatch) {
    throw new Error('Unsupported document format. Please upload a PNG, JPG, WEBP, or PDF file.');
  }

  const declaredMime = (dataMatch[1] || '').trim().toLowerCase();
  const base64Body = dataMatch[2].replace(/\s+/g, '');
  if (!base64Body) {
    throw new Error('Uploaded document data is empty.');
  }

  const sampleBuf = Buffer.from(base64Body.slice(0, 64), 'base64');
  const resolvedMime = detectMimeTypeFromBuffer(sampleBuf, declaredMime);
  return `data:${resolvedMime};base64,${base64Body}`;
}
