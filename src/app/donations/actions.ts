'use server';
import { getAdminServices } from '@/lib/firebase-admin-sdk';
import { FieldValue } from 'firebase-admin/firestore';
import { revalidatePath } from 'next/cache';
import { recordAuditLogAction } from '@/app/audit/actions';
import type { Donation, Donor, DonationLink, TransactionDetail, Campaign, Lead } from '@/lib/types';
import { donationCategories } from '@/lib/modules';
import { sendWhatsAppAction } from '@/app/messages/actions';
import { getDonationLinkForInitiative, isUnallocatedLink } from '@/lib/utils';
import { resolveServerBaseUrl } from '@/lib/app-url';

const ADMIN_SDK_ERROR_MESSAGE = "Admin SDK Initialization Failed. Please Ensure Server Credentials Are Configured Correctly.";

/**
 * Sanitizes an object by removing all undefined values.
 */
function sanitizePayload(data: Record<string, any>) {
    const sanitized: Record<string, any> = {};
    Object.keys(data).forEach(key => {
        if (data[key] !== undefined) {
            sanitized[key] = data[key];
        }
    });
    return sanitized;
}

/**
 * Extracts real initiative links (campaigns / leads) from a donation record,
 * including legacy campaignId / leadId fields when present.
 */
function extractAffectedLinksFromDonation(d: any): DonationLink[] {
    const links: DonationLink[] = [];
    if (Array.isArray(d?.linkSplit)) {
        d.linkSplit.forEach((l: any) => {
            if (l && !isUnallocatedLink(l) && (l.linkType === 'campaign' || l.linkType === 'lead')) {
                links.push(l);
            }
        });
    }
    if (d?.campaignId) {
        links.push({ linkId: String(d.campaignId), linkName: d.campaignName || '', linkType: 'campaign', amount: Number(d.amount) || 0 });
    }
    if (d?.leadId) {
        links.push({ linkId: String(d.leadId), linkName: d.linkName || '', linkType: 'lead', amount: Number(d.amount) || 0 });
    }
    return links;
}

/**
 * Revalidates all pages and dashboards impacted by donation allocation or status changes.
 */
function revalidateFinancialPaths(links: DonationLink[] = []) {
    const paths = [
        '/donations',
        '/donations/summary',
        '/campaign-members',
        '/leads-members',
        '/campaign-public',
        '/leads-public',
        '/dashboard',
        '/analytics',
        '/donors',
        '/public-summary',
        '/donor-portal',
        '/donor-portal/causes',
        '/donor-portal/donations',
        '/',
    ];
    paths.forEach(p => {
        try { revalidatePath(p); } catch (e) {}
    });

    const uniqueTargets = new Set<string>();
    links.forEach(l => {
        if (!l || isUnallocatedLink(l)) return;
        const cleanId = String(l.linkId || '').replace(/^(campaign|lead)_/, '');
        if (!cleanId) return;
        if (l.linkType === 'campaign' || l.linkType === 'lead') {
            uniqueTargets.add(`${l.linkType}_${cleanId}`);
        }
    });

    uniqueTargets.forEach(key => {
        const [type, id] = key.split('_');
        const memberBase = type === 'campaign' ? `/campaign-members/${id}` : `/leads-members/${id}`;
        const publicBase = type === 'campaign' ? `/campaign-public/${id}` : `/leads-public/${id}`;
        [
            `${memberBase}/summary`,
            `${memberBase}/donations`,
            `${memberBase}/donations/summary`,
            `${publicBase}/summary`,
        ].forEach(p => {
            try { revalidatePath(p); } catch (e) {}
        });
    });
}

/**
 * Recalculates initiative totals for specific IDs.
 * Correctly accounts for Zakat surpluses by subtracting reservations (allocations).
 */
export async function syncInitiativeCollectedTotals(db: any, links: DonationLink[]) {
    const targets = Array.from(new Set(
        (links || [])
            .filter(l => l && !isUnallocatedLink(l))
            .map(l => {
                const rawId = String(l.linkId || '').trim();
                const inferredType = (l.linkType === 'campaign' || l.linkType === 'lead')
                    ? l.linkType
                    : rawId.startsWith('campaign_')
                        ? 'campaign'
                        : rawId.startsWith('lead_')
                            ? 'lead'
                            : '';
                if (!inferredType) return '';
                const cleanId = rawId.replace(/^(campaign|lead)_/, '');
                return `${inferredType}_${cleanId}`;
            })
            .filter(key => {
                if (!key) return false;
                const [, id] = key.split('_');
                return !!id && id !== 'unallocated' && id !== 'unlinked';
            })
    ));

    if (targets.length === 0) return;

    const donationsSnap = await db.collection('donations').where('status', '==', 'Verified').get();
    const allVerifiedDonations = donationsSnap.docs.map((doc: any) => doc.data() as Donation);

    for (const targetKey of targets) {
        const splitIdx = targetKey.indexOf('_');
        const type = targetKey.slice(0, splitIdx);
        const rawTargetId = targetKey.slice(splitIdx + 1);
        const collectionName = type === 'campaign' ? 'campaigns' : 'leads';
        let initiativeRef = db.collection(collectionName).doc(rawTargetId);
        let initiativeSnap = await initiativeRef.get();
        if (!initiativeSnap.exists) {
            const byCaseSnap = await db.collection(collectionName).where('caseId', '==', rawTargetId).limit(1).get();
            if (byCaseSnap.empty) continue;
            initiativeSnap = byCaseSnap.docs[0];
            initiativeRef = initiativeSnap.ref;
        }
        const id = initiativeSnap.id;
        
        const initiativeData = initiativeSnap.data() as Campaign | Lead;
        const allowedTypes = initiativeData.allowedDonationTypes && initiativeData.allowedDonationTypes.length > 0
            ? initiativeData.allowedDonationTypes
            : [...donationCategories];

        const beneficiariesSnap = await db.collection(collectionName).doc(id).collection('beneficiaries').get();
        const zakatAllocatedSum = beneficiariesSnap.docs.reduce((sum: any, bDoc: any) => {
            const bData = bDoc.data();
            return sum + (bData.isEligibleForZakat ? (Number(bData.zakatAllocation) || 0) : 0);
        }, 0);

        let zakatSumForGoal = 0;
        let totalZakatReceived = 0;
        let otherEligibleSum = 0;

        allVerifiedDonations.forEach((d: any) => {
            const split = getDonationLinkForInitiative(d, id, (initiativeData as any)?.caseId, type as any);
            if (split) {
                const totalDonation = d.amount || 1;
                const prop = split.amount / totalDonation;
                const typeSplits = (d.typeSplit && d.typeSplit.length > 0)
                    ? d.typeSplit
                    : (d.type ? [{ category: d.type, amount: d.amount, forFundraising: true }] : []);
                
                typeSplits.forEach((s: any) => {
                    const cat = (s.category as any) === 'General' || (s.category as any) === 'Sadqa' ? 'Sadaqah' : s.category;
                    const isZakat = String(cat).toLowerCase() === 'zakat';
                    const amount = (Number(s.amount) || 0) * prop;
                    if (isZakat) totalZakatReceived += amount;
                    const isAllowed = allowedTypes.some(t => t.toLowerCase() === String(cat).toLowerCase());
                    const isForGoal = !isZakat || s.forFundraising !== false;
                    
                    if (isAllowed && isForGoal) {
                        if (isZakat) zakatSumForGoal += amount;
                        else otherEligibleSum += amount;
                    }
                });
            }
        });

        const zakatSurplus = Math.min(zakatSumForGoal, Math.max(0, totalZakatReceived - zakatAllocatedSum));
        const finalCollected = otherEligibleSum + zakatSurplus;
        const targetAmount = initiativeData.targetAmount || 0;

        // Milestone Alert Logic
        if (targetAmount > 0) {
            const oldPercent = Math.floor(((initiativeData.collectedAmount || 0) / targetAmount) * 100);
            const newPercent = Math.floor((finalCollected / targetAmount) * 100);
            
            // Trigger alerts at 25%, 50%, 75%, 100%
            const milestones = [25, 50, 75, 100];
            const reachedMilestone = milestones.find(m => oldPercent < m && newPercent >= m);

            if (reachedMilestone) {
                try {
                    // Notify Admins about milestone
                    const resourceSnap = await db.collection('settings').doc('resources').get();
                    const baseUrl = await resolveServerBaseUrl(resourceSnap.data()?.baseUrl);
                    
                    await sendWhatsAppAction({
                        to: '917887646583', // Default admin or organization number
                        templateId: 'campaign_milestone',
                        variables: {
                            campaignName: initiativeData.name,
                            amount: `₹${finalCollected.toLocaleString('en-IN')}`,
                            percent: newPercent.toString(),
                            url: `${baseUrl}/${type === 'campaign' ? 'campaign-members' : 'leads-members'}/${id}/summary`
                        },
                        metadata: { moduleId: type === 'campaign' ? 'campaigns' : 'leads', recordId: id, templateId: 'campaign_milestone' }
                    });
                } catch (e) {
                    console.error('Milestone notification failed:', e);
                }
            }
        }

        await initiativeRef.update({
            collectedAmount: finalCollected,
            zakatAllocatedAmount: zakatAllocatedSum,
            updatedAt: FieldValue.serverTimestamp()
        });
    }
}

