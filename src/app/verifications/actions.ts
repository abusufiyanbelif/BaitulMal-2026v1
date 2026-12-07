'use server';
 
 import { getAdminServices } from '@/lib/firebase-admin-sdk';
 import { revalidatePath } from 'next/cache';
 import type { PendingVerification, Beneficiary, Donation, Donor, Campaign, Lead } from '@/lib/types';
 import { FieldValue, Timestamp } from 'firebase-admin/firestore';
 import { bulkRecalculateInitiativeTotalsAction, syncInitiativeCollectedTotals, syncInitiativeLinkMetadataAdmin } from '@/app/donations/actions';
import { recordAuditLogAction } from '@/app/audit/actions';
import { generateChanges } from '@/lib/utils';
import { resolveServerBaseUrl } from '@/lib/app-url';

async function getVerificationBaseUrl(adminDb: any): Promise<string> {
    let configuredUrl: string | undefined;
    try {
        const resourceSnap = await adminDb.collection('settings').doc('resources').get();
        if (resourceSnap.exists) {
            configuredUrl = resourceSnap.data()?.baseUrl;
        }
    } catch {}
    return resolveServerBaseUrl(configuredUrl);
}
 
 const ADMIN_SDK_ERROR_MESSAGE = 'Operational Failure: Administrative Services Unavailable.';
 
 /**
  * Mock helper for WhatsApp notifications.
  * In a production environment, this would integrate with Twilio or WhatsApp Business API.
  */
 import { 
    sendWhatsAppAction, 
    notifyLeadAction, 
    notifyCampaignAction, 
    notifyDonationVerifiedAction, 
    notifyBeneficiaryStatusAction,
    notifyApprovalFinalizedAction,
    notifyVerificationUpdateAction,
    sendTelegramAction
} from '@/app/messages/actions';
 
 /**
  * Deeply serializes Firestore data by converting Timestamps to ISO strings.
  * This is required because Next.js Server Actions cannot return non-plain objects like Timestamps.
  */
 function serializeForClient(data: any): any {
     if (data === null || data === undefined) return data;
     
     // Handle Firestore Timestamp (Admin SDK)
     if (typeof data.toDate === 'function') {
         return data.toDate().toISOString();
     }
     
     // Handle Date objects
     if (data instanceof Date) {
         return data.toISOString();
     }
 
     // Handle Array
     if (Array.isArray(data)) {
         return data.map(serializeForClient);
     }
 
     // Handle Plain Object
     if (typeof data === 'object' && data.constructor === Object) {
         const serialized: any = {};
         for (const key in data) {
             if (Object.prototype.hasOwnProperty.call(data, key)) {
                 serialized[key] = serializeForClient(data[key]);
             }
         }
         return serialized;
     }
 
     return data;
 }
 
 export async function requestVerificationAction(
     verificationData: Omit<PendingVerification, 'id' | 'createdAt' | 'updatedAt' | 'status' | 'assignedVerifierIds'>
 ) {
     const { adminDb } = getAdminServices();
     if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
 
     try {
         const verificationsRef = adminDb.collection('pending_verifications');
 
         // --- CONFLICT CHECK ---
         // Prevent multiple pending requests for the same record
         const existingSnap = await verificationsRef
             .where('targetId', '==', verificationData.targetId)
             .where('status', 'in', ['Pending', 'Partially Approved'])
             .limit(1)
             .get();
 
         if (!existingSnap.empty) {
             return { 
                 success: false, 
                 message: 'Conflict: A change request for this record is already awaiting approval. Please resolve the existing request first.' 
             };
         }
 
         const newDoc = verificationsRef.doc();
         
         const payload: PendingVerification = {
            targetId: verificationData.targetId,
            targetCollection: verificationData.targetCollection,
            revalidatePath: verificationData.revalidatePath,
            newValue: verificationData.newValue,
            originalValue: verificationData.originalValue,
            requestedBy: verificationData.requestedBy,
            assignedVerifiers: verificationData.assignedVerifiers,
            module: verificationData.module,
            description: verificationData.description,
            id: newDoc.id,
            assignedVerifierIds: verificationData.assignedVerifiers.map((v: { id: string }) => v.id),
            status: 'Pending',
            requesterComment: verificationData.requesterComment || '',
            approverComments: [],
            createdAt: Timestamp.now() as any,
            updatedAt: Timestamp.now() as any,
        } as PendingVerification;
 
         await newDoc.set(payload);

        let sentCount = 0;
        let failCount = 0;
 
        // Notify assigned verifiers
        for (const verifier of payload.assignedVerifiers) {
            try {
                const verifierSnap = await adminDb.collection('users').doc(verifier.id).get();
                const verifierPhone = verifierSnap.data()?.phone;
                
                // Get Base URL
                const baseUrl = await getVerificationBaseUrl(adminDb);

                const targetCaseId = (payload.newValue as any)?.caseId || (payload.originalValue as any)?.caseId || payload.targetId;

                if (verifierPhone && verifierPhone !== 'Unknown') {

                    const notifyResult = await sendWhatsAppAction({
                        to: verifierPhone,
                        templateId: 'verification_request',
                        variables: {
                            verifierName: verifier.name,
                            requesterName: payload.requestedBy.name,
                            purpose: payload.description || 'Data Update',
                            module: payload.module.toUpperCase(),
                            recordId: targetCaseId,
                            caseId: targetCaseId,
                            requestId: payload.id,
                            url: `${baseUrl}/verifications?requestId=${payload.id}`
                        },
                        metadata: {
                            moduleId: payload.module,
                            recordId: payload.targetId,
                            userId: verifier.id,
                            templateId: 'verification_request'
                        },
                        moduleId: payload.module.replace(/s$/, '') as any // Map plurals to singular
                    });
                    
                    if (notifyResult.success) sentCount++;
                    else failCount++;
                }
                
                const verifierData = verifierSnap.data();
                const verifierTelegramId = verifierData?.telegramChatId;
                const verifierBotToken = verifierData?.customTelegramBotToken;
                
                if (verifierTelegramId) {
                    const baseUrl = await getVerificationBaseUrl(adminDb);

                    await sendTelegramAction({
                        message: `🔔 *New Verification Request*\n\n*Module:* ${payload.module.toUpperCase()}\n*Case / Record ID:* ${targetCaseId}\n*Requested By:* ${payload.requestedBy.name}\n*Purpose:* ${payload.description || 'Data Update'}\n\n🔗 Review: ${baseUrl}/verifications?requestId=${payload.id}`,
                        chatId: verifierTelegramId,
                        moduleId: payload.module.replace(/s$/, '') as any,
                        configOverride: verifierBotToken ? { telegramBotToken: verifierBotToken } : undefined,
                        richData: {
                            title: 'Data Verification Request',
                            cause: payload.description || 'System Data Update',
                            purpose: payload.module.toUpperCase(),
                            oldData: payload.originalValue,
                            newData: payload.newValue,
                            actionUrl: `${baseUrl}/verifications?requestId=${payload.id}`
                        }
                    });
                }

            } catch (notifyError) {
                failCount++;
                console.error(`Failed to process notification for verifier ${verifier.id}:`, notifyError);
            }
        }

        // --- NEW: Notify the whole group about the request ---
        try {
            await notifyVerificationUpdateAction({
                request: payload,
                action: 'REQUEST',
                performedBy: payload.requestedBy
            });
        } catch (e) {}

        revalidatePath(payload.revalidatePath);
        
        const notificationStatus = failCount === 0 
            ? `All ${sentCount} notifications dispatched.`
            : sentCount > 0 
                ? `${sentCount} sent, ${failCount} skipped or failed.`
                : `Automated notifications were skipped (disabled or unavailable).`;

        return { 
            success: true, 
            message: `Verification Dispatched. ${notificationStatus}` 
        };
    } catch (error: any) {
        console.error('Request Verification Error:', error);
        return { success: false, message: `Dispatch Failed: ${error.message}` };
    }
}

