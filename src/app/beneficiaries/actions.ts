
'use server';

import { getAdminServices } from '@/lib/firebase-admin-sdk';
import type { Beneficiary, Campaign, Lead, DonationLink } from '@/lib/types';
import { revalidatePath } from 'next/cache';
import { FieldValue, DocumentData } from 'firebase-admin/firestore';
import { syncInitiativeCollectedTotals } from '../donations/actions';
import { recordAuditLogAction } from '../audit/actions';
import { notifyAdminUsersInAppAction } from '@/app/messages/actions';
import { generateChanges } from '@/lib/utils';

const ADMIN_SDK_ERROR_MESSAGE = "Admin SDK Initialization Failed. Please Ensure Server Credentials Are Configured Correctly.";

export async function createMasterBeneficiaryAction(data: Partial<Beneficiary>, createdBy: {id: string, name: string}): Promise<{ success: boolean; message: string; id?: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
    
    try {
        const cleanPhone = data.phone?.trim().replace(/\D/g, '').slice(-10) || '';
        
        if (cleanPhone.length !== 10) {
            return { success: false, message: "A valid 10-digit mobile number is required for registration." };
        }

        // Check for existing records using the cleaned phone
        const lookupRef = adminDb.collection('user_lookups').doc(cleanPhone);
        const lookupSnap = await lookupRef.get();
        
        let profileId = '';
        let isExisting = false;
        let existingRoles: string[] = [];

        if (lookupSnap.exists) {
            const lookupData = lookupSnap.data();
            profileId = lookupData?.userKey;
            isExisting = true;
            existingRoles = lookupData?.roles || [lookupData?.role];
        }

        const batch = adminDb.batch();
        const docRef = isExisting ? adminDb.collection('beneficiaries').doc(profileId) : adminDb.collection('beneficiaries').doc();
        if (!isExisting) profileId = docRef.id;

        const beneficiaryData = {
            ...data,
            id: profileId,
            phone: cleanPhone,
            status: data.status || 'Pending',
            addedDate: data.addedDate || new Date().toISOString().split('T')[0],
            createdAt: FieldValue.serverTimestamp(),
            createdById: createdBy.id,
            createdByName: createdBy.name,
            password: data.password || 'password', 
            beneficiaryKey: data.beneficiaryKey || `BEN-${profileId.slice(0, 5).toUpperCase()}`,
        };

        if (isExisting) {
            batch.set(docRef, beneficiaryData, { merge: true });
        } else {
            batch.set(docRef, beneficiaryData);
        }

        // Mirror to 'users' collection for session management
        const userRef = adminDb.collection('users').doc(profileId);
        const userUpdate: any = {
            ...beneficiaryData,
            loginId: cleanPhone,
            userKey: profileId,
            linkedBeneficiaryId: profileId,
        };
        // Ensure we don't overwrite role if it's already Admin/User/Donor
        if (!isExisting) userUpdate.role = 'Beneficiary';
        
        batch.set(userRef, userUpdate, { merge: true });

        // Register/Update in 'user_lookups'
        const roles = Array.from(new Set([...existingRoles, 'Beneficiary']));
        const lookupData = {
            userKey: profileId,
            role: roles[0], 
            roles: roles,
            phone: cleanPhone,
            name: data.name,
            email: data.email || ''
        };
        batch.set(lookupRef, lookupData, { merge: true });

        await batch.commit();

        await notifyAdminUsersInAppAction({
            title: 'New Beneficiary Registered',
            body: `${data.name} was registered by ${createdBy.name}`,
            module: 'beneficiaries',
            linkUrl: `/beneficiaries?id=${profileId}`
        });

        revalidatePath('/beneficiaries');
        return { 
            success: true, 
            message: isExisting ? `Linked to existing identity '${data.name}'.` : 'Beneficiary Record Registered & Identity Synchronized.', 
            id: profileId 
        };
    } catch (error: any) {
        console.error("Error Creating Beneficiary:", error);
        return { success: false, message: `Registration Failed: ${error.message}` };
    }
}