/**
 * Robust action to save or update a donation while handling unified identity linking.
 */
export async function upsertDonationWithDonorAction(
    donationId: string | null,
    donationData: Partial<Donation>,
    uploadedBy: { id: string, name: string }
): Promise<{ success: boolean; message: string; id?: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };

    try {
        let finalDonorId = donationData.donorId;
        const donorPhone = donationData.donorPhone || '';
        const donorName = donationData.donorName || 'Anonymous Donor';

        if (!finalDonorId && donorPhone && donorPhone.length >= 10) {
            const userMatch = await adminDb.collection('users').where('phone', '==', donorPhone).limit(1).get();
            if (!userMatch.empty) {
                finalDonorId = userMatch.docs[0].id;
            } else {
                const donorMatch = await adminDb.collection('donors').where('phone', '==', donorPhone).limit(1).get();
                if (!donorMatch.empty) {
                    finalDonorId = donorMatch.docs[0].id;
                } else {
                    const newDonorRef = adminDb.collection('donors').doc();
                    await newDonorRef.set({
                        id: newDonorRef.id,
                        name: donorName,
                        phone: donorPhone,
                        status: 'Active',
                        createdAt: FieldValue.serverTimestamp(),
                        createdById: uploadedBy.id,
                        createdByName: uploadedBy.name,
                        notes: `Profile established via verified donation registry.`,
                    });
                    finalDonorId = newDonorRef.id;

                    // Notify New Donor (Onboarding)
                    try {
                        await sendWhatsAppAction({
                            to: donorPhone,
                            templateId: 'donor_onboarding',
                            variables: { donorName: donorName },
                            metadata: { moduleId: 'donors', recordId: finalDonorId, templateId: 'donor_onboarding' }
                        });
                    } catch (e) {
                        console.error('Failed to send welcome message:', e);
                    }
                }
            }
        }

        const docRef = donationId ? adminDb.collection('donations').doc(donationId) : adminDb.collection('donations').doc();
        const id = docRef.id;

        const oldLinks: DonationLink[] = [];
        if (donationId) {
            const oldSnap = await docRef.get();
            if (oldSnap.exists) {
                oldLinks.push(...extractAffectedLinksFromDonation(oldSnap.data()));
            }
        }

        const rawLinks = (donationData.linkSplit || []).map(l => {
            if (!l || isUnallocatedLink(l)) {
                return { linkId: 'unallocated', linkName: 'Unallocated', linkType: 'general' as const, amount: Number(l?.amount) || 0 };
            }
            const cleanId = String(l.linkId).replace(/^(campaign|lead)_/, '');
            return { ...l, linkId: cleanId };
        }).filter(l => l.amount > 0);

        const newLinkSplit: DonationLink[] = await Promise.all(
            rawLinks.map(async (l) => {
                if (isUnallocatedLink(l)) return l;
                if ((l.linkType === 'campaign' || l.linkType === 'lead') && l.linkId) {
                    const col = l.linkType === 'campaign' ? 'campaigns' : 'leads';
                    const snap = await adminDb.collection(col).doc(l.linkId).get();
                    if (snap.exists) {
                        const iData = snap.data() as any;
                        return {
                            ...l,
                            linkName: iData?.name || l.linkName,
                            ...(iData?.caseId ? { caseId: String(iData.caseId).trim() } : {}),
                        };
                    }
                }
                return l;
            })
        );

        const firstRealLink = newLinkSplit.find(l => !isUnallocatedLink(l));

        const payload = sanitizePayload({
            ...donationData,
            id,
            donorId: finalDonorId || null,
            donorName: donorName,
            donorPhone: donorPhone,
            receiverName: donationData.receiverName || '',
            amount: Number(donationData.amount) || 0,
            donationDate: donationData.donationDate || new Date().toISOString().split('T')[0],
            donationType: donationData.donationType || 'Other',
            status: donationData.status || 'Pending',
            typeSplit: donationData.typeSplit || [],
            linkSplit: newLinkSplit.length > 0 ? newLinkSplit : [{ linkId: 'unallocated', linkName: 'Unallocated', linkType: 'general' as const, amount: Number(donationData.amount) || 0 }],
            uploadedBy: uploadedBy.name,
            uploadedById: uploadedBy.id,
            updatedAt: FieldValue.serverTimestamp(),
            ...( !donationId && { createdAt: FieldValue.serverTimestamp() } ),
        });

        // Keep legacy/direct fields synchronized with linkSplit so stale links never linger
        if (donationData.linkSplit !== undefined) {
            payload.campaignId = FieldValue.delete();
            payload.campaignName = FieldValue.delete();
            payload.leadId = FieldValue.delete();
            payload.caseId = firstRealLink?.caseId ? firstRealLink.caseId : FieldValue.delete();
        }

        await docRef.set(payload, { merge: true });

        try {
            const { extractCaseIdsFromDonation } = await import('@/lib/storage-path');
            const { renameDonationStorageFolderAction } = await import('@/app/settings/data-health/actions');
            const oldCaseIds = extractCaseIdsFromDonation({ linkSplit: oldLinks });
            const nextCaseIds = extractCaseIdsFromDonation({ linkSplit: newLinkSplit, caseId: firstRealLink?.caseId });
            await renameDonationStorageFolderAction(id, oldCaseIds, nextCaseIds);
        } catch (storageSyncErr) {
            console.error('Non-fatal storage folder sync error on donation upsert:', storageSyncErr);
        }

        const allAffectedLinks = [...oldLinks, ...newLinkSplit];
        if (allAffectedLinks.length > 0) {
            await syncInitiativeCollectedTotals(adminDb, allAffectedLinks);
        }

        // --- COMPREHENSIVE NOTIFICATION DISPATCH ---
        try {
            const { 
                notifyDonationVerifiedAction, 
                notifyDonorDirectAction, 
                notifyAdminUsersInAppAction,
                dispatchNotificationToGroups,
                sendTelegramAction
            } = await import('@/app/messages/actions');
            
            const resourceSnap = await adminDb.collection('settings').doc('resources').get();
            const baseUrl = await resolveServerBaseUrl(resourceSnap.data()?.baseUrl);

            // 1. Notify Donor directly (WhatsApp + Telegram + In-App)
            if (finalDonorId && donorPhone) {
                const linkName = donationData.linkSplit?.[0]?.linkName || 'General Fund';
                await notifyDonorDirectAction(finalDonorId, {
                    templateId: 'donor_donation_recorded',
                    variables: {
                        donorName: donorName,
                        amount: (Number(donationData.amount) || 0).toLocaleString('en-IN'),
                        donationId: id,
                        donationType: donationData.donationType || 'Sadaqah',
                        date: donationData.donationDate || new Date().toISOString().split('T')[0],
                        url: `${baseUrl}/donor-portal/receipt/${id}`
                    },
                    metadata: { moduleId: 'donations', recordId: id, url: `/donations/${id}` }
                });
            }

            // 2. Notify admin group (Telegram) about donation record
            const adminMessage = donationId 
                ? `✏️ *Donation Record Updated*\n` +
                  `*Donor:* ${donorName}\n` +
                  `*Amount:* ₹${(Number(donationData.amount) || 0).toLocaleString('en-IN')}\n` +
                  `*Modified By:* ${uploadedBy.name}\n` +
                  `\nManage: ${baseUrl}/donations?id=${id}`
                : `💰 *New Donation Entry*\n` +
                  `*Donor:* ${donorName}\n` +
                  `*Amount:* ₹${(Number(donationData.amount) || 0).toLocaleString('en-IN')}\n` +
                  `*Type:* ${donationData.donationType || 'N/A'}\n` +
                  `*Recorded By:* ${uploadedBy.name}\n` +
                  `\nManage: ${baseUrl}/donations?id=${id}`;

            await dispatchNotificationToGroups({
                module: 'donations',
                message: adminMessage,
                metadata: { moduleId: 'donations', recordId: id }
            });

            // Dispatch to configured WhatsApp Group for Donations if specified in Resources
            const waDonationGroup = resourceSnap.data()?.whatsappDonationGroupChatId || resourceSnap.data()?.whatsappGroupChatId;
            if (waDonationGroup) {
                const { sendWhatsAppAction } = await import('@/app/messages/actions');
                await sendWhatsAppAction({
                    to: waDonationGroup,
                    customMessage: adminMessage,
                    bypassAutoCheck: true,
                    metadata: { moduleId: 'donations', recordId: id }
                });
            }

            // 3. Admin in-app notification
            await notifyAdminUsersInAppAction({
                title: donationId ? 'Donation Record Updated' : 'New Donation Recorded',
                body: donationId 
                    ? `Donation of ₹${(Number(donationData.amount) || 0).toLocaleString('en-IN')} from ${donorName} modified by ${uploadedBy.name}`
                    : `₹${(Number(donationData.amount) || 0).toLocaleString('en-IN')} from ${donorName}`,
                module: 'donations',
                linkUrl: `/donations?id=${id}`
            });

            // 4. If verified, also send receipt
            if (payload.status === 'Verified') {
                await notifyDonationVerifiedAction(id);
            }
        } catch (e) {
            console.error('Donation notification dispatch failed:', e);
        }

        revalidateFinancialPaths(allAffectedLinks);
        return { success: true, message: 'Organization record secured and totals reconciled.', id };
    } catch (error: any) {
        console.error("Upsert Donation Failed:", error);
        return { success: false, message: `Operation failed: ${error.message}` };
    }
}