/**
 * Removes any pending verification requests for a specific target.
 * Useful when an Admin bypasses verification and applies changes directly.
 */
export async function cleanupPendingVerificationsAction(targetId: string) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };

    try {
        const verificationsRef = adminDb.collection('pending_verifications');
        const existingSnap = await verificationsRef
            .where('targetId', '==', targetId)
            .where('status', 'in', ['Pending', 'Partially Approved'])
            .get();

        if (existingSnap.empty) return { success: true, count: 0 };

        const batch = adminDb.batch();
        existingSnap.docs.forEach(doc => {
            batch.delete(doc.ref);
        });
        await batch.commit();

        revalidatePath('/verifications');
        return { success: true, count: existingSnap.size };
    } catch (error: any) {
        return { success: false, message: error.message || 'Failed to cleanup pending verifications.' };
    }
}
 
 export async function approveVerificationAction(
     requestId: string,
     verifierId: string,
     comment?: string
 ) {
     const { adminDb } = getAdminServices();
     if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
 
     try {
         const docRef = adminDb.doc(`pending_verifications/${requestId}`);
         const docSnap = await docRef.get();
 
         if (!docSnap.exists) return { success: false, message: 'Request Not Found.' };
 
         const request = docSnap.data() as PendingVerification;
         
         // --- SAFETY CHECK: Prevent Self-Approval ---
         if (request.requestedBy.id === verifierId) {
             return { success: false, message: 'Organization Safety: Self-approval of modifications is strictly prohibited.' };
         }
         
         // Update this specific verifier's status
         let verifierFound = false;
         const updatedVerifiers = (request.assignedVerifiers || []).map(v => {
             if (v.id === verifierId) {
                 verifierFound = true;
                 return { ...v, status: 'Approved' as const, updatedAt: Timestamp.now() };
             }
             return v;
         });
 
         const updatedApproverComments = [
             ...(request.approverComments || []),
             {
                 verifierId,
                 verifierName: updatedVerifiers.find(v => v.id === verifierId)?.name || 'Verifier',
                 comment: comment || 'Verified',
                 status: 'Approved' as const,
                 updatedAt: Timestamp.now()
             }
         ];
 
         if (!verifierFound) {
             return { success: false, message: 'Unauthorized: You are not assigned to verify this specific request.' };
         }
 
         let minApprovalsRequired = 1;
         const configMap: Record<string, string> = {
             'leads': 'lead_config',
             'campaigns': 'campaign_config',
             'donations': 'donation_config',
             'beneficiaries': 'beneficiary_config',
             'users': 'user_config',
             'donors': 'donor_config'
         };

         const configDocId = configMap[request.module];
         if (configDocId) {
             try {
                 const configSnap = await adminDb.doc(`settings/${configDocId}`).get();
                 if (configSnap.exists) {
                     const configData = configSnap.data();
                     if (configData?.minApprovalsRequired !== undefined) {
                         minApprovalsRequired = Number(configData.minApprovalsRequired) || 1;
                     }
                 }
             } catch (e) {
                 console.error(`Failed to fetch minApprovalsRequired for ${request.module}:`, e);
             }
         }

         const approvedCount = updatedVerifiers.filter(v => v.status === 'Approved').length;
         const allApproved = approvedCount >= minApprovalsRequired || approvedCount >= request.assignedVerifiers.length;
         const status = allApproved ? 'Approved' : 'Partially Approved';
 
         if (allApproved) {
             // Apply the actual changes to the target document.
             const targetRef = adminDb.doc(`${request.targetCollection}/${request.targetId}`);
 
             // Profile modules: use set(merge) to preserve existing fields not in the update payload.
             const profileModules: string[] = ['donors', 'users', 'beneficiaries'];
             if (profileModules.includes(request.module)) {
                 await targetRef.set(request.newValue, { merge: true });
                 
                 // --- SYNC TO MIRROR COLLECTION ---
                 // If we updated 'donors' or 'beneficiaries', we must also update the 'users' mirror.
                 // If we updated 'users', we might need to update 'donors' or 'beneficiaries' depending on the role.
                 if (request.module === 'donors' || request.module === 'beneficiaries') {
                     await adminDb.collection('users').doc(request.targetId).set(request.newValue, { merge: true });
                 } else if (request.module === 'users') {
                     const userSnap = await targetRef.get();
                     const userData = userSnap.data();
                     if (userData?.role === 'Donor') {
                         await adminDb.collection('donors').doc(request.targetId).set(request.newValue, { merge: true });
                     } else if (userData?.role === 'Beneficiary') {
                         await adminDb.collection('beneficiaries').doc(request.targetId).set(request.newValue, { merge: true });
                     }
                 }

                 // --- UPDATE USER LOOKUPS IF PHONE CHANGED ---
                 const oldPhone = (request.originalValue as any)?.phone;
                 const newPhone = (request.newValue as any)?.phone;
                 if (newPhone && oldPhone && newPhone !== oldPhone) {
                     const userSnap = await adminDb.collection('users').doc(request.targetId).get();
                     const userData = userSnap.data();
                     
                     // 1. Delete old lookup
                     await adminDb.collection('user_lookups').doc(oldPhone).delete().catch(() => {});
                     
                     // 2. Create new lookup
                     await adminDb.collection('user_lookups').doc(newPhone).set({
                         userKey: request.targetId,
                         role: userData?.role || 'User',
                         phone: newPhone,
                         name: userData?.name || 'User'
                     }, { merge: true });
                 }
             } else {
                 await targetRef.update(request.newValue);
             }
 
             // --- TRIGGER MODULE-SPECIFIC NOTIFICATIONS ---
             try {
                if (request.module === 'leads') {
                    await notifyLeadAction(request.targetId, 'lead_updated', {
                        actionType: 'Approved Modification',
                        summary: request.description || 'Verified via Approval Workflow',
                        oldData: request.originalValue,
                        newData: request.newValue
                    });
                } else if (request.module === 'campaigns') {
                    await notifyCampaignAction(request.targetId, 'campaign_milestone', {
                        actionType: 'Approved Modification',
                        summary: request.description || 'Verified via Approval Workflow',
                        oldData: request.originalValue,
                        newData: request.newValue
                    });
                } else if (request.module === 'donations') {
                    await notifyDonationVerifiedAction(request.targetId);
                } else if (request.module === 'beneficiaries') {
                    await notifyBeneficiaryStatusAction(request.targetId, (request.newValue as any).status || 'Updated');
                }
             } catch (notifyError) {
                 console.error(`Approval notification failed for ${request.module}:`, notifyError);
             }
 
             // Special handling for donations: Trigger recalculation of initiative totals
             if (request.module === 'donations') {
                 await bulkRecalculateInitiativeTotalsAction();
             }

             // Special handling for campaigns & leads: sync linked donation metadata, storage folder if Case ID changed & recalculate collected totals
             if (request.module === 'campaigns' || request.module === 'leads') {
                 const initType = request.module === 'campaigns' ? 'campaign' : 'lead';
                 const oldCaseId = typeof (request.originalValue as any)?.caseId === 'string' ? (request.originalValue as any).caseId.trim() : '';
                 const newCaseId = typeof (request.newValue as any)?.caseId === 'string' ? (request.newValue as any).caseId.trim() : '';
                 if (newCaseId && newCaseId !== oldCaseId) {
                     try {
                         const { renameStorageFolderAction } = await import('@/app/settings/data-health/actions');
                         await renameStorageFolderAction(request.module, request.targetId, oldCaseId || undefined, newCaseId);
                     } catch (storageSyncErr) {
                         console.error(`Storage folder rename failed on verification approval for ${request.targetId}:`, storageSyncErr);
                     }
                 }
                 await syncInitiativeLinkMetadataAdmin(adminDb, initType, request.targetId);
                 await syncInitiativeCollectedTotals(adminDb, [{ linkId: request.targetId, linkType: initType, linkName: '', amount: 0 }]);
                 revalidatePath('/campaign-members');
                 revalidatePath('/leads-members');
                 revalidatePath('/campaign-public');
                 revalidatePath('/leads-public');
                 revalidatePath('/public-summary');
                 revalidatePath('/donations');
                 revalidatePath('/donations/summary');
                 revalidatePath('/dashboard');
                 revalidatePath('/analytics');
             }
 
             // Special handling for beneficiaries: Adjust initiative targetAmount & sync Zakat surplus if financial/status fields changed
             if (request.module === 'beneficiaries' && request.targetCollection.includes('/beneficiaries')) {
                 const pathParts = request.targetCollection.split('/');
                 if (pathParts.length >= 2) {
                     const initiativeCollection = pathParts[0];
                     const initiativeId = pathParts[1];
                     const oldVal = (request.originalValue as any) || {};
                     const newVal = (request.newValue as any) || {};
                     const oldKitAmount = Number(oldVal.kitAmount) || 0;
                     const newKitAmount = newVal.kitAmount !== undefined ? Number(newVal.kitAmount) : undefined;
                     const zakatChanged = newVal.zakatAllocation !== undefined || newVal.isEligibleForZakat !== undefined;
                     const statusChanged = newVal.status !== undefined && newVal.status !== oldVal.status;

                     if (newKitAmount !== undefined && newKitAmount !== oldKitAmount) {
                         const diff = newKitAmount - oldKitAmount;
                         await adminDb.collection(initiativeCollection).doc(initiativeId).update({
                             targetAmount: FieldValue.increment(diff),
                             updatedAt: FieldValue.serverTimestamp()
                         });
                     }

                     if ((newKitAmount !== undefined && newKitAmount !== oldKitAmount) || zakatChanged || statusChanged) {
                         await syncInitiativeCollectedTotals(adminDb, [{ 
                             linkId: initiativeId, 
                             linkType: initiativeCollection === 'campaigns' ? 'campaign' : 'lead',
                             linkName: '',
                             amount: 0
                         }]);
                         const memberBase = initiativeCollection === 'campaigns' ? `/campaign-members/${initiativeId}` : `/leads-members/${initiativeId}`;
                         const publicBase = initiativeCollection === 'campaigns' ? `/campaign-public/${initiativeId}` : `/leads-public/${initiativeId}`;
                         revalidatePath(`${memberBase}/summary`);
                         revalidatePath(`${publicBase}/summary`);
                         revalidatePath('/campaign-members');
                         revalidatePath('/leads-members');
                         revalidatePath('/dashboard');
                     }
                 }
             }
 
             // Record Audit Log before deletion
             const changes = generateChanges(request.originalValue, request.newValue);
             await recordAuditLogAction({
                 targetId: request.targetId,
                 targetCollection: request.targetCollection,
                 module: request.module,
                 action: 'APPROVE',
                 description: `Change request finalized: ${request.description}`,
                 performedBy: { id: verifierId, name: updatedVerifiers.find(v => v.id === verifierId)?.name || 'Verifier' },
                 changes: changes,
                 originalValue: request.originalValue,
                 newValue: request.newValue,
                 metadata: {
                     requestId: request.id,
                     requestedBy: request.requestedBy,
                     approvedBy: updatedVerifiers.filter(v => v.status === 'Approved').map(v => ({ id: v.id, name: v.name }))
                 }
             });

             // Notify internal notification groups with full details
             try {
                 await notifyApprovalFinalizedAction({
                     module: request.module,
                     targetId: request.targetId,
                     requestedBy: request.requestedBy.name,
                     approvedBy: updatedVerifiers.find(v => v.id === verifierId)?.name || 'Verifier',
                     changes: changes,
                     description: request.description || 'Data modification approved'
                 });
             } catch (notifyError) {
                 console.error('Failed to notify internal groups of final approval:', notifyError);
             }

            // Update the pending request to Approved status (we no longer delete it to preserve history)
            await docRef.update({
                assignedVerifiers: updatedVerifiers,
                approverComments: updatedApproverComments,
                status: 'Approved',
                updatedAt: Timestamp.now()
            });

            // Clean up any other pending ghost requests for the same targetId
            try {
                const ghostSnap = await adminDb.collection('pending_verifications')
                    .where('targetId', '==', request.targetId)
                    .where('status', 'in', ['Pending', 'Partially Approved'])
                    .get();
                
                if (!ghostSnap.empty) {
                    const batch = adminDb.batch();
                    ghostSnap.docs.forEach(doc => {
                        if (doc.id !== requestId) {
                            batch.update(doc.ref, { 
                                status: 'Superseded',
                                updatedAt: Timestamp.now(),
                                description: `Superseded by approved request ${requestId}`
                            });
                        }
                    });
                    await batch.commit();
                }
            } catch (e) {
                console.error('Failed to cleanup ghost pending verifications:', e);
            }
            
            // Notify Requester
            try {
                const requesterSnap = await adminDb.collection('users').doc(request.requestedBy.id).get();
                const requesterPhone = requesterSnap.data()?.phone;
                if (requesterPhone && requesterPhone !== 'Unknown') {
                    await sendWhatsAppAction({
                        to: requesterPhone,
                        templateId: 'verification_approved',
                        variables: {
                            requesterName: request.requestedBy.name,
                            module: request.module.toUpperCase(),
                            recordId: request.targetId,
                            purpose: request.description || 'Data Update'
                        },
                        metadata: {
                            moduleId: request.module,
                            recordId: request.targetId,
                            userId: request.requestedBy.id,
                            templateId: 'verification_approved'
                        },
                        moduleId: request.module.replace(/s$/, '') as any
                    });
                }
                
                const requesterData = requesterSnap.data();
                const requesterTelegramId = requesterData?.telegramChatId;
                const requesterBotToken = requesterData?.customTelegramBotToken;

                if (requesterTelegramId) {
                    await sendTelegramAction({
                        message: `✅ *Verification Approved*\n\n*Module:* ${request.module.toUpperCase()}\n*Requested By:* ${request.requestedBy.name}\n*Purpose:* ${request.description || 'Data Update'}`,
                        chatId: requesterTelegramId,
                        moduleId: request.module.replace(/s$/, '') as any,
                        configOverride: requesterBotToken ? { telegramBotToken: requesterBotToken } : undefined
                    });
                }

            } catch (notifyError) {
                console.error('Failed to notify requester of approval:', notifyError);
            }
             
             revalidatePath(request.revalidatePath, 'page');
             revalidatePath('/dashboard', 'layout');
 
             const verifierName = updatedVerifiers.find(v => v.id === verifierId)?.name || 'Verifier';
             return { success: true, message: `Final Approval Granted by ${verifierName}. Records Updated Globally.` };
         } else {
             // Just update the status
             await docRef.update({ 
               assignedVerifiers: updatedVerifiers, 
               status,
               updatedAt: Timestamp.now() 
             });
             
             // --- NEW: Notify group about the partial approval ---
             try {
                 await notifyVerificationUpdateAction({
                     request: { ...request, assignedVerifiers: updatedVerifiers, status },
                     action: 'APPROVE',
                     performedBy: { id: verifierId, name: updatedVerifiers.find(v => v.id === verifierId)?.name || 'Verifier' }
                 });
             } catch (e) {}
             
             return { success: true, message: 'Your Approval has been Recorded. Awaiting Remaining Members.' };
         }
     } catch (error: any) {
         console.error('Approve Verification Error:', error);
         return { success: false, message: `Approval Failed: ${error.message}` };
     }
 }
 
 export async function rejectVerificationAction(
     requestId: string,
     verifierId: string,
     reason?: string
 ) {
     const { adminDb } = getAdminServices();
     if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
 
     try {
         const docRef = adminDb.doc(`pending_verifications/${requestId}`);
         const docSnap = await docRef.get();
 
         if (!docSnap.exists) return { success: false, message: 'Request Not Found.' };
 
         const request = docSnap.data() as PendingVerification;
 
         // If anyone rejects, the whole thing is rejected
          const updatedApproverComments = [
              ...(request.approverComments || []),
              {
                  verifierId,
                  verifierName: (request.assignedVerifiers || []).find(v => v.id === verifierId)?.name || 'Verifier',
                  comment: reason,
                  status: 'Rejected' as const,
                  updatedAt: Timestamp.now()
              }
          ];

          await docRef.update({ 
            status: 'Rejected',
           description: reason ? `Rejected by ${verifierId}: ${reason}` : `Rejected by Member ${verifierId}`,
           updatedAt: Timestamp.now()
         });
 
         // Record Audit Log for Rejection
         await recordAuditLogAction({
             targetId: request.targetId,
             targetCollection: request.targetCollection,
             module: request.module,
             action: 'REJECT',
             description: reason ? `Modification rejected: ${reason}` : 'Modification rejected by verifier.',
             performedBy: { id: verifierId, name: (request.assignedVerifiers || []).find(v => v.id === verifierId)?.name || 'Verifier' },
             changes: generateChanges(request.originalValue, request.newValue),
             originalValue: request.originalValue,
             newValue: request.newValue,
             metadata: {
                 requestId: request.id,
                 requestedBy: request.requestedBy,
                 rejectionReason: reason
             }
         });
 
         // Get Base URL
        const baseUrl = await getVerificationBaseUrl(adminDb);

        // Notify Requester
        try {
            const requesterSnap = await adminDb.collection('users').doc(request.requestedBy.id).get();
            const requesterPhone = requesterSnap.data()?.phone;
            if (requesterPhone && requesterPhone !== 'Unknown') {
                await sendWhatsAppAction({
                    to: requesterPhone,
                    templateId: 'verification_rejected',
                    variables: {
                        requesterName: request.requestedBy.name,
                        module: request.module.toUpperCase(),
                        recordId: request.targetId,
                        reason: reason || 'Criteria not met or data discrepancy found.'
                    },
                    metadata: {
                        moduleId: request.module,
                        recordId: request.targetId,
                        userId: request.requestedBy.id,
                        templateId: 'verification_rejected'
                    },
                    moduleId: request.module.replace(/s$/, '') as any
                });
                
                const requesterData = requesterSnap.data();
                const requesterTelegramId = requesterData?.telegramChatId;
                const requesterBotToken = requesterData?.customTelegramBotToken;

                if (requesterTelegramId) {
                    await sendTelegramAction({
                        message: `❌ *Verification Rejected*\n\n*Module:* ${request.module.toUpperCase()}\n*Requested By:* ${request.requestedBy.name}\n*Reason:* ${reason || 'Criteria not met or data discrepancy found.'}`,
                        chatId: requesterTelegramId,
                        moduleId: request.module.replace(/s$/, '') as any,
                        configOverride: requesterBotToken ? { telegramBotToken: requesterBotToken } : undefined,
                        richData: {
                            title: 'Verification Request Rejected',
                            cause: reason || 'Criteria not met or data discrepancy found.',
                            purpose: request.module.toUpperCase(),
                            oldData: request.originalValue,
                            newData: request.newValue,
                            actionUrl: `${baseUrl}/verifications?requestId=${request.id}`
                        }
                    });
                }
            }
        } catch (notifyError) {
            console.error('Failed to notify requester of rejection:', notifyError);
        }

        // --- NEW: Notify group about the rejection ---
        try {
            await notifyVerificationUpdateAction({
                request: { ...request, status: 'Rejected' },
                action: 'REJECT',
                performedBy: { id: verifierId, name: (request.assignedVerifiers || []).find(v => v.id === verifierId)?.name || 'Verifier' },
                reason
            });
        } catch (e) {}

        revalidatePath(request.revalidatePath);
         return { success: true, message: 'Change Request Rejected.' };
     } catch (error: any) {
         console.error('Reject Verification Error:', error);
         return { success: false, message: `Rejection Failed: ${error.message}` };
     }
 }

 export async function processPortalProfileUpdateAction(
    userId: string,
    userName: string,
    updateData: any
 ) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };

    try {
        const membersSnap = await adminDb.collection('users')
            .where('status', '==', 'Active')
            .where('role', 'in', ['Admin', 'User'])
            .get();

        const assignedVerifiers = membersSnap.docs
            .map((doc: any) => ({
                id: doc.id,
                name: doc.data().name,
                status: 'Pending' as const
            }))
            .filter(v => v.id !== userId);

        if (assignedVerifiers.length === 0) {
           return { success: false, message: 'No Active Team Members Found to verify your request.' };
        }

        const originalSnap = await adminDb.collection('users').doc(userId).get();

        const payload: PendingVerification = {
            id: adminDb.collection('pending_verifications').doc().id,
            targetId: userId,
            targetCollection: 'users',
            revalidatePath: '/profile',
            newValue: updateData,
            originalValue: originalSnap.exists ? originalSnap.data() : null,
            requestedBy: { id: userId, name: userName },
            assignedVerifiers,
            assignedVerifierIds: assignedVerifiers.map((v: { id: string }) => v.id),
            status: 'Pending',
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
            module: 'users',
            description: 'Profile update requested via Supporter Portal.'
        };

        await adminDb.doc(`pending_verifications/${payload.id}`).set(payload);
        
        let sentCount = 0;
        let failCount = 0;
 
        // Notify assigned verifiers (Admins)
        for (const verifier of payload.assignedVerifiers) {
            try {
                const verifierSnap = await adminDb.collection('users').doc(verifier.id).get();
                const verifierPhone = verifierSnap.data()?.phone;
                
                // Get Base URL
                const baseUrl = await getVerificationBaseUrl(adminDb);

                if (verifierPhone && verifierPhone !== 'Unknown') {

                    const notifyResult = await sendWhatsAppAction({
                        to: verifierPhone,
                        templateId: 'portal_profile_update',
                        variables: {
                            verifierName: verifier.name,
                            userName: userName,
                            requestId: payload.id,
                            url: `${baseUrl}/verifications?requestId=${payload.id}`
                        },
                        metadata: {
                            moduleId: 'users',
                            recordId: userId,
                            userId: verifier.id,
                            templateId: 'portal_profile_update'
                        },
                        moduleId: 'user'
                    });
                    
                    const verifierData = verifierSnap.data();
                    const verifierTelegramId = verifierData?.telegramChatId;
                    const verifierBotToken = verifierData?.customTelegramBotToken;
                    
                    if (verifierTelegramId) {
                        await sendTelegramAction({
                            message: `🔔 *New Portal Profile Update Request*\n\n*Requested By:* ${userName}\n\n🔗 Review: ${baseUrl}/verifications?requestId=${payload.id}`,
                            chatId: verifierTelegramId,
                            moduleId: 'user',
                            configOverride: verifierBotToken ? { telegramBotToken: verifierBotToken } : undefined,
                            richData: {
                                title: 'Portal Profile Update Request',
                                cause: 'User requested profile modification via Supporter Portal.',
                                purpose: 'USER PROFILE',
                                oldData: payload.originalValue,
                                newData: payload.newValue,
                                actionUrl: `${baseUrl}/verifications?requestId=${payload.id}`
                            }
                        });
                    }
                    
                    if (notifyResult.success) sentCount++;
                    else failCount++;
                } else {
                    failCount++;
                }
            } catch (notifyError) {
                failCount++;
                console.error(`Failed to notify admin for portal update:`, notifyError);
            }
        }

        const notificationStatus = failCount === 0 
            ? `All ${sentCount} admins notified.`
            : sentCount > 0 
                ? `${sentCount} notified, ${failCount} skipped or failed.`
                : `Automated notifications were skipped (disabled or unavailable).`;

        return { success: true, message: `Profile update dispatched for administrative approval. ${notificationStatus}` };
    } catch (error: any) {
        console.error('Failed to submit portal profile change:', error);
        return { success: false, message: `Failed: ${error.message}` };
    }
 }

