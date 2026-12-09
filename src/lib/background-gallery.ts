'use client';

import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import {
  getDownloadURL,
  ref as storageRef,
  uploadBytes,
  type FirebaseStorage,
} from 'firebase/storage';
import {
  buildPurposeBackgroundUploadNames,
  normalizePurposeFolderName,
} from '@/lib/storage-path';
import { uploadPurposeBackgroundAction } from '@/lib/background-gallery-actions';

async function computeBlobSha256(blob: Blob): Promise<string> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    return `${blob.size}_${Date.now()}`;
  }
  const buffer = await blob.arrayBuffer();
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', buffer);
  const bytes = Array.from(new Uint8Array(hashBuffer));
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface UploadPurposeBackgroundResult {
  url: string;
  dbFilename: string;
  storagePath: string;
  purposeFolder: string;
  reused: boolean;
}

/**
 * Uploads a custom cover background image into the shared Purpose folder (`backgrounds/{Purpose}/...`)
 * and registers/reuses it in the `purpose_backgrounds` collection so Campaigns and Appeals link
 * to the same shared asset instead of creating duplicate per-record image files.
 */
export async function uploadPurposeBackgroundAsset(
  firestore: Firestore,
  storage: FirebaseStorage,
  params: {
    blob: Blob;
    purpose?: string | null;
    category?: string | null;
    label?: string | null;
    user?: { id?: string; name?: string } | null;
  }
): Promise<UploadPurposeBackgroundResult> {
  // Primary path: Admin SDK Server Action handles SHA-256 deduplication and shared `backgrounds/{Purpose}/`
  // uploads without hitting un-deployed client Firestore/Storage security rule failures.
  try {
    const formData = new FormData();
    formData.append('file', params.blob, 'background.png');
    formData.append('purpose', params.purpose || 'General');
    formData.append('category', params.category || '');
    formData.append('label', params.label || '');
    formData.append('userId', params.user?.id || 'system');
    formData.append('userName', params.user?.name || 'System');

    const serverRes = await uploadPurposeBackgroundAction(formData);
    if (serverRes.success && serverRes.result) {
      return serverRes.result;
    }
    if (serverRes.errorCode && serverRes.errorCode !== 'admin_unavailable') {
      throw new Error(serverRes.message || 'Server background upload failed.');
    }
  } catch (serverErr: any) {
    console.warn('[uploadPurposeBackgroundAsset] Falling back to client SDK upload:', serverErr?.message || serverErr);
  }

  const purposeFolder = normalizePurposeFolderName(params.purpose);
  const fileHash = await computeBlobSha256(params.blob);

  // Fallback path (when Admin SDK is unavailable): deduplicate & upload via Firebase Client SDK
  try {
    const existingQuery = query(
      collection(firestore, 'purpose_backgrounds'),
      where('purpose', '==', purposeFolder),
      where('fileHash', '==', fileHash),
      limit(1)
    );
    const existingSnap = await getDocs(existingQuery);
    if (!existingSnap.empty) {
      const existingData = existingSnap.docs[0].data();
      const existingUrl = existingData?.url || existingData?.imageUrl;
      if (existingUrl) {
        return {
          url: existingUrl,
          dbFilename: existingData.filename || existingData.storagePath || `${purposeFolder}/shared_background.png`,
          storagePath: existingData.storagePath || '',
          purposeFolder,
          reused: true,
        };
      }
    }
  } catch {
    // Non-blocking: fall through to fresh upload if query is unavailable
  }

  const bgNames = buildPurposeBackgroundUploadNames(
    purposeFolder,
    params.label || params.category || purposeFolder
  );
  const fileRef = storageRef(storage, bgNames.storagePath);
  await uploadBytes(fileRef, params.blob);
  const url = await getDownloadURL(fileRef);

  const bgDocRef = doc(collection(firestore, 'purpose_backgrounds'));
  await setDoc(bgDocRef, {
    id: bgDocRef.id,
    url,
    imageUrl: url,
    filename: bgNames.dbFilename,
    storagePath: bgNames.storagePath,
    label: (params.label || `${purposeFolder} Background`).trim(),
    purpose: purposeFolder,
    category: params.category || '',
    fileHash,
    sourceType: 'upload',
    usageCount: 1,
    createdAt: serverTimestamp(),
    createdById: params.user?.id || 'system',
    createdByName: params.user?.name || 'System',
  });

  return {
    url,
    dbFilename: bgNames.dbFilename,
    storagePath: bgNames.storagePath,
    purposeFolder,
    reused: false,
  };
}