export async function deleteDonationAction(donationId: string): Promise<{ success: boolean; message: string }> {
    const { adminDb, adminStorage } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
    try {
        const docRef = adminDb.collection('donations').doc(donationId);
        const snap = await docRef.get();
        if (!snap.exists) return { success: true, message: 'Record already purged.' };

        const d = snap.data() as Donation;
        const links = extractAffectedLinksFromDonation(d);

        // Purge storage files for this donation across all potential folder prefixes
        if (adminStorage) {
            try {
                const { extractCaseIdsFromDonation, getDonationStorageFolderName } = await import('@/lib/storage-path');
                const bucket = adminStorage.bucket();
                const caseIds = extractCaseIdsFromDonation(d);
                const caseFolder = getDonationStorageFolderName(caseIds, donationId);

                await bucket.deleteFiles({ prefix: `donations/${donationId}/` }).catch(() => {});
                if (caseFolder && caseFolder !== donationId) {
                    await bucket.deleteFiles({ prefix: `donations/${caseFolder}/` }).catch(() => {});
                }
            } catch (storageErr) {
                console.error('Failed purging donation storage files:', storageErr);
            }
        }

        await docRef.delete();

        if (links.length > 0) {
            await syncInitiativeCollectedTotals(adminDb, links);
        }

        revalidateFinancialPaths(links);
        return { success: true, message: 'Donation record purged and totals reconciled.' };
    } catch (error: any) {
        return { success: false, message: error.message };
    }
}

export async function bulkUpdateDonationStatusAction(
    ids: string[],
    newStatus: Donation['status']
): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };

    try {
        const affectedLinks: DonationLink[] = [];
        const CHUNK_SIZE = 400;

        for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
            const chunk = ids.slice(i, i + CHUNK_SIZE);
            const snaps = await adminDb.getAll(...chunk.map(id => adminDb.collection('donations').doc(id)));
            const batch = adminDb.batch();

            for (const snap of snaps) {
                if (snap.exists) {
                    const d = snap.data() as Donation;
                    affectedLinks.push(...extractAffectedLinksFromDonation(d));
                    batch.update(snap.ref, { status: newStatus, updatedAt: FieldValue.serverTimestamp() });
                }
            }
            await batch.commit();
        }

        // Notify for verified donations
        if (newStatus === 'Verified') {
            try {
                const { notifyDonationVerifiedAction } = await import('@/app/messages/actions');
                for (const id of ids) {
                    await notifyDonationVerifiedAction(id);
                }
            } catch (e) {
                console.error('Bulk donation notification failed:', e);
            }
        }

        if (affectedLinks.length > 0) {
            await syncInitiativeCollectedTotals(adminDb, affectedLinks);
        }

        revalidateFinancialPaths(affectedLinks);
        return { success: true, message: `Updated ${ids.length} records and synchronized totals.` };
    } catch (error: any) {
        return { success: false, message: error.message };
    }
}