export async function updateMasterBeneficiaryAction(
    beneficiaryId: string, 
    data: Partial<Beneficiary>, 
    updatedBy: {id: string, name: string}
): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
    
    try {
        const masterBeneficiaryRef = adminDb.collection('beneficiaries').doc(beneficiaryId);
        const oldSnap = await masterBeneficiaryRef.get();
        const oldData = oldSnap.exists ? oldSnap.data() : {};

        const cleanPhone = data.phone?.trim().replace(/\D/g, '').slice(-10);
        const oldPhone = oldData?.phone?.trim().replace(/\D/g, '').slice(-10);

        const { zakatAllocation, kitAmount, status, ...masterData } = data;
        
        const updatePayload: any = {
            ...masterData,
            updatedAt: FieldValue.serverTimestamp(),
            updatedById: updatedBy.id,
            updatedByName: updatedBy.name,
        };

        if (cleanPhone) updatePayload.phone = cleanPhone;
        if (status) updatePayload.status = status;

        const batch = adminDb.batch();
        batch.set(masterBeneficiaryRef, updatePayload, { merge: true });

        // Update Mirrored User
        batch.set(adminDb.collection('users').doc(beneficiaryId), {
            ...updatePayload,
            loginId: cleanPhone || oldPhone,
            role: 'Beneficiary',
            telegramChatId: data.telegramChatId || oldData?.telegramChatId || '',
            email: data.email || oldData?.email || ''
        }, { merge: true });

        // Handle Lookup Synchronization
        const lookupUpdate: any = {
            userKey: beneficiaryId,
            role: 'Beneficiary',
            phone: cleanPhone || oldPhone,
            name: data.name || oldData?.name,
            email: data.email || oldData?.email || ''
        };

        if (cleanPhone && cleanPhone !== oldPhone) {
            // Delete old lookup if it exists
            if (oldPhone) batch.delete(adminDb.collection('user_lookups').doc(oldPhone));
            // Create new lookup
            batch.set(adminDb.collection('user_lookups').doc(cleanPhone), lookupUpdate);
        } else if (cleanPhone && !oldPhone) {
             batch.set(adminDb.collection('user_lookups').doc(cleanPhone), lookupUpdate);
        } else {
            // Update name/email in current lookup
            batch.set(adminDb.collection('user_lookups').doc(oldPhone || cleanPhone), lookupUpdate, { merge: true });
        }

        await batch.commit();
        
        await notifyAdminUsersInAppAction({
            title: 'Beneficiary Record Updated',
            body: `${data.name || oldData?.name} profile updated by ${updatedBy.name}`,
            module: 'beneficiaries',
            linkUrl: `/beneficiaries?id=${beneficiaryId}`
        });
        
        // Log Audit
        const changes = generateChanges(oldData, updatePayload);
        if (changes.length > 0) {
            await recordAuditLogAction({
                module: 'beneficiaries',
                targetId: beneficiaryId,
                action: 'Update',
                description: `Manual update to master profile for ${oldData?.name || beneficiaryId}`,
                changes,
                performedBy: updatedBy,
                timestamp: new Date().toISOString()
            });
        }

        revalidatePath(`/beneficiaries/${beneficiaryId}`);
        revalidatePath('/beneficiaries');
        return { success: true, message: `Beneficiary Master Record Synchronized System-Wide.` };
    } catch (error: any) {
        console.error("Error Updating Master Beneficiary:", error);
        return { success: false, message: `Update Failed: ${error.message}` };
    }
}


/**
 * Robust server-side action to upsert a beneficiary within an initiative context.
 * Performs real-time reconciliation of target goals and audit trails.
 */
