import Resizer from 'react-image-file-resizer';
import { ref as storageRef, uploadBytes, getDownloadURL, type FirebaseStorage } from 'firebase/storage';
import type { Campaign, Lead } from '@/lib/types';
import {
  buildDonationEvidenceFileName,
  extractCaseIdsFromDonation,
  getDonationStorageFolderPath,
} from '@/lib/storage-path';

export interface PrepareDonationUploadParams {
  data: any;
  existingDonationId?: string | null;
  storage: FirebaseStorage;
  allCampaigns?: Campaign[];
  allLeads?: Lead[];
}

/**
 * Resolves `linkSplit` entries with canonical `caseId` + `linkName`, uploads any pending
 * transaction screenshot files into Case ID + Donation ID + Donor ID + Donor Name scoped
 * storage paths, and returns a Server-Action-safe plain object (no FileList values).
 */
export async function prepareDonationSubmissionWithUploads({
  data,
  existingDonationId,
  storage,
  allCampaigns = [],
  allLeads = [],
}: PrepareDonationUploadParams) {
  const finalLinkSplit = (data.linkSplit || [])
    .map((split: any) => {
      if (!split.linkId || split.linkId === 'unlinked' || split.linkId === 'unallocated') {
        return split.amount > 0
          ? {
              linkId: 'unallocated',
              linkName: 'Unallocated',
              linkType: 'general' as const,
              amount: split.amount,
            }
          : null;
      }

      const rawLinkId = String(split.linkId);
      const splitParts = rawLinkId.split('_');
      const hasPrefix = splitParts[0] === 'campaign' || splitParts[0] === 'lead';
      const linkType: 'campaign' | 'lead' = hasPrefix
        ? (splitParts[0] as 'campaign' | 'lead')
        : split.linkType === 'lead'
          ? 'lead'
          : 'campaign';
      const id = hasPrefix ? splitParts.slice(1).join('_') : rawLinkId;

      const source = linkType === 'campaign' ? allCampaigns : allLeads;
      const linkedItem = source.find((item) => item.id === id);

      return {
        linkId: id,
        linkName: linkedItem?.name || split.linkName || 'Unknown Initiative',
        linkType,
        amount: split.amount,
        ...(linkedItem?.caseId ? { caseId: linkedItem.caseId } : split.caseId ? { caseId: split.caseId } : {}),
      };
    })
    .filter((item: any) => item !== null && item.amount > 0);

  const linkedCaseIds = extractCaseIdsFromDonation({ linkSplit: finalLinkSplit });
  const targetFolderKey = existingDonationId || `pending_${Date.now()}`;
  const storageFolder = getDonationStorageFolderPath(linkedCaseIds, targetFolderKey);

  const transactionPromises = (data.transactions || []).map(async (transaction: any) => {
    let screenshotUrl = transaction.screenshotUrl || '';
    let screenshotFilename = transaction.screenshotFilename || '';
    const fileList = transaction.screenshotFile as FileList | undefined;
    if (fileList && fileList.length > 0) {
      const file = fileList[0];
      if (file) {
        const resizedBlob = await new Promise<Blob>((resolve) => {
          (Resizer as any).imageFileResizer(
            file,
            1024,
            1024,
            'PNG',
            100,
            0,
            (blob: any) => resolve(blob as Blob),
            'blob'
          );
        });
        const fileName = buildDonationEvidenceFileName(
          {
            caseIds: linkedCaseIds,
            donationId: targetFolderKey,
            donorId: data.donorId,
            donorName: data.donorName,
          },
          `${data.donationDate || new Date().toISOString().split('T')[0]}_${transaction.id || Date.now()}`,
          'png'
        );
        const fileRef = storageRef(storage, `${storageFolder}/${fileName}`);
        await uploadBytes(fileRef, resizedBlob);
        screenshotUrl = await getDownloadURL(fileRef);
        screenshotFilename = fileName;
      }
    }

    return {
      id: transaction.id,
      amount: transaction.amount,
      transactionId: transaction.transactionId || '',
      date: transaction.date || '',
      upiId: transaction.upiId || '',
      screenshotUrl,
      ...(screenshotFilename ? { screenshotFilename } : {}),
      screenshotIsPublic: transaction.screenshotIsPublic || false,
    };
  });

  const finalTransactions = await Promise.all(transactionPromises);
  const { transactions: _discarded, ...donationCoreData } = data;
  const firstRealLink = finalLinkSplit.find((l: any) => l.linkType !== 'general' && l.linkId !== 'unallocated');

  return {
    ...donationCoreData,
    transactions: finalTransactions,
    amount: finalTransactions.reduce((sum: number, t: any) => sum + (Number(t.amount) || 0), 0),
    linkSplit: finalLinkSplit,
    ...(firstRealLink?.caseId ? { caseId: firstRealLink.caseId } : {}),
  };
}