export async function bulkMapDonorsAction(donationIds: string[], uploadedBy: {id: string, name: string}): Promise<{ success: boolean; message: string; count: number }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE, count: 0 };

    try {
        let mappedCount = 0;
        const snaps = await adminDb.getAll(...donationIds.map(id => adminDb.collection('donations').doc(id)));
        
        const mappedIds: string[] = [];
        for (const snap of snaps) {
            if (!snap.exists) continue;
            const d = snap.data() as Donation;
            if (d.donorId) continue; 

            let foundDonorId = null;
            let foundDonorName = '';
            if (d.donorPhone && d.donorPhone.length >= 10) {
                const userMatch = await adminDb.collection('users').where('phone', '==', d.donorPhone).limit(1).get();
                if (!userMatch.empty) {
                    foundDonorId = userMatch.docs[0].id;
                    foundDonorName = userMatch.docs[0].data()?.name || '';
                } else {
                    const donorMatch = await adminDb.collection('donors').where('phone', '==', d.donorPhone).limit(1).get();
                    if (!donorMatch.empty) {
                        foundDonorId = donorMatch.docs[0].id;
                        foundDonorName = donorMatch.docs[0].data()?.name || '';
                    }
                }
            }

            if (foundDonorId) {
                await snap.ref.update({
                    donorId: foundDonorId,
                    ...(foundDonorName ? { donorName: foundDonorName } : {}),
                    updatedAt: FieldValue.serverTimestamp()
                });
                mappedIds.push(snap.id);
                await recordAuditLogAction({
                    targetId: snap.id,
                    targetCollection: 'donations',
                    module: 'donations',
                    action: 'MAP',
                    description: `Auto-linked to profile ID: ${foundDonorId} via phone matching.`,
                    performedBy: { id: uploadedBy.id, name: uploadedBy.name },
                    metadata: { donorId: foundDonorId }
                });
                mappedCount++;
            }
        }

        if (mappedIds.length > 0) {
            try {
                const { renameDonationStorageFolderAction } = await import('@/app/settings/data-health/actions');
                for (const id of mappedIds) {
                    await renameDonationStorageFolderAction(id);
                }
            } catch (e) {
                console.error('Non-fatal storage sync error during bulkMapDonorsAction:', e);
            }
        }

        revalidatePath('/donations');
        return { success: true, message: `Auto-mapped ${mappedCount} records.`, count: mappedCount };
    } catch (e: any) {
        return { success: false, message: e.message, count: 0 };
    }
}

export async function bulkImportDonationsAction(
    records: Partial<Donation>[], 
    uploadedBy: {id: string, name: string},
    initiativeContext?: { type: 'campaign' | 'lead', id: string, name: string }
): Promise<{ success: boolean; message: string; count: number }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE, count: 0 };

    try {
        const batch = adminDb.batch();
        let count = 0;

        for (const record of records) {
            const docRef = record.id ? adminDb.collection('donations').doc(record.id) : adminDb.collection('donations').doc();
            const id = docRef.id;
            
            const donationData = sanitizePayload({
                ...record,
                id,
                donorName: record.donorName || 'Anonymous Donor',
                donorPhone: record.donorPhone || '',
                amount: Number(record.amount) || 0,
                donationDate: record.donationDate || new Date().toISOString().split('T')[0],
                status: record.status || 'Verified',
                donationType: record.donationType || 'Other',
                uploadedBy: uploadedBy.name,
                uploadedById: uploadedBy.id,
                createdAt: record.createdAt || FieldValue.serverTimestamp(),
                updatedAt: FieldValue.serverTimestamp(),
                donorId: record.donorId || null,
            });

            if (initiativeContext) {
                const currentLinks = (record.linkSplit || []) as any[];
                const exists = currentLinks.some(l => l.linkId === initiativeContext.id || l.linkId === `${initiativeContext.type}_${initiativeContext.id}`);
                if (!exists) {
                    currentLinks.push({
                        linkId: initiativeContext.id,
                        linkName: initiativeContext.name,
                        linkType: initiativeContext.type,
                        amount: Number(record.amount) || 0
                    });
                    (donationData as any).linkSplit = currentLinks;
                }
            }

            batch.set(docRef, donationData, { merge: true });
            count++;
        }

        await batch.commit();
        
        if (initiativeContext) {
            await syncInitiativeCollectedTotals(adminDb, [{ linkId: initiativeContext.id, linkType: initiativeContext.type, linkName: initiativeContext.name, amount: 0 }]);
        }

        revalidatePath('/donations');
        return { success: true, message: `Synchronized ${count} records.`, count };
    } catch (error: any) {
        return { success: false, message: error.message, count: 0 };
    }
}

export async function bulkUnmapDonorsAction(donationIds: string[], uploadedBy: {id: string, name: string}): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
    try {
        const batch = adminDb.batch();
        for (const id of donationIds) {
            batch.update(adminDb.collection('donations').doc(id), { donorId: null, updatedAt: FieldValue.serverTimestamp() });
        }
        await batch.commit();
        for (const id of donationIds) {
            await recordAuditLogAction({
                targetId: id,
                targetCollection: 'donations',
                module: 'donations',
                action: 'UNMAP',
                description: 'Donor identity removed from record.',
                performedBy: { id: uploadedBy.id, name: uploadedBy.name },
            });
        }
        try {
            const { renameDonationStorageFolderAction } = await import('@/app/settings/data-health/actions');
            for (const id of donationIds) {
                await renameDonationStorageFolderAction(id);
            }
        } catch (e) {
            console.error('Non-fatal storage sync error during bulkUnmapDonorsAction:', e);
        }
        revalidatePath('/donations');
        return { success: true, message: `Successfully unlinked ${donationIds.length} records.` };
    } catch (error: any) {
         return { success: false, message: error.message };
    }
}

export async function bulkManualMapDonorsAction(donationIds: string[], donorId: string, updatedBy: {id: string, name: string}): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
    try {
        const donorSnap = await adminDb.collection('donors').doc(donorId).get();
        const donorName = donorSnap.exists ? (donorSnap.data()?.name || '') : '';
        const batch = adminDb.batch();
        for (const id of donationIds) {
            batch.update(adminDb.collection('donations').doc(id), {
                donorId,
                ...(donorName ? { donorName } : {}),
                updatedAt: FieldValue.serverTimestamp()
            });
        }
        await batch.commit();
        for (const id of donationIds) {
            await recordAuditLogAction({
                targetId: id,
                targetCollection: 'donations',
                module: 'donations',
                action: 'MAP',
                description: `Manually linked to donor profile ID: ${donorId}`,
                performedBy: { id: updatedBy.id, name: updatedBy.name },
                metadata: { donorId }
            });
        }
        try {
            const { renameDonationStorageFolderAction } = await import('@/app/settings/data-health/actions');
            for (const id of donationIds) {
                await renameDonationStorageFolderAction(id);
            }
        } catch (e) {
            console.error('Non-fatal storage sync error during bulkManualMapDonorsAction:', e);
        }
        revalidatePath('/donations');
        return { success: true, message: `Successfully mapped ${donationIds.length} records.` };
    } catch (error: any) {
        return { success: false, message: error.message };
    }
}