export async function upsertInitiativeBeneficiaryAction(
    initiativeType: 'campaign' | 'lead',
    initiativeId: string,
    beneficiaryData: Partial<Beneficiary> & { id: string },
    updatedBy: { id: string, name: string }
): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };

    try {
        const collectionName = initiativeType === 'campaign' ? 'campaigns' : 'leads';
        const masterRef = adminDb.collection('beneficiaries').doc(beneficiaryData.id);
        const subRef = adminDb.doc(`${collectionName}/${initiativeId}/beneficiaries/${beneficiaryData.id}`);
        const initiativeRef = adminDb.collection(collectionName).doc(initiativeId);

        await adminDb.runTransaction(async (transaction: any) => {
            const masterSnap = await transaction.get(masterRef);
            const initiativeSnap = await transaction.get(initiativeRef);
            const subSnap = await transaction.get(subRef);

            if (!initiativeSnap.exists) throw new Error(`${initiativeType} not found.`);

            const { status, kitAmount, zakatAllocation, itemCategoryId, itemCategoryName, verificationStatus, ...masterFields } = beneficiaryData;
            
            // 1. Update Master Profile
            const masterStatusToSave = status === 'Given' ? 'Verified' : (status || 'Pending');
            const isNewSublink = !subSnap.exists;
            const masterPayload: any = {
                ...masterFields,
                status: masterStatusToSave,
                updatedAt: FieldValue.serverTimestamp(),
                updatedById: updatedBy.id,
                updatedByName: updatedBy.name,
            };
            if (isNewSublink) {
                masterPayload.initiativeCount = FieldValue.increment(1);
            }
            transaction.set(masterRef, masterPayload, { merge: true });

            // 2. Update Initiative-Specific Record
            // Explicitly coerce numeric fields to 0 if they are undefined or null
            const initiativeBeneficiaryData = {
                ...beneficiaryData,
                kitAmount: (kitAmount !== undefined && kitAmount !== null) ? Number(kitAmount) : 0,
                zakatAllocation: (zakatAllocation !== undefined && zakatAllocation !== null) ? Number(zakatAllocation) : 0,
                verificationStatus: masterStatusToSave,
                updatedAt: FieldValue.serverTimestamp(),
                updatedById: updatedBy.id,
                updatedByName: updatedBy.name,
            };
            transaction.set(subRef, initiativeBeneficiaryData, { merge: true });

            // 3. Adjust Initiative Total Goal if this is a new link or amount changed
            const oldAmount = subSnap.exists ? (subSnap.data()?.kitAmount || 0) : 0;
            const currentAmount = (kitAmount !== undefined && kitAmount !== null) ? Number(kitAmount) : 0;
            const diff = currentAmount - oldAmount;
            
            if (diff !== 0) {
                const currentInitiative = initiativeSnap.data() as Campaign | Lead;
                const newTarget = (currentInitiative.targetAmount || 0) + diff;
                transaction.update(initiativeRef, { targetAmount: newTarget, updatedAt: FieldValue.serverTimestamp() });
            }

            // Record Audit (Transaction safe logging is complex with server actions, we do it after success)
        });

        // Audit Logging after transaction success
        const changes = generateChanges({}, beneficiaryData); // Simplified for now as it's an upsert
        await recordAuditLogAction({
            module: 'beneficiaries',
            targetId: beneficiaryData.id,
            action: 'Upsert',
            description: `Upserted beneficiary in ${initiativeType} ${initiativeId}`,
            changes,
            performedBy: updatedBy,
            timestamp: new Date().toISOString()
        });

        revalidatePath(`/beneficiaries/${beneficiaryData.id}`);
        const pathPrefix = initiativeType === 'campaign' ? 'campaign-members' : 'leads-members';
        const publicPrefix = initiativeType === 'campaign' ? 'campaign-public' : 'leads-public';
        revalidatePath(`/${pathPrefix}/${initiativeId}/beneficiaries`);
        revalidatePath(`/${pathPrefix}/${initiativeId}/summary`);
        revalidatePath(`/${publicPrefix}/${initiativeId}/summary`);
        
        if (initiativeType === 'lead') {
            const { recalculateLeadGoalAction } = await import('@/app/leads-members/actions');
            await recalculateLeadGoalAction(initiativeId);
        } else {
            await syncInitiativeCollectedTotals(adminDb, [{ linkId: initiativeId, linkType: initiativeType, linkName: '', amount: 0 }]);
        }
        
        // Notify about beneficiary status change
        try {
            const { notifyBeneficiaryStatusAction } = await import('@/app/messages/actions');
            await notifyBeneficiaryStatusAction(beneficiaryData.id, beneficiaryData.status || 'Verified');
        } catch (e) {
            console.error('Beneficiary notification failed:', e);
        }

        return { success: true, message: 'Beneficiary records synchronized successfully.' };
    } catch (error: any) {
        console.error("Update Failed:", error);
        return { success: false, message: `Update Failed: ${error.message}` };
    }
}