/**
 * Check if a specific record has a pending verification
 */
export async function checkPendingVerificationAction(targetId: string) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return null;

    try {
        const snap = await adminDb.collection('pending_verifications')
            .where('targetId', '==', targetId)
            .where('status', 'in', ['Pending', 'Partially Approved'])
            .limit(1)
            .get();

        if (snap.empty) return null;
        return serializeForClient(snap.docs[0].data()) as PendingVerification;
    } catch (e) {
        return null;
    }
}

/**
 * Cancel/Withdraw a verification request
 */
export async function cancelVerificationAction(requestId: string) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'DB Unavailable' };

    try {
        const docRef = adminDb.collection('pending_verifications').doc(requestId);
        const snap = await docRef.get();
        
        if (!snap.exists) return { success: false, message: 'Request not found.' };
        
        const data = snap.data() as PendingVerification;
        await docRef.delete();
        
        if (data.revalidatePath) revalidatePath(data.revalidatePath);
        
        return { success: true, message: 'Verification request withdrawn.' };
    } catch (e: any) {
        return { success: false, message: e.message };
    }
}

export async function remindVerifiersAction(requestId: string) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'Operational Failure: Administrative Services Unavailable.' };
    
    try {
        const docRef = adminDb.doc(`pending_verifications/${requestId}`);
        const snap = await docRef.get();
        if (!snap.exists) return { success: false, message: 'Request Not Found.' };
        const request = snap.data() as PendingVerification;
        
        let sentCount = 0;
        for (const verifier of (request.assignedVerifiers || [])) {
            if (verifier.status === 'Pending') {
                const vSnap = await adminDb.collection('users').doc(verifier.id).get();
                const vData = vSnap.data();
                const vTelegram = vData?.telegramChatId;
                const vBotToken = vData?.customTelegramBotToken;
                
                if (vTelegram) {
                    await sendTelegramAction({
                        message: `⏳ *Reminder: Pending Approval Required*\n\n*Requested By:* ${request.requestedBy.name}\n*Purpose:* ${request.description || 'Data Update'}`,
                        chatId: vTelegram,
                        moduleId: request.module.replace(/s$/, '') as any,
                        configOverride: vBotToken ? { telegramBotToken: vBotToken } : undefined
                    });
                    sentCount++;
                }
            }
        }
        return { success: true, message: `Reminder alerts dispatched to ${sentCount} pending verifier(s).` };
    } catch (e: any) {
        return { success: false, message: e.message };
    }
}