export async function bulkLinkInitiativeAction(
    donationIds: string[], 
    action: 'link' | 'unlink', 
    initiativeContext?: { id: string, type: 'campaign' | 'lead', name: string },
    updatedBy?: {id: string, name: string},
    splitOptions?: { shouldSplit: boolean; fillAmount: number }
): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };

    try {
        const allSnaps: any[] = [];
        const CHUNK_SIZE = 400;
        for (let i = 0; i < donationIds.length; i += CHUNK_SIZE) {
            const chunk = donationIds.slice(i, i + CHUNK_SIZE);
            const chunkSnaps = await adminDb.getAll(...chunk.map(id => adminDb.collection('donations').doc(id)));
            allSnaps.push(...chunkSnaps);
        }

        let targetCaseId: string | undefined;
        let targetName = initiativeContext?.name || '';
        if (action === 'link' && initiativeContext) {
            const collName = initiativeContext.type === 'campaign' ? 'campaigns' : 'leads';
            const initSnap = await adminDb.collection(collName).doc(initiativeContext.id).get();
            if (initSnap.exists) {
                const initData = initSnap.data() as any;
                targetCaseId = initData?.caseId;
                targetName = initData?.name || targetName;
            }
        }

        const affectedLinks: DonationLink[] = [];
        let remainingToFill = (splitOptions?.shouldSplit && splitOptions.fillAmount > 0)
            ? splitOptions.fillAmount
            : Number.POSITIVE_INFINITY;

        for (let i = 0; i < allSnaps.length; i += CHUNK_SIZE) {
            const chunkSnaps = allSnaps.slice(i, i + CHUNK_SIZE);
            const batch = adminDb.batch();

            for (const snap of chunkSnaps) {
                if (!snap.exists) continue;
                const d = snap.data() as Donation;
                affectedLinks.push(...extractAffectedLinksFromDonation(d));

                if (action === 'unlink') {
                    batch.update(snap.ref, {
                        linkSplit: [{ linkId: 'unallocated', linkName: 'Unallocated', linkType: 'general', amount: d.amount }],
                        campaignId: FieldValue.delete(),
                        campaignName: FieldValue.delete(),
                        leadId: FieldValue.delete(),
                        caseId: FieldValue.delete(),
                        updatedAt: FieldValue.serverTimestamp()
                    });
                } else if (action === 'link' && initiativeContext) {
                    if (splitOptions?.shouldSplit && remainingToFill <= 0) {
                        // Remaining donations stay unallocated when target fill amount is already met
                        batch.update(snap.ref, {
                            linkSplit: [{ linkId: 'unallocated', linkName: 'Unallocated', linkType: 'general', amount: d.amount }],
                            campaignId: FieldValue.delete(),
                            campaignName: FieldValue.delete(),
                            leadId: FieldValue.delete(),
                            caseId: FieldValue.delete(),
                            updatedAt: FieldValue.serverTimestamp()
                        });
                        continue;
                    }

                    const finalLinkAmount = splitOptions?.shouldSplit
                        ? Math.min(d.amount, remainingToFill)
                        : d.amount;
                    if (splitOptions?.shouldSplit) {
                        remainingToFill = Math.max(0, remainingToFill - finalLinkAmount);
                    }

                    const links: DonationLink[] = [{
                        linkId: initiativeContext.id,
                        ...(targetCaseId ? { caseId: targetCaseId } : {}),
                        linkName: targetName,
                        linkType: initiativeContext.type,
                        amount: finalLinkAmount
                    }];
                    if (finalLinkAmount < d.amount) {
                        links.push({ linkId: 'unallocated', linkName: 'Unallocated', linkType: 'general', amount: d.amount - finalLinkAmount });
                    }
                    batch.update(snap.ref, {
                        linkSplit: links,
                        campaignId: FieldValue.delete(),
                        campaignName: FieldValue.delete(),
                        leadId: FieldValue.delete(),
                        caseId: targetCaseId ? targetCaseId : FieldValue.delete(),
                        updatedAt: FieldValue.serverTimestamp()
                    });
                    affectedLinks.push(...links);
                }
            }
            await batch.commit();
        }

        for (const id of donationIds) {
            await recordAuditLogAction({
                targetId: id,
                targetCollection: 'donations',
                module: 'donations',
                action: action === 'link' ? 'LINK' : 'UNLINK',
                description: action === 'link' 
                   ? `Allocated to ${initiativeContext?.type}: ${targetName}` 
                   : 'Deallocated from initiative (returned to unallocated general pool)',
                performedBy: updatedBy || { id: 'system', name: 'System' },
                metadata: { action, initiativeContext, splitOptions }
            });
        }

        await syncInitiativeCollectedTotals(adminDb, affectedLinks);

        try {
            const { extractCaseIdsFromDonation } = await import('@/lib/storage-path');
            const { renameDonationStorageFolderAction } = await import('@/app/settings/data-health/actions');
            for (const id of donationIds) {
                const dSnap = await adminDb.collection('donations').doc(id).get();
                if (dSnap.exists) {
                    await renameDonationStorageFolderAction(id, undefined, extractCaseIdsFromDonation(dSnap.data()));
                }
            }
        } catch (storageErr) {
            console.error('Non-fatal storage sync error during bulkLinkInitiativeAction:', storageErr);
        }

        // --- NOTIFY DONORS ABOUT ALLOCATION ---
        if (action === 'link' && initiativeContext) {
            try {
                const { notifyDonorDirectAction } = await import('@/app/messages/actions');

                // Get updated initiative stats
                const collName = initiativeContext.type === 'campaign' ? 'campaigns' : 'leads';
                const initSnap = await adminDb.collection(collName).doc(initiativeContext.id).get();
                const initData = initSnap.data() as any;
                const target = initData?.targetAmount || 0;
                const raised = initData?.collectedAmount || 0;
                const percent = target > 0 ? Math.round((raised / target) * 100) : 0;

                for (const snap of allSnaps) {
                    if (!snap.exists) continue;
                    const d = snap.data() as Donation;
                    if (!d.donorId) continue;

                    await notifyDonorDirectAction(d.donorId, {
                        templateId: 'donor_donation_mapped',
                        variables: {
                            donorName: d.donorName,
                            amount: d.amount.toLocaleString('en-IN'),
                            donationId: snap.id,
                            causeName: targetName,
                            causeType: initiativeContext.type === 'campaign' ? 'Campaign' : 'Lead',
                            raisedAmount: raised.toLocaleString('en-IN'),
                            targetAmount: target.toLocaleString('en-IN'),
                            percent: percent.toString(),
                            remainingAmount: Math.max(0, target - raised).toLocaleString('en-IN')
                        },
                        metadata: { moduleId: 'donations', recordId: snap.id }
                    });
                }
            } catch (e) {
                console.error('Donor allocation notification failed:', e);
            }
        }

        revalidateFinancialPaths(affectedLinks);
        return { success: true, message: `Successfully updated ${donationIds.length} allocation(s) and recalculated totals.` };
    } catch (error: any) {
        return { success: false, message: error.message };
    }
}