export async function bulkUpdateMasterBeneficiaryStatusAction(
    ids: string[], 
    newStatus: Beneficiary['status'], 
    updatedBy: {id: string, name: string}
): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };

    try {
        const CHUNK_SIZE = 100;
        for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
            const chunk = ids.slice(i, i + CHUNK_SIZE);
            const batch = adminDb.batch();

            for (const id of chunk) {
                const masterRef = adminDb.collection('beneficiaries').doc(id);
                batch.update(masterRef, { 
                    status: newStatus,
                    updatedAt: FieldValue.serverTimestamp(),
                    updatedById: updatedBy.id,
                    updatedByName: updatedBy.name,
                });
            }
            await batch.commit();
        }

        revalidatePath('/beneficiaries');
        return { success: true, message: `Successfully Updated ${ids.length} Profiles.` };
    } catch (error: any) {
        console.error("Bulk Verification Update Failed:", error);
        return { success: false, message: `Bulk Update Failed: ${error.message}` };
    }
}

export async function bulkUpdateBeneficiaryVettingAction(
    ids: string[],
    newStatus: Beneficiary['status'],
    updatedBy: { id: string, name: string },
    initiativeContext?: { type: 'campaign' | 'lead', id: string }
): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };

    try {
        const CHUNK_SIZE = 50; 
        for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
            const chunk = ids.slice(i, i + CHUNK_SIZE);
            const batch = adminDb.batch();

            for (const id of chunk) {
                const masterRef = adminDb.collection('beneficiaries').doc(id);
                batch.update(masterRef, { 
                    status: newStatus,
                    updatedAt: FieldValue.serverTimestamp(),
                    updatedById: updatedBy.id,
                    updatedByName: updatedBy.name,
                });

                if (initiativeContext) {
                    const collectionName = initiativeContext.type === 'campaign' ? 'campaigns' : 'leads';
                    const initiativeSubRef = adminDb.doc(`${collectionName}/${initiativeContext.id}/beneficiaries/${id}`);
                    batch.update(initiativeSubRef, { 
                        verificationStatus: newStatus 
                    });
                }
            }
            await batch.commit();
        }

        revalidatePath('/beneficiaries');
        if (initiativeContext) {
            revalidatePath(`/${initiativeContext.type === 'campaign' ? 'campaign-members' : 'leads-members'}/${initiativeContext.id}/beneficiaries`);
            if (initiativeContext.type === 'lead') {
                const { recalculateLeadGoalAction } = await import('@/app/leads-members/actions');
                await recalculateLeadGoalAction(initiativeContext.id);
            }
        }
        
        return { success: true, message: `Successfully Updated ${ids.length} Profiles.` };
    } catch (error: any) {
        console.error("Bulk Verification Sync Failed:", error);
        return { success: false, message: `Update Failed: ${error.message}` };
    }
}

export async function bulkUpdateMasterZakatAction(
    ids: string[],
    isEligible: boolean,
    updatedBy: {id: string, name: string}
): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };

    try {
        const CHUNK_SIZE = 100;
        for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
            const chunk = ids.slice(i, i + CHUNK_SIZE);
            const batch = adminDb.batch();

            for (const id of chunk) {
                const masterRef = adminDb.collection('beneficiaries').doc(id);
                batch.update(masterRef, { 
                    isEligibleForZakat: isEligible,
                    updatedAt: FieldValue.serverTimestamp(),
                    updatedById: updatedBy.id,
                    updatedByName: updatedBy.name,
                });
            }
            await batch.commit();
        }

        revalidatePath('/beneficiaries');
        return { success: true, message: `Successfully Updated ${ids.length} Profiles.` };
    } catch (error: any) {
        console.error("Bulk Zakat Update Failed:", error);
        return { success: false, message: `Bulk Update Failed: ${error.message}` };
    }
}

