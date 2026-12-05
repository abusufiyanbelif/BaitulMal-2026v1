import { getDocs, collection } from 'firebase/firestore';

/**
 * Converts a Date object or date string (YYYY-MM-DD or ISO) into DDMMYYYY string format.
 * Handles YYYY-MM-DD strings directly to prevent UTC timezone day-shifts.
 */
export function formatDateToDDMMYYYY(dateInput?: Date | string | null): string {
  if (typeof dateInput === 'string') {
    const isoDateOnly = dateInput.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoDateOnly) {
      const [, year, month, day] = isoDateOnly;
      return `${day}${month}${year}`;
    }
  }

  const d = dateInput ? new Date(dateInput) : new Date();
  const target = isNaN(d.getTime()) ? new Date() : d;
  const day = String(target.getDate()).padStart(2, '0');
  const month = String(target.getMonth() + 1).padStart(2, '0');
  const year = target.getFullYear();
  return `${day}${month}${year}`;
}

/**
 * Validates whether a given ID string matches the DDMMYYYYXX standard format (10 or more digits).
 */
export function isValidUseCaseId(id: string): boolean {
  if (!id || typeof id !== 'string') return false;
  return /^\d{10,}$/.test(id.trim());
}

/**
 * Computes the next globally unique DDMMYYYYXX Case ID from snapshots across campaigns and leads.
 */
function computeNextCaseIdFromSnapshots(snaps: any[], dateStr: string): string {
  const usedIds = new Set<string>();
  let maxSeq = 0;

  for (const snap of snaps) {
    if (!snap) continue;
    snap.forEach((doc: any) => {
      const data = doc.data ? doc.data() : {};
      const caseId = typeof data?.caseId === 'string' ? data.caseId.trim() : '';
      if (!caseId) return;
      usedIds.add(caseId);
      if (caseId.startsWith(dateStr)) {
        const seqStr = caseId.slice(dateStr.length);
        if (/^\d+$/.test(seqStr)) {
          const seqNum = parseInt(seqStr, 10);
          if (!isNaN(seqNum) && seqNum > maxSeq) {
            maxSeq = seqNum;
          }
        }
      }
    });
  }

  let nextSeq = maxSeq + 1;
  while (usedIds.has(`${dateStr}${String(nextSeq).padStart(2, '0')}`)) {
    nextSeq += 1;
  }
  return `${dateStr}${String(nextSeq).padStart(2, '0')}`;
}

/**
 * Checks whether a Case ID is already assigned to any campaign or lead (client-side).
 */
export async function checkCaseIdConflictClient(
  db: any,
  candidateCaseId: string,
  excludeDocId?: string
): Promise<{ exists: boolean; conflictName?: string; conflictType?: 'campaign' | 'lead' }> {
  const cleanId = candidateCaseId.trim();
  if (!db || !cleanId) return { exists: false };

  const [campSnap, leadSnap] = await Promise.all([
    getDocs(collection(db, 'campaigns')),
    getDocs(collection(db, 'leads')),
  ]);

  for (const doc of campSnap.docs) {
    if (excludeDocId && doc.id === excludeDocId) continue;
    const data = doc.data();
    if (String(data?.caseId || '').trim() === cleanId) {
      return { exists: true, conflictName: data?.name || doc.id, conflictType: 'campaign' };
    }
  }
  for (const doc of leadSnap.docs) {
    if (excludeDocId && doc.id === excludeDocId) continue;
    const data = doc.data();
    if (String(data?.caseId || '').trim() === cleanId) {
      return { exists: true, conflictName: data?.name || doc.id, conflictType: 'lead' };
    }
  }
  return { exists: false };
}

/**
 * Generates the next globally unique sequential Case / Use Case ID for a given date (DDMMYYYYXX format).
 * Scans BOTH campaigns and leads to prevent cross-collection Case ID collisions.
 * Client-side Firestore implementation.
 */
export async function generateNextUseCaseIdClient(
  db: any,
  dateInput?: Date | string | null,
  _collectionName: 'campaigns' | 'leads' = 'campaigns'
): Promise<string> {
  const dateStr = formatDateToDDMMYYYY(dateInput);

  if (!db) return `${dateStr}01`;

  try {
    const [campSnap, leadSnap] = await Promise.all([
      getDocs(collection(db, 'campaigns')),
      getDocs(collection(db, 'leads')),
    ]);

    return computeNextCaseIdFromSnapshots([campSnap, leadSnap], dateStr);
  } catch (error) {
    console.error('Error generating next Use Case ID:', error);
    return `${dateStr}01`;
  }
}

/**
 * Generates the next globally unique sequential Case / Use Case ID using Admin SDK (server-side).
 * Scans BOTH campaigns and leads to prevent cross-collection Case ID collisions.
 */
