/**
 * Utility functions for resolving Cloud Storage folder paths and standardized filenames
 * embedding Case ID + Document ID (`{caseId}_{docId}_...` or `{caseId1}_{caseId2}_{docId}_...`).
 */

export function getStorageFolderName(caseId?: string, docId?: string): string {
  const cleanCaseId = (caseId || '').trim();
  const cleanDocId = (docId || '').trim();

  if (cleanCaseId && cleanDocId) {
    return `${cleanCaseId}_${cleanDocId}`;
  }
  if (cleanCaseId) {
    return cleanCaseId;
  }
  return cleanDocId || 'unassigned';
}

export function getStorageFolderPath(
  module: 'campaigns' | 'leads' | 'donations' | 'beneficiaries',
  caseId?: string,
  docId?: string
): string {
  const folderName = getStorageFolderName(caseId, docId);
  return `${module}/${folderName}`;
}

/**
 * Sanitizes an arbitrary label (e.g., donor name) into a single underscore-free token using hyphens
 * so `_` remains a clean delimiter between Case ID, Donation ID, Donor ID, and Donor Name.
 */
export function sanitizeStorageToken(val?: string | null, fallback = 'unknown'): string {
  const cleaned = (val || '')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return cleaned || fallback;
}

/**
 * Strips any existing leading timestamp (`1700000000_`) or CaseID/DocID/Donor prefix from a filename
 * so renaming or migrating never stacks duplicate prefixes.
 */
export function stripKnownStoragePrefixes(filename: string, knownDocId?: string): string {
  let clean = (filename || '').trim();
  if (!clean) return 'document';

  // Strip donation full prefix: {caseTag}_{docId}_{donorId}_{donorName}_{rest}
  if (knownDocId && knownDocId.trim()) {
    const escapedDocId = knownDocId.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const fullDonationRegex = new RegExp(
      `^(?:[A-Za-z0-9_-]+_)?${escapedDocId}_(?:unmapped|nodonor|[A-Za-z0-9]{10,})_[^_]+_`,
      'i'
    );
    if (fullDonationRegex.test(clean)) {
      clean = clean.replace(fullDonationRegex, '');
    } else {
      const docIdPrefixRegex = new RegExp(`^(?:[A-Za-z0-9_-]+_)?${escapedDocId}_`, 'i');
      clean = clean.replace(docIdPrefixRegex, '');
    }
  }

  // Strip generic leading CaseID(s)_docId_ token
  clean = clean.replace(/^(?:(?:unallocated|\d{8,})_)+[A-Za-z0-9]{10,}_(?:(?:unmapped|nodonor|[A-Za-z0-9]{10,})_[^_]+_)?/i, '');

  // Strip temporary client/public prefixes and leading numeric timestamps
  clean = clean.replace(/^(?:pending|new|public|pub)_\d+_/i, '');
  clean = clean.replace(/^\d{10,15}_/, '');

  return clean || filename;
}

export interface DonationStorageIdentity {
  caseIds?: (string | undefined)[];
  donationId?: string;
  donorId?: string | null;
  donorName?: string | null;
}

/**
 * Builds the canonical donation filename prefix embedding:
 * Case ID(s) + Donation ID + Donor ID + Donor Name
 * Example: `1202202601_donABC123_dnr45_Ahmed-Khan` or `unallocated_donABC123_unmapped_Anonymous`
 */
export function buildDonationFilePrefixToken({
  caseIds,
  donationId,
  donorId,
  donorName,
}: DonationStorageIdentity): string {
  const validCaseIds = Array.from(
    new Set((caseIds || []).map((c) => (c || '').trim()).filter((c) => c.length > 0))
  ).sort();
  const caseTag = validCaseIds.length > 0 ? validCaseIds.join('_') : 'unallocated';
  const idTag = (donationId || 'unassigned').trim() || 'unassigned';
  const donorIdTag = (donorId || '').trim() || 'unmapped';
  const donorNameTag = sanitizeStorageToken(donorName, 'Anonymous');

  return `${caseTag}_${idTag}_${donorIdTag}_${donorNameTag}`;
}