/**
 * Deallocates one or more donations from a specific Campaign or Lead.
 * Preserves any other split allocations on those donations and moves the freed sum to the Unallocated pool.
 */
export async function bulkDeallocateFromInitiativeAction(
    donationIds: string[],
    initiativeId: string,
    initiativeType: 'campaign' | 'lead',
    updatedBy?: { id: string; name: string }
): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
    if (!donationIds || donationIds.length === 0) return { success: false, message: 'No donations selected.' };

    try {
        const collName = initiativeType === 'campaign' ? 'campaigns' : 'leads';
        const initSnap = await adminDb.collection(collName).doc(initiativeId).get();
        const initData = initSnap.exists ? (initSnap.data() as any) : null;
        const targetCaseId = initData?.caseId ? String(initData.caseId).trim() : '';
        const targetName = initData?.name || initiativeId;

        const isMatchingLink = (l: any): boolean => {
            if (!l || isUnallocatedLink(l)) return false;
            const lId = String(l.linkId || '').trim();
            const lCaseId = String(l.caseId || '').trim();
            const lType = l.linkType;
            if (lType && lType !== 'general' && lType !== initiativeType) return false;
            if (lId === initiativeId || lId === `${initiativeType}_${initiativeId}`) return true;
            if (targetCaseId && (lId === targetCaseId || lId === `${initiativeType}_${targetCaseId}` || lCaseId === targetCaseId)) return true;
            if (lCaseId === initiativeId) return true;
            return false;
        };

        const affectedLinks: DonationLink[] = [{ linkId: initiativeId, linkType: initiativeType, linkName: targetName, amount: 0 }];
        const CHUNK_SIZE = 400;
        let updatedCount = 0;

        for (let i = 0; i < donationIds.length; i += CHUNK_SIZE) {
            const chunk = donationIds.slice(i, i + CHUNK_SIZE);
            const snaps = await adminDb.getAll(...chunk.map(id => adminDb.collection('donations').doc(id)));
            const batch = adminDb.batch();

            for (const snap of snaps) {
                if (!snap.exists) continue;
                const d = snap.data() as Donation;
                affectedLinks.push(...extractAffectedLinksFromDonation(d));

                const currentSplits = Array.isArray(d.linkSplit) ? d.linkSplit : [];
                const removedAmount = currentSplits
                    .filter(isMatchingLink)
                    .reduce((sum, l) => sum + (Number(l.amount) || 0), 0);

                const keptRealLinks = currentSplits.filter(l => !isUnallocatedLink(l) && !isMatchingLink(l));
                const existingUnallocated = currentSplits
                    .filter(l => isUnallocatedLink(l))
                    .reduce((sum, l) => sum + (Number(l.amount) || 0), 0);

                const totalAllocatedRemaining = keptRealLinks.reduce((sum, l) => sum + (Number(l.amount) || 0), 0);
                const newUnallocatedAmount = Math.max(
                    0,
                    existingUnallocated + removedAmount > 0
                        ? (Number(d.amount) || 0) - totalAllocatedRemaining
                        : (Number(d.amount) || 0) - totalAllocatedRemaining
                );

                const nextLinkSplit: DonationLink[] = [...keptRealLinks];
                if (newUnallocatedAmount > 0.009 || nextLinkSplit.length === 0) {
                    nextLinkSplit.push({
                        linkId: 'unallocated',
                        linkName: 'Unallocated',
                        linkType: 'general',
                        amount: nextLinkSplit.length === 0 ? (Number(d.amount) || 0) : newUnallocatedAmount,
                    });
                }

                const nextCaseId = keptRealLinks.find(l => l.caseId)?.caseId;
                const updatePayload: Record<string, any> = {
                    linkSplit: nextLinkSplit,
                    updatedAt: FieldValue.serverTimestamp(),
                };

                if ((d as any).campaignId === initiativeId || (targetCaseId && (d as any).campaignId === targetCaseId)) {
                    updatePayload.campaignId = FieldValue.delete();
                    updatePayload.campaignName = FieldValue.delete();
                }
                if ((d as any).leadId === initiativeId || (targetCaseId && (d as any).leadId === targetCaseId)) {
                    updatePayload.leadId = FieldValue.delete();
                }
                if (nextCaseId) {
                    updatePayload.caseId = nextCaseId;
                } else if (keptRealLinks.length === 0 || (d as any).caseId === targetCaseId || (d as any).caseId === initiativeId) {
                    updatePayload.caseId = FieldValue.delete();
                }

                batch.update(snap.ref, updatePayload);
                updatedCount++;
            }

            await batch.commit();
        }

        for (const id of donationIds) {
            await recordAuditLogAction({
                targetId: id,
                targetCollection: 'donations',
                module: 'donations',
                action: 'UNLINK',
                description: `Deallocated from ${initiativeType}: ${targetName} (returned to unallocated pool)`,
                performedBy: updatedBy || { id: 'system', name: 'System' },
                metadata: { initiativeId, initiativeType, targetName }
            });
        }

        await syncInitiativeCollectedTotals(adminDb, affectedLinks);

        try {
            const { extractCaseIdsFromDonation } = await import('@/lib/storage-path');
            const { renameDonationStorageFolderAction } = await import('@/app/settings/data-health/actions');
            for (const id of donationIds) {
                const dSnap = await adminDb.collection('donations').doc(id).get();
                if (dSnap.exists) {
                    await renameDonationStorageFolderAction(id, undefined, extractCaseIdsFromDonation(dSnap.data()));
                }
            }
        } catch (storageErr) {
            console.error('Non-fatal storage sync error during bulkDeallocateFromInitiativeAction:', storageErr);
        }

        revalidateFinancialPaths(affectedLinks);

        return {
            success: true,
            message: `Deallocated ${updatedCount} donation(s) from ${targetName} and recalculated totals.`,
        };
    } catch (error: any) {
        return { success: false, message: error.message };
    }
}

export async function deallocateDonationFromInitiativeAction(
    donationId: string,
    initiativeId: string,
    initiativeType: 'campaign' | 'lead',
    updatedBy?: { id: string; name: string }
): Promise<{ success: boolean; message: string }> {
    return bulkDeallocateFromInitiativeAction([donationId], initiativeId, initiativeType, updatedBy);
}

/**
 * Links an unallocated (or partially unallocated) donation to a specific Campaign or Lead,
 * updating linkSplit, caseId, audit logs, and initiative collectedAmount atomically on the server.
 */