export async function processPortalDonorUpdateAction(
    donorId: string,
    donorName: string,
    updateData: Partial<Donor>
 ) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };

    try {
        const membersSnap = await adminDb.collection('users')
            .where('status', '==', 'Active')
            .where('role', 'in', ['Admin', 'User'])
            .get();

        const assignedVerifiers = membersSnap.docs
            .map((doc: any) => ({
                id: doc.id,
                name: doc.data().name,
                status: 'Pending' as const
            }))
            .filter(v => v.id !== donorId);

        if (assignedVerifiers.length === 0) {
           return { success: false, message: 'No Active Team Members Found to verify your request.' };
        }

        const originalSnap = await adminDb.collection('donors').doc(donorId).get();

        const payload: PendingVerification = {
            id: adminDb.collection('pending_verifications').doc().id,
            targetId: donorId,
            targetCollection: 'donors',
            revalidatePath: '/donor-portal/profile',
            newValue: updateData,
            originalValue: originalSnap.exists ? originalSnap.data() : null,
            requestedBy: { id: donorId, name: donorName },
            assignedVerifiers,
            assignedVerifierIds: assignedVerifiers.map((v: { id: string }) => v.id),
            status: 'Pending',
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
            module: 'donors',
            description: 'Donor profile update requested via Supporter Portal.'
        };

        await adminDb.doc(`pending_verifications/${payload.id}`).set(payload);
        
        let sentCount = 0;
        let failCount = 0;
 
        // Notify assigned verifiers (Admins)
        for (const verifier of payload.assignedVerifiers) {
            try {
                const verifierSnap = await adminDb.collection('users').doc(verifier.id).get();
                const verifierPhone = verifierSnap.data()?.phone;
                
                // Get Base URL
                const baseUrl = await getVerificationBaseUrl(adminDb);

                if (verifierPhone && verifierPhone !== 'Unknown') {

                    await sendWhatsAppAction({
                        to: verifierPhone,
                        templateId: 'portal_profile_update',
                        variables: {
                            verifierName: verifier.name,
                            userName: donorName,
                            requestId: payload.id,
                            url: `${baseUrl}/verifications?requestId=${payload.id}`
                        },
                        metadata: {
                            moduleId: 'donors',
                            recordId: donorId,
                            userId: verifier.id,
                            templateId: 'portal_profile_update'
                        },
                        moduleId: 'donor'
                    });
                    
                    const verifierTelegramId = verifierSnap.data()?.telegramChatId;
                    if (verifierTelegramId) {
                        await sendTelegramAction({
                            message: `🔔 *New Donor Profile Update Request*\n\n*Requested By:* ${donorName}\n\n🔗 Review: ${baseUrl}/verifications?requestId=${payload.id}`,
                            chatId: verifierTelegramId,
                            moduleId: 'donor'
                        });
                    }
                    
                    sentCount++;
                } else {
                    failCount++;
                }
            } catch (notifyError) {
                failCount++;
                console.error(`Failed to notify admin for donor portal update:`, notifyError);
            }
        }

        return { success: true, message: `Profile update dispatched for administrative approval.` };
    } catch (error: any) {
        console.error('Failed to submit donor portal profile change:', error);
        return { success: false, message: `Failed: ${error.message}` };
    }
 }
 
 export async function processPortalBeneficiaryUpdateAction(
    beneficiaryId: string,
    beneficiaryName: string,
    updateData: Partial<Beneficiary>
 ) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };

    try {
        const membersSnap = await adminDb.collection('users')
            .where('status', '==', 'Active')
            .where('role', 'in', ['Admin', 'User'])
            .get();

        const assignedVerifiers = membersSnap.docs
            .map((doc: any) => ({
                id: doc.id,
                name: doc.data().name,
                status: 'Pending' as const
            }))
            .filter(v => v.id !== beneficiaryId);

        if (assignedVerifiers.length === 0) {
           return { success: false, message: 'No Active Team Members Found to verify your request.' };
        }

        const originalSnap = await adminDb.collection('beneficiaries').doc(beneficiaryId).get();

        const payload: PendingVerification = {
            id: adminDb.collection('pending_verifications').doc().id,
            targetId: beneficiaryId,
            targetCollection: 'beneficiaries',
            revalidatePath: '/beneficiary-portal/profile',
            newValue: updateData,
            originalValue: originalSnap.exists ? originalSnap.data() : null,
            requestedBy: { id: beneficiaryId, name: beneficiaryName },
            assignedVerifiers,
            assignedVerifierIds: assignedVerifiers.map((v: { id: string }) => v.id),
            status: 'Pending',
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
            module: 'beneficiaries',
            description: 'Beneficiary profile update requested via Supporter Portal.'
        };

        await adminDb.doc(`pending_verifications/${payload.id}`).set(payload);
        
        let sentCount = 0;
        let failCount = 0;
 
        // Notify assigned verifiers (Admins)
        for (const verifier of payload.assignedVerifiers) {
            try {
                const verifierSnap = await adminDb.collection('users').doc(verifier.id).get();
                const verifierPhone = verifierSnap.data()?.phone;
                
                // Get Base URL
                const baseUrl = await getVerificationBaseUrl(adminDb);

                if (verifierPhone && verifierPhone !== 'Unknown') {

                    await sendWhatsAppAction({
                        to: verifierPhone,
                        templateId: 'portal_profile_update',
                        variables: {
                            verifierName: verifier.name,
                            userName: beneficiaryName,
                            requestId: payload.id,
                            url: `${baseUrl}/verifications?requestId=${payload.id}`
                        },
                        metadata: {
                            moduleId: 'beneficiaries',
                            recordId: beneficiaryId,
                            userId: verifier.id,
                            templateId: 'portal_profile_update'
                        },
                        moduleId: 'beneficiary'
                    });
                    
                    const verifierTelegramId = verifierSnap.data()?.telegramChatId;
                    if (verifierTelegramId) {
                        await sendTelegramAction({
                            message: `🔔 *New Beneficiary Profile Update Request*\n\n*Requested By:* ${beneficiaryName}\n\n🔗 Review: ${baseUrl}/verifications?requestId=${payload.id}`,
                            chatId: verifierTelegramId,
                            moduleId: 'beneficiary'
                        });
                    }
                    
                    sentCount++;
                } else {
                    failCount++;
                }
            } catch (notifyError) {
                failCount++;
                console.error(`Failed to notify admin for beneficiary portal update:`, notifyError);
            }
        }

        return { success: true, message: `Profile update dispatched for administrative approval.` };
    } catch (error: any) {
        console.error('Failed to submit beneficiary portal profile change:', error);
        return { success: false, message: `Failed: ${error.message}` };
    }
 }
