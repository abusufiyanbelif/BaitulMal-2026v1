
'use server';

import { getAdminServices } from '@/lib/firebase-admin-sdk';
import type { Campaign } from '@/lib/types';
import { revalidatePath } from 'next/cache';
import { FieldValue } from 'firebase-admin/firestore';
import { syncInitiativeCollectedTotals } from '@/app/donations/actions';

const ADMIN_SDK_ERROR_MESSAGE = "Admin SDK initialization failed. This usually means the server is missing credentials. Please ensure your 'serviceAccountKey.json' is correctly placed in the project root or that Application Default Credentials are configured.";

interface CopyCampaignOptions {
  sourceCampaignId: string;
  newName: string;
  copyBeneficiaries: boolean;
  copyDonations: boolean;
  copyRationLists: boolean;
}

export async function copyCampaignAction(options: CopyCampaignOptions): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) {
        return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
    }
    
    const { sourceCampaignId, newName, copyBeneficiaries, copyRationLists } = options;

    try {
        await adminDb.runTransaction(async (transaction: any) => {
            const sourceCampaignRef = adminDb.collection('campaigns').doc(sourceCampaignId);
            const sourceCampaignSnap = await transaction.get(sourceCampaignRef);
            if (!sourceCampaignSnap.exists) {
                throw new Error('Source campaign not found.');
            }
            
            const sourceData = sourceCampaignSnap.data() as Campaign;
            
            const newCampaignRef = adminDb.collection('campaigns').doc();
            const newCampaignData: Partial<Campaign> = {
                ...sourceData,
                name: newName,
                status: 'Upcoming',
                publicVisibility: 'Hold',              // reset — not published yet
                authenticityStatus: 'Pending Verification', // reset
                targetAmount: 0,
                collectedAmount: 0,                    // reset — no donations yet
                createdAt: FieldValue.serverTimestamp() as any,
                updatedAt: FieldValue.serverTimestamp() as any,
                campaignNumber: undefined,             // will be assigned on save if needed
            };
            // Strip runtime-only fields that should not be carried over
            delete (newCampaignData as any).id;
            delete (newCampaignData as any).createdById;
            delete (newCampaignData as any).createdByName;
            delete (newCampaignData as any).campaignNumber;
            if (!copyRationLists) {
                newCampaignData.itemCategories = [];
            }
            
            transaction.set(newCampaignRef, newCampaignData);

            if (copyBeneficiaries) {
                const beneficiariesSnap = await adminDb.collection(`campaigns/${sourceCampaignId}/beneficiaries`).get();
                beneficiariesSnap.forEach((benDoc: any) => {
                    const newBeneficiaryRef = adminDb.collection(`campaigns/${newCampaignRef.id}/beneficiaries`).doc(benDoc.id);
                    transaction.set(newBeneficiaryRef, benDoc.data());
                });
            }
        });
        
        revalidatePath('/campaign-members');
        return { success: true, message: `Successfully copied campaign to '${newName}'.` };

    } catch (error: any) {
        console.error('Error copying campaign:', error);
        return { success: false, message: `Failed to copy campaign: ${error.message}` };
    }
}

export async function deleteCampaignAction(campaignId: string): Promise<{ success: boolean; message: string }> {
    const { adminDb, adminStorage } = getAdminServices();
    if (!adminDb || !adminStorage) {
        return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
    }
    
    try {
        const batch = adminDb.batch();
        const campaignRef = adminDb.collection('campaigns').doc(campaignId);
        const campaignSnap = await campaignRef.get();
        const campaignData = campaignSnap.data() as Campaign | undefined;
        const caseId = campaignData?.caseId;

        // Delete all files in the campaign's storage folder (legacy and caseId formats)
        const bucket = adminStorage.bucket();
        await bucket.deleteFiles({ prefix: `campaigns/${campaignId}/` });
        if (caseId) {
            await bucket.deleteFiles({ prefix: `campaigns/${caseId}_${campaignId}/` });
            await bucket.deleteFiles({ prefix: `campaigns/${caseId}/` });
        }

        // Delete all documents in the beneficiaries subcollection
        const beneficiariesSnap = await adminDb.collection(`campaigns/${campaignId}/beneficiaries`).get();
        beneficiariesSnap.forEach((doc: any) => batch.delete(doc.ref));

        batch.delete(campaignRef);
        
        await batch.commit();

        revalidatePath('/campaign-members');
        return { success: true, message: 'Campaign and all its associated data and files deleted successfully.' };

    } catch (error: any) {
        console.error('Error deleting campaign:', error);
        return { success: false, message: `Failed to delete campaign: ${error.message}` };
    }
}

export async function recalculateCampaignGoalAction(campaignId: string): Promise<{ success: boolean; message: string; newTotal?: number }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
    try {
        const beneficiariesSnap = await adminDb.collection(`campaigns/${campaignId}/beneficiaries`).get();
        let total = 0;
        beneficiariesSnap.forEach((doc: any) => {
            const data = doc.data();
            total += (Number(data.kitAmount) || 0);
        });

        const campaignRef = adminDb.collection('campaigns').doc(campaignId);
        const campaignSnap = await campaignRef.get();
        if (!campaignSnap.exists) throw new Error("Campaign Not Found.");
        const campaignData = campaignSnap.data() as Campaign;

        const existingTargetAmount = Number(campaignData.targetAmount) || 0;
        const newTargetAmount = existingTargetAmount > total ? existingTargetAmount : total;

        await campaignRef.update({
            targetAmount: newTargetAmount,
            updatedAt: FieldValue.serverTimestamp()
        });

        await syncInitiativeCollectedTotals(adminDb, [
            { linkId: campaignId, linkName: campaignData.name || '', linkType: 'campaign', amount: 0 }
        ]);

        revalidatePath('/campaign-members');
        revalidatePath('/campaign-public');
        revalidatePath('/dashboard');
        revalidatePath('/donations/summary');
        revalidatePath('/analytics');
        revalidatePath(`/campaign-members/${campaignId}/summary`);
        revalidatePath(`/campaign-public/${campaignId}/summary`);
        
        return { success: true, message: `Goal Recalculated: ₹${total.toLocaleString('en-IN')}`, newTotal: total };
    } catch (error: any) {
        console.error('Recalculate Failed:', error);
        return { success: false, message: error.message };
    }
}