export async function linkDonationToInitiativeAction(
    donationId: string,
    targetId: string,
    targetType: 'campaign' | 'lead',
    targetName: string,
    requestedAmount: number,
    updatedBy?: { id: string; name: string }
): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };

    try {
        const donationRef = adminDb.collection('donations').doc(donationId);
        const donationSnap = await donationRef.get();
        if (!donationSnap.exists) return { success: false, message: 'Donation record not found.' };

        const d = donationSnap.data() as Donation;
        const collName = targetType === 'campaign' ? 'campaigns' : 'leads';
        const initSnap = await adminDb.collection(collName).doc(targetId).get();
        const initData = initSnap.exists ? (initSnap.data() as any) : null;
        const targetCaseId = initData?.caseId ? String(initData.caseId).trim() : undefined;
        const resolvedName = initData?.name || targetName;

        const existingRealLinks = (d.linkSplit || []).filter(l => l && !isUnallocatedLink(l) && Number(l.amount) > 0);
        const alreadyAllocated = existingRealLinks.reduce((sum, l) => sum + (Number(l.amount) || 0), 0);
        const unallocatedBalance = Math.max(0, (Number(d.amount) || 0) - alreadyAllocated);

        const linkAmount = Math.min(Number(requestedAmount) || 0, unallocatedBalance);
        if (linkAmount <= 0.009) {
            return { success: false, message: 'No unallocated balance remaining on this donation.' };
        }

        const newLink: DonationLink = {
            linkId: targetId,
            ...(targetCaseId ? { caseId: targetCaseId } : {}),
            linkName: resolvedName,
            linkType: targetType,
            amount: linkAmount,
        };

        const nextLinkSplit: DonationLink[] = [...existingRealLinks, newLink];
        const remainingUnallocated = Math.max(0, unallocatedBalance - linkAmount);
        if (remainingUnallocated > 0.009) {
            nextLinkSplit.push({
                linkId: 'unallocated',
                linkName: 'Unallocated',
                linkType: 'general',
                amount: remainingUnallocated,
            });
        }

        const primaryCaseId = existingRealLinks.find(l => l.caseId)?.caseId || targetCaseId;

        await donationRef.update({
            linkSplit: nextLinkSplit,
            campaignId: FieldValue.delete(),
            campaignName: FieldValue.delete(),
            leadId: FieldValue.delete(),
            caseId: primaryCaseId ? primaryCaseId : FieldValue.delete(),
            updatedAt: FieldValue.serverTimestamp(),
        });

        await recordAuditLogAction({
            targetId: donationId,
            targetCollection: 'donations',
            module: 'donations',
            action: 'LINK',
            description: `Allocated ₹${linkAmount.toLocaleString('en-IN')} to ${targetType}: ${resolvedName}`,
            performedBy: updatedBy || { id: 'system', name: 'System' },
            metadata: { targetId, targetType, targetName: resolvedName, linkAmount }
        });

        await syncInitiativeCollectedTotals(adminDb, nextLinkSplit);

        try {
            const { extractCaseIdsFromDonation } = await import('@/lib/storage-path');
            const { renameDonationStorageFolderAction } = await import('@/app/settings/data-health/actions');
            await renameDonationStorageFolderAction(donationId, undefined, extractCaseIdsFromDonation({ linkSplit: nextLinkSplit, caseId: primaryCaseId }));
        } catch (storageErr) {
            console.error('Non-fatal storage sync error during linkDonationToInitiativeAction:', storageErr);
        }

        revalidateFinancialPaths(nextLinkSplit);

        return { success: true, message: `₹${linkAmount.toLocaleString('en-IN')} allocated to ${resolvedName} and totals synced.` };
    } catch (error: any) {
        return { success: false, message: error.message };
    }
}

export async function bulkRecalculateInitiativeTotalsAction(): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };

    try {
        const [campaignsSnap, leadsSnap, donationsSnap] = await Promise.all([
            adminDb.collection('campaigns').get(),
            adminDb.collection('leads').get(),
            adminDb.collection('donations').where('status', '==', 'Verified').get(),
        ]);

        const allInitiatives = [
            ...campaignsSnap.docs.map((d: any) => ({ ref: d.ref, id: d.id, type: 'campaign', data: d.data() as Campaign })),
            ...leadsSnap.docs.map((d: any) => ({ ref: d.ref, id: d.id, type: 'lead', data: d.data() as Lead }))
        ];

        const updates: { ref: any; finalCollected: number }[] = [];

        for (const init of allInitiatives) {
            const allowedTypes = (init.data as any).allowedDonationTypes && (init.data as any).allowedDonationTypes.length > 0
                ? (init.data as any).allowedDonationTypes
                : [...donationCategories];

            const collectionName = init.type === 'campaign' ? 'campaigns' : 'leads';
            const beneficiariesSnap = await adminDb.collection(collectionName).doc(init.id).collection('beneficiaries').get();
            const zakatAllocatedSum = beneficiariesSnap.docs.reduce((sum: any, bDoc: any) => {
                const bData = bDoc.data();
                return sum + (bData.isEligibleForZakat ? (Number(bData.zakatAllocation) || 0) : 0);
            }, 0);

            let zakatSumForGoal = 0;
            let otherEligibleSum = 0;

            donationsSnap.docs.forEach((doc: any) => {
                const d = doc.data() as Donation;
                
                const split = getDonationLinkForInitiative(d, init.id, (init.data as any)?.caseId, init.type as any);

                if (split) {
                    const totalDonation = d.amount || 1;
                    const prop = split.amount / totalDonation;
                    const typeSplits = (d.typeSplit && d.typeSplit.length > 0)
                        ? d.typeSplit
                        : (d.type ? [{ category: d.type, amount: d.amount, forFundraising: true }] : []);
                    
                    typeSplits.forEach((s: any) => {
                        const cat = (s.category as any) === 'General' || (s.category as any) === 'Sadqa' ? 'Sadaqah' : s.category;
                        const isAllowed = allowedTypes.some((t: string) => t.toLowerCase() === String(cat).toLowerCase());
                        const isForGoal = String(cat).toLowerCase() !== 'zakat' || s.forFundraising !== false;
                        
                        if (isAllowed && isForGoal) {
                            const amount = (Number(s.amount) || 0) * prop;
                            if (String(cat).toLowerCase() === 'zakat') zakatSumForGoal += amount;
                            else otherEligibleSum += amount;
                        }
                    });
                }
            });

            const zakatSurplus = Math.max(0, zakatSumForGoal - zakatAllocatedSum);
            const finalCollected = otherEligibleSum + zakatSurplus;
            updates.push({ ref: init.ref, finalCollected });
        }

        const CHUNK_SIZE = 400;
        for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
            const batch = adminDb.batch();
            const chunk = updates.slice(i, i + CHUNK_SIZE);
            chunk.forEach(u => {
                batch.update(u.ref, { collectedAmount: u.finalCollected, updatedAt: FieldValue.serverTimestamp() });
            });
            await batch.commit();
        }
        
        revalidateFinancialPaths(
            allInitiatives.map(i => ({ linkId: i.id, linkType: i.type as 'campaign' | 'lead', linkName: '', amount: 0 }))
        );
        return { success: true, message: `Re-synchronized financial totals for ${allInitiatives.length} initiatives.` };
    } catch (error: any) {
        return { success: false, message: error.message };
    }
}

export async function linkDonationToDonorAction(donationId: string, donorId: string, updatedBy: {id: string, name: string}): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
    try {
        const donorSnap = await adminDb.collection('donors').doc(donorId).get();
        const donorName = donorSnap.exists ? (donorSnap.data()?.name || '') : '';
        await adminDb.collection('donations').doc(donationId).update({
            donorId,
            ...(donorName ? { donorName } : {}),
            updatedAt: FieldValue.serverTimestamp()
        });
        await recordAuditLogAction({
            targetId: donationId,
            targetCollection: 'donations',
            module: 'donations',
            action: 'MAP',
            description: `Linked to donor profile ID: ${donorId}`,
            performedBy: { id: updatedBy.id, name: updatedBy.name },
            metadata: { donorId }
        });
        try {
            const { renameDonationStorageFolderAction } = await import('@/app/settings/data-health/actions');
            await renameDonationStorageFolderAction(donationId);
        } catch (e) {
            console.error('Non-fatal storage sync error during linkDonationToDonorAction:', e);
        }
        revalidatePath('/donations');
        return { success: true, message: 'Identity Resolution Finalized.' };
    } catch (e: any) {
        return { success: false, message: e.message };
    }
}