export async function bulkUpdateInitiativeBeneficiaryStatusAction(
    initiativeType: 'campaign' | 'lead',
    initiativeId: string,
    ids: string[],
    newStatus: Beneficiary['status']
): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) {
        return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
    }

    try {
        const collectionName = initiativeType === 'campaign' ? 'campaigns' : 'leads';
        const CHUNK_SIZE = 400;
        
        for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
            const chunk = ids.slice(i, i + CHUNK_SIZE);
            const batch = adminDb.batch();
            
            for (const id of chunk) {
                const docRef = adminDb.doc(`${collectionName}/${initiativeId}/beneficiaries/${id}`);
                batch.update(docRef, { status: newStatus });
            }
            await batch.commit();
        }

        revalidatePath(`/${collectionName}-members/${initiativeId}/beneficiaries`);
        revalidatePath(`/${collectionName}-members/${initiativeId}/summary`);
        revalidatePath(`/${collectionName}-public/${initiativeId}/summary`);
        if (initiativeType === 'lead') {
            const { recalculateLeadGoalAction } = await import('@/app/leads-members/actions');
            await recalculateLeadGoalAction(initiativeId);
        } else {
            await syncInitiativeCollectedTotals(adminDb, [{ linkId: initiativeId, linkType: 'campaign', linkName: '', amount: 0 }]);
        }
        return { success: true, message: `Successfully Updated ${ids.length} Recipients.` };
    } catch (error: any) {
        console.error("Bulk Disbursement Update Failed:", error);
        return { success: false, message: `Bulk Update Failed: ${error.message}` };
    }
}

export async function bulkImportBeneficiariesAction(
    records: Partial<Beneficiary>[], 
    createdBy: {id: string, name: string},
    initiativeContext?: { type: 'campaign' | 'lead', id: string }
): Promise<{ success: boolean; message: string; count: number }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE, count: 0 };

    try {
        const batch = adminDb.batch();
        let count = 0;
        let totalKitAmountChange = 0;

        for (const record of records) {
            const masterRef = record.id ? adminDb.collection('beneficiaries').doc(record.id) : adminDb.collection('beneficiaries').doc();
            const id = masterRef.id;
            
            const masterData = {
                ...record,
                id,
                status: record.status || 'Verified', 
                addedDate: record.addedDate || new Date().toISOString().split('T')[0],
                createdAt: record.createdAt || FieldValue.serverTimestamp(),
                createdById: record.createdById || createdBy.id,
                createdByName: record.createdByName || createdBy.name,
                updatedAt: FieldValue.serverTimestamp(),
                updatedById: createdBy.id,
                updatedByName: createdBy.name,
            };

            const { kitAmount, zakatAllocation, ...cleanMaster } = masterData as any;
            batch.set(masterRef, cleanMaster, { merge: true });

            if (initiativeContext) {
                const collectionName = initiativeContext.type === 'campaign' ? 'campaigns' : 'leads';
                const subRef = adminDb.doc(`${collectionName}/${initiativeContext.id}/beneficiaries/${id}`);
                
                const initiativeData = {
                    ...masterData,
                    kitAmount: Number(kitAmount) || 0,
                    zakatAllocation: Number(zakatAllocation) || 0,
                    verificationStatus: masterData.status,
                    status: (record as any).status || 'Pending' 
                };
                
                batch.set(subRef, initiativeData, { merge: true });
                totalKitAmountChange += (Number(kitAmount) || 0);
            }
            count++;
        }

        if (initiativeContext && totalKitAmountChange !== 0) {
            const collectionName = initiativeContext.type === 'campaign' ? 'campaigns' : 'leads';
            const initiativeRef = adminDb.collection(collectionName).doc(initiativeContext.id);
            batch.update(initiativeRef, { 
                targetAmount: FieldValue.increment(totalKitAmountChange),
                updatedAt: FieldValue.serverTimestamp()
            });
        }

        await batch.commit();

        if (initiativeContext) {
            await syncInitiativeCollectedTotals(adminDb, [{ linkId: initiativeContext.id, linkType: initiativeContext.type, linkName: '', amount: 0 }]);
        }

        revalidatePath('/beneficiaries');
        if (initiativeContext) {
            const path = initiativeContext.type === 'campaign' ? 'campaign-members' : 'leads-members';
            revalidatePath(`/${path}/${initiativeContext.id}/beneficiaries`);
            revalidatePath(`/${path}/${initiativeContext.id}/summary`);
        }
        
        return { success: true, message: `Successfully Registered/Updated ${count} Records and reconciled initiative goals.`, count };
    } catch (error: any) {
        console.error("Bulk Import Failed:", error);
        return { success: false, message: `Import Failed: ${error.message}`, count: 0 };
    }
}