export async function generateNextUseCaseIdAdmin(
  adminDb: any,
  dateInput?: Date | string | null,
  _collectionName: 'campaigns' | 'leads' = 'campaigns'
): Promise<string> {
  const dateStr = formatDateToDDMMYYYY(dateInput);

  if (!adminDb) return `${dateStr}01`;

  try {
    const [campSnap, leadSnap] = await Promise.all([
      adminDb.collection('campaigns').get(),
      adminDb.collection('leads').get(),
    ]);

    return computeNextCaseIdFromSnapshots([campSnap, leadSnap], dateStr);
  } catch (error) {
    console.error('Error generating next Use Case ID (Admin):', error);
    return `${dateStr}01`;
  }
}

/**
 * Cascades Case ID updates across all related records in Firestore (Donations, Verifications, Audit Logs)
 * and renames Cloud Storage folders if applicable.
 */
export async function cascadeUpdateUseCaseIdAdmin(
  adminDb: any,
  collectionName: 'campaigns' | 'leads',
  docId: string,
  oldCaseId: string | undefined,
  newCaseId: string,
  updatedBy: { id: string; name: string }
): Promise<{ success: boolean; message: string; updatedCounts: Record<string, number>; previousCaseIds?: string[] }> {
  if (!adminDb) {
    return { success: false, message: 'Admin Database not initialized.', updatedCounts: {} };
  }

  const cleanNewId = newCaseId.trim();
  if (!isValidUseCaseId(cleanNewId)) {
    return { success: false, message: 'Invalid Case ID format. Must be at least 10 digits (DDMMYYYYXX).', updatedCounts: {} };
  }

  try {
    // 0. Enforce global Case ID uniqueness across BOTH campaigns and leads
    const [campSnap, leadSnap] = await Promise.all([
      adminDb.collection('campaigns').get(),
      adminDb.collection('leads').get(),
    ]);

    for (const cDoc of campSnap.docs) {
      if (cDoc.id !== docId && String(cDoc.data()?.caseId || '').trim() === cleanNewId) {
        return {
          success: false,
          message: `Case ID "${cleanNewId}" is already assigned to Campaign "${cDoc.data()?.name || cDoc.id}". Please use a unique Case ID.`,
          updatedCounts: {},
        };
      }
    }
    for (const lDoc of leadSnap.docs) {
      if (lDoc.id !== docId && String(lDoc.data()?.caseId || '').trim() === cleanNewId) {
        return {
          success: false,
          message: `Case ID "${cleanNewId}" is already assigned to Lead "${lDoc.data()?.name || lDoc.id}". Please use a unique Case ID.`,
          updatedCounts: {},
        };
      }
    }

    const initiativeRef = adminDb.collection(collectionName).doc(docId);
    const initiativeSnap = await initiativeRef.get();
    if (!initiativeSnap.exists) {
      return { success: false, message: `Initiative (${collectionName}/${docId}) not found.`, updatedCounts: {} };
    }
    const initData = initiativeSnap.data() || {};
    const canonicalName = typeof initData.name === 'string' ? initData.name.trim() : '';
    const storedOldCaseId = typeof initData.caseId === 'string' ? initData.caseId.trim() : '';
    const oldCaseIdsSet = new Set<string>(
      [oldCaseId, storedOldCaseId].map((s) => String(s || '').trim()).filter(Boolean)
    );
    const expectedType: 'campaign' | 'lead' = collectionName === 'campaigns' ? 'campaign' : 'lead';

    const counts = {
      initiative: 0,
      donations: 0,
      verifications: 0,
      auditLogs: 0,
    };

    const pendingWrites: { op: 'update' | 'set'; ref: any; data: Record<string, any> }[] = [];

    // 1. Update primary initiative document
    pendingWrites.push({
      op: 'update',
      ref: initiativeRef,
      data: {
        caseId: cleanNewId,
        updatedAt: new Date(),
        updatedById: updatedBy.id,
        updatedByName: updatedBy.name,
      },
    });
    counts.initiative += 1;

    // 2. Cascade to Donations
    const { extractCaseIdsFromDonation } = await import('@/lib/storage-path');
    const affectedDonationsToRename: { donationId: string; oldCaseIds: string[]; newCaseIds: string[] }[] = [];

    const donationsSnap = await adminDb.collection('donations').get();
    donationsSnap.forEach((dDoc: any) => {
      const dData = dDoc.data();
      let isUpdated = false;

      const oldCaseIds = extractCaseIdsFromDonation(dData);

      // Direct type-scoped legacy campaignId or leadId check
      const directVal = expectedType === 'campaign'
        ? String(dData.campaignId || '').trim()
        : String(dData.leadId || '').trim();
      const matchesDirect = Boolean(
        directVal && (directVal === docId || oldCaseIdsSet.has(directVal))
      );
      if (matchesDirect) {
        isUpdated = true;
      }

      // LinkSplit updates (strictly scoped by linkType and docId so colliding Case IDs never hijack another doc)
      let updatedLinkSplit = dData.linkSplit;
      if (Array.isArray(dData.linkSplit)) {
        updatedLinkSplit = dData.linkSplit.map((link: any) => {
          if (!link || link.linkType === 'general' || link.linkId === 'unallocated' || link.linkId === 'general') {
            return link;
          }
          const rawId = String(link.linkId || '').trim();
          const strippedId = rawId.replace(/^(campaign|lead)_/, '');
          const rawCaseId = String(link.caseId || '').trim();
          const lType = link.linkType;

          // Never cross-match between campaign and lead when linkType is set
          if (lType && lType !== expectedType) {
            return link;
          }

          const matchesByDocId = Boolean(strippedId && strippedId === docId);
          const matchesByLegacyRawId = Boolean(strippedId && oldCaseIdsSet.has(strippedId));
          const matchesByOldCaseId = Boolean(
            rawCaseId &&
            oldCaseIdsSet.has(rawCaseId) &&
            (!strippedId || strippedId === docId || oldCaseIdsSet.has(strippedId))
          );

          if (matchesByDocId || matchesByLegacyRawId || matchesByOldCaseId) {
            isUpdated = true;
            return {
              ...link,
              linkType: lType || expectedType,
              linkId: docId,
              caseId: cleanNewId,
              ...(canonicalName ? { linkName: canonicalName } : {}),
            };
          }
          return link;
        });
      }

      if (isUpdated) {
        const donationUpdates: Record<string, any> = {
          updatedAt: new Date(),
        };
        if (updatedLinkSplit !== undefined) {
          donationUpdates.linkSplit = updatedLinkSplit;
        }
        if (matchesDirect) {
          if (expectedType === 'campaign') {
            donationUpdates.campaignId = docId;
          } else {
            donationUpdates.leadId = docId;
          }
        }
        if (
          matchesDirect ||
          (Array.isArray(updatedLinkSplit) && updatedLinkSplit.length > 0 && updatedLinkSplit[0]?.linkId === docId)
        ) {
          donationUpdates.caseId = cleanNewId;
        }
        pendingWrites.push({ op: 'update', ref: dDoc.ref, data: donationUpdates });
        counts.donations += 1;

        const newCaseIds = extractCaseIdsFromDonation({
          ...dData,
          ...donationUpdates,
        });
        affectedDonationsToRename.push({ donationId: dDoc.id, oldCaseIds, newCaseIds });
      }
    });

    // 3. Cascade to Pending Verifications
    const verificationsSnap = await adminDb.collection('pending_verifications').get();
    verificationsSnap.forEach((vDoc: any) => {
      const vData = vDoc.data();
      const targetId = String(vData.targetId || '').trim();
      const matchesTarget =
        targetId === docId ||
        (vData.targetCollection === collectionName && oldCaseIdsSet.has(targetId));
      if (matchesTarget) {
        const newValue = vData.newValue ? { ...vData.newValue, caseId: cleanNewId } : undefined;
        pendingWrites.push({
          op: 'update',
          ref: vDoc.ref,
          data: {
            ...(newValue ? { newValue } : {}),
            updatedAt: new Date(),
          },
        });
        counts.verifications += 1;
      }
    });

    // 4. Record Audit Log for this ID modification
    const previousLabel = storedOldCaseId || oldCaseId || 'N/A';
    const auditRef = adminDb.collection('audit_logs').doc();
    pendingWrites.push({
      op: 'set',
      ref: auditRef,
      data: {
        id: auditRef.id,
        targetId: docId,
        targetCollection: collectionName,
        module: collectionName,
        action: 'UPDATE',
        description: `Updated Case ID from '${previousLabel}' to '${cleanNewId}'`,
        performedBy: updatedBy,
        changes: [{ field: 'caseId', old: previousLabel === 'N/A' ? null : previousLabel, new: cleanNewId }],
        timestamp: new Date(),
      },
    });
    counts.auditLogs += 1;

    // Commit in safe chunks <= 400 (Firestore 500 write limit per batch)
    const CHUNK_SIZE = 400;
    for (let i = 0; i < pendingWrites.length; i += CHUNK_SIZE) {
      const chunk = pendingWrites.slice(i, i + CHUNK_SIZE);
      const batch = adminDb.batch();
      for (const write of chunk) {
        if (write.op === 'set') {
          batch.set(write.ref, write.data);
        } else {
          batch.update(write.ref, write.data);
        }
      }
      await batch.commit();
    }

    // 5. Rename Cloud Storage folders for affected donations
    if (affectedDonationsToRename.length > 0) {
      try {
        const { renameDonationStorageFolderAction } = await import('@/app/settings/data-health/actions');
        for (const item of affectedDonationsToRename) {
          await renameDonationStorageFolderAction(item.donationId, item.oldCaseIds, item.newCaseIds);
        }
      } catch (e) {
        console.error('Error renaming donation storage folders during cascade update:', e);
      }
    }

    return {
      success: true,
      message: `Case ID successfully updated to ${cleanNewId}. Cascaded updates to ${counts.donations} donations and related records.`,
      updatedCounts: counts,
      previousCaseIds: Array.from(oldCaseIdsSet),
    };
  } catch (error: any) {
    console.error('Error executing cascading Case ID update:', error);
    return { success: false, message: `Failed to update Case ID: ${error.message}`, updatedCounts: {} };
  }
}