export async function syncAllDonationsToDonorsAction(): Promise<{ success: boolean; message: string; count: number }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE, count: 0 };
    try {
        const [donorsSnap, donationsSnap] = await Promise.all([
            adminDb.collection('donors').get(),
            adminDb.collection('donations').where('donorId', '==', null).get()
        ]);
        const donorPhoneMap = new Map(donorsSnap.docs.map((doc: any) => [doc.data().phone, { id: doc.id, name: doc.data().name || '' }]));
        const batch = adminDb.batch();
        const matchedIds: string[] = [];
        let count = 0;
        donationsSnap.docs.forEach((doc: any) => {
            const data = doc.data();
            const matched = donorPhoneMap.get(data.donorPhone) as { id: string; name: string } | undefined;
            if (matched) {
                batch.update(doc.ref, {
                    donorId: matched.id,
                    ...(matched.name ? { donorName: matched.name } : {}),
                    updatedAt: FieldValue.serverTimestamp()
                });
                matchedIds.push(doc.id);
                count++;
            }
        });
        if (count > 0) await batch.commit();
        if (matchedIds.length > 0) {
            try {
                const { renameDonationStorageFolderAction } = await import('@/app/settings/data-health/actions');
                for (const id of matchedIds) {
                    await renameDonationStorageFolderAction(id);
                }
            } catch (e) {
                console.error('Non-fatal storage sync error during syncAllDonationsToDonorsAction:', e);
            }
        }
        revalidatePath('/donations');
        return { success: true, message: `Synchronized ${count} identities.`, count };
    } catch (e: any) {
        return { success: false, message: e.message, count: 0 };
    }
}

export async function syncInitiativeLinkMetadataAdmin(
    db: any,
    initiativeType: 'campaign' | 'lead',
    initiativeId: string
): Promise<number> {
    const cleanId = String(initiativeId || '').replace(/^(campaign|lead)_/, '').trim();
    if (!db || !cleanId) return 0;

    const collectionName = initiativeType === 'campaign' ? 'campaigns' : 'leads';
    const initSnap = await db.collection(collectionName).doc(cleanId).get();
    if (!initSnap.exists) return 0;

    const initData = initSnap.data() || {};
    const canonicalName = typeof initData.name === 'string' ? initData.name.trim() : '';
    const canonicalCaseId = typeof initData.caseId === 'string' ? initData.caseId.trim() : '';

    const donationsSnap = await db.collection('donations').get();
    const pendingUpdates: { ref: any; data: Record<string, any> }[] = [];

    donationsSnap.docs.forEach((dDoc: any) => {
        const dData = dDoc.data();
        let needsUpdate = false;
        let updatedLinkSplit = dData.linkSplit;
        let updatedCaseId = dData.caseId;
        let updatedCampaignId = dData.campaignId;
        let updatedLeadId = dData.leadId;

        const directFieldVal = initiativeType === 'campaign' ? String(dData.campaignId || '').trim() : String(dData.leadId || '').trim();
        const matchesDirect = directFieldVal === cleanId || (canonicalCaseId && directFieldVal === canonicalCaseId);

        if (matchesDirect) {
            if (initiativeType === 'campaign' && updatedCampaignId !== cleanId) {
                updatedCampaignId = cleanId;
                needsUpdate = true;
            }
            if (initiativeType === 'lead' && updatedLeadId !== cleanId) {
                updatedLeadId = cleanId;
                needsUpdate = true;
            }
            if (canonicalCaseId && updatedCaseId !== canonicalCaseId) {
                updatedCaseId = canonicalCaseId;
                needsUpdate = true;
            }
        }

        if (Array.isArray(dData.linkSplit)) {
            updatedLinkSplit = dData.linkSplit.map((link: any) => {
                if (!link || isUnallocatedLink(link)) return link;
                const lType = link.linkType;
                if (lType && lType !== initiativeType) return link;

                const strippedId = String(link.linkId || '').replace(/^(campaign|lead)_/, '').trim();
                if (strippedId !== cleanId) return link;

                const nextName = canonicalName || link.linkName;
                const nextCaseId = canonicalCaseId || link.caseId;
                if (
                    link.linkId !== cleanId ||
                    link.linkType !== initiativeType ||
                    (nextName && link.linkName !== nextName) ||
                    (nextCaseId && link.caseId !== nextCaseId)
                ) {
                    needsUpdate = true;
                    return {
                        ...link,
                        linkType: initiativeType,
                        linkId: cleanId,
                        ...(nextName ? { linkName: nextName } : {}),
                        ...(nextCaseId ? { caseId: nextCaseId } : {}),
                    };
                }
                return link;
            });

            const firstLinked = updatedLinkSplit.find((l: any) => l && !isUnallocatedLink(l));
            if (firstLinked && String(firstLinked.linkId || '').trim() === cleanId && canonicalCaseId && updatedCaseId !== canonicalCaseId) {
                updatedCaseId = canonicalCaseId;
                needsUpdate = true;
            }
        }

        if (needsUpdate) {
            const payload: Record<string, any> = { updatedAt: FieldValue.serverTimestamp() };
            if (updatedLinkSplit !== undefined) payload.linkSplit = updatedLinkSplit;
            if (updatedCaseId !== undefined) payload.caseId = updatedCaseId;
            if (updatedCampaignId !== undefined) payload.campaignId = updatedCampaignId;
            if (updatedLeadId !== undefined) payload.leadId = updatedLeadId;
            pendingUpdates.push({ ref: dDoc.ref, data: payload });
        }
    });

    const CHUNK_SIZE = 400;
    for (let i = 0; i < pendingUpdates.length; i += CHUNK_SIZE) {
        const batch = db.batch();
        pendingUpdates.slice(i, i + CHUNK_SIZE).forEach((u) => batch.update(u.ref, u.data));
        await batch.commit();
    }

    return pendingUpdates.length;
}

export async function syncInitiativeTotalsByIdAction(
    initiativeType: 'campaign' | 'lead',
    initiativeId: string
): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };
    try {
        const cleanId = String(initiativeId || '').replace(/^(campaign|lead)_/, '').trim();
        if (!cleanId) return { success: false, message: 'Invalid initiative ID.' };
        await syncInitiativeLinkMetadataAdmin(adminDb, initiativeType, cleanId);
        const links: DonationLink[] = [{ linkId: cleanId, linkName: '', linkType: initiativeType, amount: 0 }];
        await syncInitiativeCollectedTotals(adminDb, links);
        revalidateFinancialPaths(links);
        return { success: true, message: 'Initiative totals synchronized.' };
    } catch (e: any) {
        return { success: false, message: e.message };
    }
}