/**
 * Builds the standardized DB `imageUrlFilename` and Cloud Storage object name for an initiative cover image.
 * Always includes both Case ID (when present) and internal Document ID.
 */
export function buildInitiativeBackgroundNames(
  modulePrefix: 'campaign' | 'lead',
  caseId?: string,
  docId?: string,
  initiativeName?: string,
  dateStr?: string
): { storageFileName: string; dbFilename: string } {
  const prefixToken = getStorageFolderName(caseId, docId);
  const safeName = (initiativeName || modulePrefix).trim().replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || modulePrefix;
  const datePart = dateStr || new Date().toISOString().split('T')[0];

  return {
    storageFileName: `${prefixToken}_background.png`,
    dbFilename: `${modulePrefix}_${prefixToken}_${safeName}_${datePart}.png`,
  };
}

/**
 * Builds the standardized Cloud Storage filename and DB document display name for initiative/donation attachments.
 * Embeds Case ID + Document ID into both storage object name and DB `documents[].name`.
 */
export function buildScopedDocumentNames(
  originalName: string,
  caseId?: string,
  docId?: string,
  timestamp?: number
): { storageFileName: string; dbDocumentName: string; cleanOriginalName: string } {
  const cleanOriginal = stripKnownStoragePrefixes(originalName, docId);
  const safeBase = cleanOriginal.replace(/[^a-zA-Z0-9._-]/g, '_');
  const prefixToken = getStorageFolderName(caseId, docId);
  const ts = timestamp ?? Date.now();

  return {
    storageFileName: `${prefixToken}_${ts}_${safeBase}`,
    dbDocumentName: `${prefixToken}_${cleanOriginal}`,
    cleanOriginalName: cleanOriginal,
  };
}

/**
 * Builds standardized storage filename for donation receipts, payment proofs, or transaction screenshots
 * embedding Case ID(s), Donation ID, Donor ID, and Donor Name.
 */