export async function updateInitiativeBeneficiaryDetailsAction(
    initiativeType: 'campaign' | 'lead',
    initiativeId: string,
    beneficiaryId: string,
    data: Partial<Beneficiary>
): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) {
        return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
    }
    
    try {
        const collectionName = initiativeType === 'campaign' ? 'campaigns' : 'leads';
        const docRef = adminDb.doc(`${collectionName}/${initiativeId}/beneficiaries/${beneficiaryId}`);
        await docRef.set(data, { merge: true });

        if (
            data.kitAmount !== undefined ||
            data.zakatAllocation !== undefined ||
            data.isEligibleForZakat !== undefined ||
            data.status !== undefined
        ) {
            await syncInitiativeCollectedTotals(adminDb, [
                { linkId: initiativeId, linkName: '', linkType: initiativeType, amount: 0 }
            ]);
            const memberBase = initiativeType === 'campaign' ? `/campaign-members/${initiativeId}` : `/leads-members/${initiativeId}`;
            const publicBase = initiativeType === 'campaign' ? `/campaign-public/${initiativeId}` : `/leads-public/${initiativeId}`;
            revalidatePath(initiativeType === 'campaign' ? '/campaign-members' : '/leads-members');
            revalidatePath(`${memberBase}/summary`);
            revalidatePath(`${publicBase}/summary`);
            revalidatePath('/dashboard');
            revalidatePath('/donations/summary');
        }

        revalidatePath(`/beneficiaries/${beneficiaryId}`);
        revalidatePath(`/${collectionName}/${initiativeId}/beneficiaries`);

        return { success: true, message: 'Initiative-Specific Details Registered.' };
    } catch (error: any) {
        console.error("Error Updating Initiative Beneficiary:", error);
        return { success: false, message: `Update Failed: ${error.message}` };
    }
}

export async function updateBeneficiaryStatusInInitiativeAction(
    initiativeType: 'campaign' | 'lead',
    initiativeId: string,
    beneficiaryId: string,
    newStatus: Beneficiary['status']
): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) {
        return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
    }

    const collectionName = initiativeType === 'campaign' ? 'campaigns' : 'leads';
    const docPath = `${collectionName}/${initiativeId}/beneficiaries/${beneficiaryId}`;

    try {
        const docRef = adminDb.doc(docPath);
        await docRef.set({ status: newStatus || 'Pending' }, { merge: true });

        if (initiativeType === 'lead') {
            const { recalculateLeadGoalAction } = await import('@/app/leads-members/actions');
            await recalculateLeadGoalAction(initiativeId);
        } else {
            await syncInitiativeCollectedTotals(adminDb, [{ linkId: initiativeId, linkType: 'campaign', linkName: '', amount: 0 }]);
        }

        revalidatePath(`/beneficiaries/${beneficiaryId}`);
        revalidatePath(`/${collectionName === 'campaigns' ? 'campaign-members' : 'leads-members'}/${initiativeId}/summary`);
        return { success: true, message: 'Disbursement Status Updated Successfully.' };
    } catch (error: any) {
        console.error("Error Updating Disbursement Status:", error);
        return { success: false, message: `Update Failed: ${error.message}` };
    }
}

export async function deleteBeneficiaryAction(beneficiaryId: string): Promise<{ success: boolean; message: string }> {
    const { adminDb, adminStorage } = getAdminServices();
    if (!adminDb || !adminStorage) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
    
    try {
        const batch = adminDb.batch();
        const masterRef = adminDb.collection('beneficiaries').doc(beneficiaryId);

        // Find every instance of this beneficiary in initiatives to adjust goals
        const subquery = await adminDb.collectionGroup('beneficiaries').where('id', '==', beneficiaryId).get();
        const affectedLinks: DonationLink[] = [];
        
        for (const subDoc of subquery.docs) {
            const data = subDoc.data() as Beneficiary;
            const pathParts = subDoc.ref.path.split('/');
            const initiativeType = pathParts[0] === 'campaigns' ? 'campaign' : 'lead';
            const initiativeId = pathParts[1];
            
            const initiativeRef = adminDb.collection(pathParts[0]).doc(initiativeId);
            batch.update(initiativeRef, { 
                targetAmount: FieldValue.increment(-(data.kitAmount || 0)),
                updatedAt: FieldValue.serverTimestamp()
            });
            batch.delete(subDoc.ref);
            affectedLinks.push({ linkId: initiativeId, linkType: initiativeType, linkName: '', amount: 0 });
        }

        batch.delete(masterRef);

        const bucket = adminStorage.bucket();
        await bucket.deleteFiles({ prefix: `beneficiaries/${beneficiaryId}/` }).catch(() => {});

        await batch.commit();

        if (affectedLinks.length > 0) {
            await syncInitiativeCollectedTotals(adminDb, affectedLinks);
            const leadLinks = affectedLinks.filter(l => l.linkType === 'lead');
            if (leadLinks.length > 0) {
                const { recalculateLeadGoalAction } = await import('@/app/leads-members/actions');
                for (const link of leadLinks) {
                    await recalculateLeadGoalAction(link.linkId);
                }
            }
        }

        revalidatePath('/beneficiaries');
        revalidatePath('/dashboard');
        return { success: true, message: 'Beneficiary permanently removed and totals reconciled.' };
    } catch (error: any) {
        console.error("Deletion Failed:", error);
        return { success: false, message: `Removal Failed: ${error.message}` };
    }
}

