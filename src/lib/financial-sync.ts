'use client';

import { 
    collection, 
    query, 
    where, 
    getDocs, 
    doc, 
    getDoc, 
    updateDoc, 
    serverTimestamp
} from 'firebase/firestore';
import type { Donation, Campaign, Lead, DonationLink, DonationCategory } from './types';
import { donationCategories } from './modules';
import { getDonationLinkForInitiative, isUnallocatedLink } from './utils';

/**
 * Systemic Financial Reconciliation Utility.
 * Ensures the 'collectedAmount' field on Campaigns and Leads perfectly matches 
 * the high-fidelity 'Raised For Goal' logic used in the UI.
 * Handles Zakat Surpluses correctly (Zakat Received - Zakat Allocated).
 */
export async function syncInitiativeCollectedTotals(db: any, links: DonationLink[]) {
    if (!db) return;

    // 1. Identify unique targets affected by these links (excluding general/unallocated)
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
                return cleanId ? `${inferredType}_${cleanId}` : '';
            })
            .filter(Boolean)
    ));

    if (targets.length === 0) return;

    // 2. Fetch all verified donations once for a global audit sweep
    const donationsSnap = await getDocs(query(collection(db, 'donations'), where('status', '==', 'Verified')));
    const allVerifiedDonations = donationsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Donation));

    for (const targetKey of targets) {
        const [type, id] = targetKey.split('_');
        const collectionName = type === 'campaign' ? 'campaigns' : 'leads';
        const initiativeRef = doc(db, collectionName, id);
        const initiativeSnap = await getDoc(initiativeRef);
        
        if (!initiativeSnap.exists()) continue;

        const initiativeData = initiativeSnap.data() as Campaign | Lead;
        const allowedTypes = initiativeData.allowedDonationTypes && initiativeData.allowedDonationTypes.length > 0
            ? initiativeData.allowedDonationTypes
            : [...donationCategories];

        // 3. Fetch current Zakat allocations for this specific initiative
        const beneficiariesSnap = await getDocs(collection(db, collectionName, id, 'beneficiaries'));
        const zakatAllocatedSum = beneficiariesSnap.docs.reduce((sum, bDoc) => {
            const bData = bDoc.data();
            // Important: we only subtract reservations if they are eligible for zakat
            return sum + (bData.isEligibleForZakat ? (Number(bData.zakatAllocation) || 0) : 0);
        }, 0);

        // 4. Calculate total collected sum based on allowed types and Zakat surplus
        let zakatSumForGoal = 0;
        let totalZakatReceived = 0;
        let otherEligibleSum = 0;

        allVerifiedDonations.forEach(d => {
            const split = getDonationLinkForInitiative(d, id, (initiativeData as any)?.caseId, type as 'campaign' | 'lead');
            if (split) {
                const totalDonation = d.amount || 1;
                const proportion = split.amount / totalDonation;
                const typeSplits = (d.typeSplit && d.typeSplit.length > 0)
                    ? d.typeSplit
                    : (d.type ? [{ category: d.type as DonationCategory, amount: d.amount, forFundraising: true }] : []);

                typeSplits.forEach(ts => {
                    const cat = (ts.category as any) === 'General' || (ts.category as any) === 'Sadqa' ? 'Sadaqah' : ts.category;
                    const isZakat = String(cat).toLowerCase() === 'zakat';
                    const amount = ts.amount * proportion;
                    if (isZakat) totalZakatReceived += amount;
                    if (allowedTypes.some(t => t.toLowerCase() === String(cat).toLowerCase())) {
                        const isForGoal = !isZakat || ts.forFundraising !== false;
                        if (isForGoal) {
                            if (isZakat) zakatSumForGoal += amount;
                            else otherEligibleSum += amount;
                        }
                    }
                });
            }
        });

        // Family Zakat disbursements draw from total Zakat first; goal-flagged surplus preserves up to zakatSumForGoal
        const zakatSurplus = Math.min(zakatSumForGoal, Math.max(0, totalZakatReceived - zakatAllocatedSum));
        const finalCollected = otherEligibleSum + zakatSurplus;

        // 5. Secure the reconciliation result
        await updateDoc(initiativeRef, { 
            collectedAmount: finalCollected, 
            zakatAllocatedAmount: zakatAllocatedSum,
            updatedAt: serverTimestamp() 
        });
    }
}