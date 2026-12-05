'use server';

import { getAdminServices } from '@/lib/firebase-admin-sdk';
import type { Lead } from '@/lib/types';
import { revalidatePath } from 'next/cache';
import { FieldValue } from 'firebase-admin/firestore';
import { syncInitiativeCollectedTotals } from '@/app/donations/actions';

const ADMIN_SDK_ERROR_MESSAGE = "Admin SDK initialization failed. This usually means the server is missing credentials. Please ensure your 'serviceAccountKey.json' is correctly placed in the project root or that Application Default Credentials are configured.";

interface CopyLeadOptions {
  sourceLeadId: string;
  newName: string;
  copyBeneficiaries: boolean;
  copyRationLists: boolean;
}

export async function copyLeadAction(options: CopyLeadOptions): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) {
        return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
    }
    
    const { sourceLeadId, newName, copyBeneficiaries, copyRationLists } = options;

    try {
        await adminDb.runTransaction(async (transaction: any) => {
            const sourceLeadRef = adminDb.collection('leads').doc(sourceLeadId);
            const sourceLeadSnap = await transaction.get(sourceLeadRef);
            if (!sourceLeadSnap.exists) {
                throw new Error('Source lead not found.');
            }
            
            const sourceData = sourceLeadSnap.data() as Lead;
            
            const newLeadRef = adminDb.collection('leads').doc();
            const newLeadData: Partial<Lead> = {
                ...sourceData,
                name: newName,
                status: 'Upcoming',
                publicVisibility: 'Hold',         // reset — not published yet
                authenticityStatus: 'Pending Verification', // reset
                targetAmount: 0,
                requiredAmount: 0,                // reset — recalculate after beneficiaries are added
                collectedAmount: 0,               // reset — no donations yet
                createdAt: FieldValue.serverTimestamp() as any,
                updatedAt: FieldValue.serverTimestamp() as any,
                createdById: undefined,
                createdByName: undefined,
                leadNumber: undefined,            // will be assigned on save if needed
            };

            // Strip runtime-only fields that should not be carried over
            delete (newLeadData as any).id;
            delete (newLeadData as any).createdById;
            delete (newLeadData as any).createdByName;
            delete (newLeadData as any).leadNumber;

            if (!copyRationLists) {
                newLeadData.itemCategories = [];
            }
            
            transaction.set(newLeadRef, newLeadData);

            if (copyBeneficiaries) {
                const beneficiariesSnap = await adminDb.collection(`leads/${sourceLeadId}/beneficiaries`).get();
                beneficiariesSnap.forEach((benDoc: any) => {
                    const newBeneficiaryRef = adminDb.collection(`leads/${newLeadRef.id}/beneficiaries`).doc(benDoc.id);
                    transaction.set(newBeneficiaryRef, benDoc.data());
                });
            }
        });
        
        revalidatePath('/leads-members');
        return { success: true, message: `Successfully copied lead to '${newName}'.` };

    } catch (error: any) {
        console.error('Error copying lead:', error);
        return { success: false, message: `Failed to copy lead: ${error.message}` };
    }
}

export async function deleteLeadAction(leadId: string): Promise<{ success: boolean; message: string }> {
    const { adminDb, adminStorage } = getAdminServices();
    if (!adminDb || !adminStorage) {
        return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
    }
    
    try {
        const batch = adminDb.batch();
        const leadRef = adminDb.collection('leads').doc(leadId);
        const leadSnap = await leadRef.get();
        const leadData = leadSnap.data() as Lead | undefined;
        const caseId = leadData?.caseId;

        // Delete all files in the lead's storage folder (legacy and caseId formats)
        const bucket = adminStorage.bucket();
        await bucket.deleteFiles({ prefix: `leads/${leadId}/` });
        if (caseId) {
            await bucket.deleteFiles({ prefix: `leads/${caseId}_${leadId}/` });
            await bucket.deleteFiles({ prefix: `leads/${caseId}/` });
        }
        
        const beneficiariesSnap = await adminDb.collection(`leads/${leadId}/beneficiaries`).get();
        beneficiariesSnap.forEach((doc: any) => batch.delete(doc.ref));

        batch.delete(leadRef);
        
        await batch.commit();

        revalidatePath('/leads-members');
        return { success: true, message: 'Lead and its associated data and files deleted successfully.' };

    } catch (error: any) {
        console.error('Error deleting lead:', error);
        return { success: false, message: `Failed to delete lead: ${error.message}` };
    }
}

export async function recalculateLeadGoalAction(leadId: string): Promise<{ success: boolean; message: string; newTotal?: number }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
    try {
        const leadRef = adminDb.collection('leads').doc(leadId);
        const leadSnap = await leadRef.get();
        if (!leadSnap.exists) throw new Error("Lead Not Found.");
        
        const leadData = leadSnap.data() as Lead;
        const beneficiariesSnap = await adminDb.collection(`leads/${leadId}/beneficiaries`).get();
        
        let total = 0;
        const stats = { total: 0, given: 0, pending: 0, zakatEligible: 0 };
        const categoryCounts: Record<string, number> = {};

        beneficiariesSnap.forEach((doc: any) => {
            const data = doc.data();
            const kitAmount = Number(data.kitAmount) || 0;
            total += kitAmount;
            
            stats.total += 1;
            if (data.status === 'Given') stats.given += 1;
            else stats.pending += 1;
            if (data.isEligibleForZakat) stats.zakatEligible += 1;
            
            const catId = data.itemCategoryId || 'general';
            categoryCounts[catId] = (categoryCounts[catId] || 0) + 1;
        });

        // Update counts in itemCategories
        const updatedItemCategories = (leadData.itemCategories || []).map(cat => ({
            ...cat,
            beneficiaryCount: categoryCounts[cat.id] || 0
        }));

        const existingTargetAmount = Number(leadData.targetAmount) || 0;
        const newTargetAmount = existingTargetAmount > total ? existingTargetAmount : total;

        await leadRef.update({
            targetAmount: newTargetAmount,
            requiredAmount: total,
            beneficiaryStats: stats,
            itemCategories: updatedItemCategories,
            updatedAt: FieldValue.serverTimestamp()
        });

        await syncInitiativeCollectedTotals(adminDb, [
            { linkId: leadId, linkName: leadData.name || '', linkType: 'lead', amount: 0 }
        ]);

        revalidatePath('/leads-members');
        revalidatePath('/leads-public');
        revalidatePath('/dashboard');
        revalidatePath('/donations/summary');
        revalidatePath('/analytics');
        revalidatePath(`/leads-members/${leadId}/summary`);
        revalidatePath(`/leads-public/${leadId}/summary`);
        
        return { success: true, message: `Goal Recalculated: ₹${total.toLocaleString('en-IN')}`, newTotal: total };
    } catch (error: any) {
        console.error('Recalculate Failed:', error);
        return { success: false, message: error.message };
    }
}