export function buildDonationEvidenceFileName(
  identity: DonationStorageIdentity,
  suffix: string,
  ext = 'png'
): string {
  const prefixToken = buildDonationFilePrefixToken(identity);
  const cleanSuffix = (suffix || 'evidence').replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${prefixToken}_${cleanSuffix}.${ext}`;
}

/**
 * Resolves a donation storage folder name given single or multiple Case IDs.
 * If multiple Case IDs exist (e.g. donation split across 2 causes), they are sorted alphabetically
 * and joined with an underscore (`caseId1_caseId2_docId`). When unlinked, uses `unallocated_{docId}`.
 */
export function getDonationStorageFolderName(caseIds?: (string | undefined)[], docId?: string): string {
  const validCaseIds = Array.from(
    new Set(
      (caseIds || [])
        .map(id => (id || '').trim())
        .filter(id => id.length > 0)
    )
  ).sort();

  const cleanDocId = (docId || '').trim();

  if (validCaseIds.length > 0) {
    const joinedCaseIds = validCaseIds.join('_');
    return cleanDocId ? `${joinedCaseIds}_${cleanDocId}` : joinedCaseIds;
  }

  return cleanDocId ? `unallocated_${cleanDocId}` : 'unassigned';
}

/**
 * Returns the full Cloud Storage folder path for a donation with single or multiple Case IDs.
 * Example: `donations/0109202601_0509202602_don123`
 */
export function getDonationStorageFolderPath(caseIds?: (string | undefined)[], docId?: string): string {
  const folderName = getDonationStorageFolderName(caseIds, docId);
  return `donations/${folderName}`;
}

/**
 * Extracts all unique Case IDs linked to a donation record (from caseId field, linkSplit array, or campaignId/leadId fields).
 */
export function extractCaseIdsFromDonation(donationData: any): string[] {
  const set = new Set<string>();

  if (donationData?.caseId && typeof donationData.caseId === 'string' && donationData.caseId.trim()) {
    set.add(donationData.caseId.trim());
  }

  if (Array.isArray(donationData?.linkSplit)) {
    donationData.linkSplit.forEach((link: any) => {
      if (link?.caseId && typeof link.caseId === 'string' && link.caseId.trim()) {
        set.add(link.caseId.trim());
      }
    });
  }

  return Array.from(set).sort();
}

/**
 * Extracts the Cloud Storage object path from either a `firebasestorage.googleapis.com` download URL
 * or a `storage.googleapis.com` public URL. Returns null for external/non-storage URLs.
 */
export function extractStorageObjectPathFromUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;

  const trimmed = url.trim();
  const firebaseMatch = trimmed.match(/\/o\/([^?]+)/);
  if (firebaseMatch && firebaseMatch[1]) {
    try {
      return decodeURIComponent(firebaseMatch[1]);
    } catch {
      return firebaseMatch[1];
    }
  }

  const gcsMatch = trimmed.match(/^https?:\/\/storage\.googleapis\.com\/[^/]+\/([^?]+)/);
  if (gcsMatch && gcsMatch[1]) {
    try {
      return decodeURIComponent(gcsMatch[1]);
    } catch {
      return gcsMatch[1];
    }
  }

  return null;
}

const CANONICAL_PURPOSE_FOLDERS: Record<string, string> = {
  medical: 'Medical',
  education: 'Education',
  relief: 'Relief',
  ration: 'Ration',
  general: 'General',
  other: 'Other',
  zakat: 'General',
  charity: 'General',
};

/**
 * Normalizes an Appeal Purpose or Campaign Category into a canonical shared background folder name.
 */
export function normalizePurposeFolderName(purposeOrCategory?: string | null): string {
  const key = (purposeOrCategory || '').trim().toLowerCase();
  if (key && CANONICAL_PURPOSE_FOLDERS[key]) {
    return CANONICAL_PURPOSE_FOLDERS[key];
  }
  const safe = sanitizeStorageToken(purposeOrCategory, 'General').replace(/-/g, '');
  return safe || 'General';
}

/**
 * Shared Cloud Storage folder for reusable cover backgrounds grouped by Purpose (`backgrounds/{Purpose}`).
 */
export function getPurposeBackgroundFolderPath(purposeOrCategory?: string | null): string {
  return `backgrounds/${normalizePurposeFolderName(purposeOrCategory)}`;
}

/**
 * Builds the standardized Storage path and DB filename for a reusable Purpose background upload.
 */
export function buildPurposeBackgroundUploadNames(
  purposeOrCategory?: string | null,
  labelOrTitle?: string | null,
  timestamp?: number
): {
  purposeFolder: string;
  folderPath: string;
  storageFileName: string;
  storagePath: string;
  dbFilename: string;
} {
  const purposeFolder = normalizePurposeFolderName(purposeOrCategory);
  const folderPath = `backgrounds/${purposeFolder}`;
  const slug = sanitizeStorageToken(labelOrTitle, purposeFolder.toLowerCase());
  const ts = timestamp ?? Date.now();
  const storageFileName = `${purposeFolder}_${ts}_${slug}.png`;
  return {
    purposeFolder,
    folderPath,
    storageFileName,
    storagePath: `${folderPath}/${storageFileName}`,
    dbFilename: `${purposeFolder}/${storageFileName}`,
  };
}

/**
 * Returns true if the URL already points to a shared `/defaults/images/...` asset or `backgrounds/{Purpose}/...` object.
 */
export function isSharedPurposeBackgroundUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/defaults/images/')) return true;
  const objPath = extractStorageObjectPathFromUrl(trimmed);
  return !!objPath && objPath.startsWith('backgrounds/');
}
