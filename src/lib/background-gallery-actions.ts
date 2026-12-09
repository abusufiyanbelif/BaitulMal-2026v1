'use server';

import { FieldValue } from 'firebase-admin/firestore';
import { getAdminServices } from '@/lib/firebase-admin-sdk';
import {
  buildPurposeBackgroundUploadNames,
  normalizePurposeFolderName,
} from '@/lib/storage-path';
import type { PurposeBackground } from '@/lib/types';

export interface ServerUploadPurposeBackgroundResponse {
  success: boolean;
  errorCode?: 'admin_unavailable' | 'invalid_input' | 'upload_failed';
  message?: string;
  result?: {
    url: string;
    dbFilename: string;
    storagePath: string;
    purposeFolder: string;
    reused: boolean;
  };
}

/**
 * Loads shared `purpose_backgrounds` documents via Admin SDK so Client Components
 * do not trigger un-deployed Firestore rule permission errors when opening Create/Summary pages.
 */
export async function getPurposeBackgroundsAction(): Promise<PurposeBackground[]> {
  try {
    const { adminDb } = getAdminServices();
    if (!adminDb) return [];

    const snap = await adminDb.collection('purpose_backgrounds').get();
    return snap.docs
      .map((docSnap: any): PurposeBackground | null => {
        const d = docSnap.data() || {};
        const url = d.url || d.imageUrl || '';
        if (!url) return null;
        return {
          id: docSnap.id,
          url,
          storagePath: d.storagePath || '',
          label: d.label || `${d.purpose || 'General'} Background`,
          purpose: d.purpose || 'General',
          category: d.category || '',
          fileHash: d.fileHash || '',
          createdById: d.createdById || d.uploadedById || 'system',
          createdByName: d.createdByName || d.uploadedByName || 'System',
        };
      })
      .filter((item): item is PurposeBackground => item !== null);
  } catch (err) {
    console.warn('[getPurposeBackgroundsAction] Failed to list shared backgrounds:', err);
    return [];
  }
}

/**
 * Uploads a custom cover background to shared `backgrounds/{Purpose}/...` via Admin SDK,
 * deduplicates by SHA-256 hash per Purpose, and indexes it in `purpose_backgrounds`.
 */
export async function uploadPurposeBackgroundAction(
  formData: FormData
): Promise<ServerUploadPurposeBackgroundResponse> {
  try {
    const { adminDb, adminStorage } = getAdminServices();
    if (!adminDb || !adminStorage) {
      return {
        success: false,
        errorCode: 'admin_unavailable',
        message: 'Administrative Services Unavailable.',
      };
    }

    const fileEntry = formData.get('file');
    if (!fileEntry || typeof fileEntry === 'string') {
      return {
        success: false,
        errorCode: 'invalid_input',
        message: 'Missing image file payload.',
      };
    }

    const rawPurpose = String(formData.get('purpose') || 'General');
    const category = String(formData.get('category') || '');
    const label = String(formData.get('label') || '');
    const userId = String(formData.get('userId') || 'system');
    const userName = String(formData.get('userName') || 'System');

    const purposeFolder = normalizePurposeFolderName(rawPurpose);
    const arrayBuf = await (fileEntry as Blob).arrayBuffer();
    const buffer = Buffer.from(arrayBuf);

    const { createHash, randomUUID } = await import('crypto');
    const fileHash = createHash('sha256').update(buffer).digest('hex');

    // Deduplicate exact bytes within the same normalized Purpose folder (single-field query)
    const hashMatchesSnap = await adminDb
      .collection('purpose_backgrounds')
      .where('fileHash', '==', fileHash)
      .get();
    const existingMatch = hashMatchesSnap.docs.find(
      (docSnap: any) => docSnap.data()?.purpose === purposeFolder && (docSnap.data()?.url || docSnap.data()?.imageUrl)
    );

    if (existingMatch) {
      const matchedData = existingMatch.data() || {};
      const existingUrl = matchedData.url || matchedData.imageUrl;
      await existingMatch.ref
        .update({
          usageCount: FieldValue.increment(1),
          updatedAt: FieldValue.serverTimestamp(),
        })
        .catch(() => {});

      return {
        success: true,
        result: {
          url: existingUrl,
          dbFilename: matchedData.filename || matchedData.storagePath || `${purposeFolder}/shared_background.png`,
          storagePath: matchedData.storagePath || '',
          purposeFolder,
          reused: true,
        },
      };
    }

    const bgNames = buildPurposeBackgroundUploadNames(
      purposeFolder,
      label || category || purposeFolder
    );
    const bucketName =
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'docuextract-q8vaa.firebasestorage.app';
    const bucket = adminStorage.bucket(bucketName);
    const destFile = bucket.file(bgNames.storagePath);
    const token = randomUUID();

    await destFile.save(buffer, {
      contentType: (fileEntry as Blob).type || 'image/png',
      metadata: {
        metadata: {
          firebaseStorageDownloadTokens: token,
        },
      },
    });
    await destFile.makePublic().catch(() => {});

    const url = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(
      bgNames.storagePath
    )}?alt=media&token=${token}`;

    const bgDocRef = adminDb.collection('purpose_backgrounds').doc();
    await bgDocRef.set({
      id: bgDocRef.id,
      url,
      imageUrl: url,
      filename: bgNames.dbFilename,
      storagePath: bgNames.storagePath,
      label: (label || `${purposeFolder} Background`).trim().slice(0, 100),
      purpose: purposeFolder,
      category,
      fileHash,
      sourceType: 'upload',
      usageCount: 1,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdById: userId,
      createdByName: userName,
    });

    return {
      success: true,
      result: {
        url,
        dbFilename: bgNames.dbFilename,
        storagePath: bgNames.storagePath,
        purposeFolder,
        reused: false,
      },
    };
  } catch (err: any) {
    console.error('[uploadPurposeBackgroundAction] Upload error:', err);
    return {
      success: false,
      errorCode: 'upload_failed',
      message: err?.message || 'Failed to upload background image.',
    };
  }
}