export async function syncMasterBeneficiaryListAction(): Promise<{ success: boolean; message: string; addedCount: number; }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) {
        return { success: false, message: ADMIN_SDK_ERROR_MESSAGE, addedCount: 0 };
    }
    
    try {
        const batch = adminDb.batch();
        let addedCount = 0;
        
        const masterBeneficiariesSnap = await adminDb.collection('beneficiaries').get();
        const masterIds = new Set(masterBeneficiariesSnap.docs.map((d: any) => d.id));
        const initiativeCounts: Record<string, number> = {};

        const campaignsSnap = await adminDb.collection('campaigns').get();
        for (const campaignDoc of campaignsSnap.docs) {
            const campaignBeneficiariesSnap = await adminDb.collection(`campaigns/${campaignDoc.id}/beneficiaries`).get();
            for (const benDoc of campaignBeneficiariesSnap.docs) {
                initiativeCounts[benDoc.id] = (initiativeCounts[benDoc.id] || 0) + 1;
                if (!masterIds.has(benDoc.id)) {
                    const masterRef = adminDb.collection('beneficiaries').doc(benDoc.id);
                    const sanitizedData = benDoc.data();
                    delete sanitizedData.kitAmount;
                    delete sanitizedData.itemCategoryId;
                    delete sanitizedData.itemCategoryName;
                    delete sanitizedData.zakatAllocation;
                    
                    batch.set(masterRef, { ...sanitizedData, status: 'Verified' }, { merge: true });
                    masterIds.add(benDoc.id); 
                    addedCount++;
                }
            }
        }
        
        const leadsSnap = await adminDb.collection('leads').get();
        for (const leadDoc of leadsSnap.docs) {
            const leadBeneficiariesSnap = await adminDb.collection(`leads/${leadDoc.id}/beneficiaries`).get();
            for (const benDoc of leadBeneficiariesSnap.docs) {
                initiativeCounts[benDoc.id] = (initiativeCounts[benDoc.id] || 0) + 1;
                if (!masterIds.has(benDoc.id)) {
                    const masterRef = adminDb.collection('beneficiaries').doc(benDoc.id);
                    const sanitizedData = benDoc.data();
                    delete sanitizedData.kitAmount;
                    delete sanitizedData.itemCategoryId;
                    delete sanitizedData.itemCategoryName;
                    delete sanitizedData.zakatAllocation;

                    batch.set(masterRef, { ...sanitizedData, status: 'Verified' }, { merge: true });
                    masterIds.add(benDoc.id);
                    addedCount++;
                }
            }
        }

        // Update initiativeCount on all master beneficiaries
        for (const masterDoc of masterBeneficiariesSnap.docs) {
            const count = initiativeCounts[masterDoc.id] || 0;
            batch.update(masterDoc.ref, { initiativeCount: count });
        }

        await batch.commit();

        revalidatePath('/beneficiaries');
        return { success: true, message: `Synchronization Complete. Discovered ${addedCount} New Registry Entries. Recalculated repeat metrics.`, addedCount };

    } catch (error: any) {
        console.error("Error Syncing Master List:", error);
        return { success: false, message: `Sync Failed: ${error.message}`, addedCount: 0 };
    }
}
