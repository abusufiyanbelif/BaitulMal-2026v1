import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Safely traverses an object to retrieve a nested value.
 */
export function getNestedValue(obj: any, path: string, defaultValue: any = undefined) {
    if (typeof path !== 'string') {
        console.warn('getNestedValue: Path Must Be A String.');
        return defaultValue;
    }
    const keys = path.split('.');
    let result = obj;
    for (const key of keys) {
        result = result?.[key];
        if (result === undefined) {
            if (keys[0] === 'permissions' && keys.length >= 3) {
                const moduleName = keys[1];
                const action = keys[2];
                if (action !== 'admin' && obj?.permissions?.[moduleName]?.admin === true) {
                    return true;
                }
            }
            return defaultValue;
        }
    }
    
    if (result === false && keys[0] === 'permissions' && keys.length >= 3) {
        const moduleName = keys[1];
        const action = keys[2];
        if (action !== 'admin' && obj?.permissions?.[moduleName]?.admin === true) {
            return true;
        }
    }
    
    return result;
}

/**
 * Safely sets a nested value within an object, creating intermediaries as needed.
 */
export function set(obj: any, path: string, value: any) {
    if (typeof path !== 'string') {
        console.warn('set: Path Must Be A String.');
        return obj;
    }
    const keys = path.split('.');
    let current = obj;
    for (let i = 0; i < keys.length - 1; i++) {
        const key = keys[i];
        if (current[key] === undefined || typeof current[key] !== 'object' || current[key] === null) {
            current[key] = {};
        }
        current = current[key];
    }
    current[keys[keys.length - 1]] = value;
    return obj;
}

/**
 * Extracts initials from a name for avatar fallbacks.
 */
export function getInitials(name: string | null | undefined): string {
    if (!name || name.trim().length === 0) return 'U';
    return name
      .trim()
      .split(/\s+/)
      .map((n) => n[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();
}

/**
 * Formats A Number As Indian Rupee (INR) Currency.
 */
export function formatCurrency(amount: number | null | undefined): string {
    const val = amount ?? 0;
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    }).format(val);
}

/**
 * Formats A Date String Or Object Into An Organization Standard Display.
 */
export function formatDate(dateInput: any, options?: Intl.DateTimeFormatOptions): string {
    if (!dateInput) return 'N/A';
    
    let date: Date;
    if (typeof dateInput === 'string') {
        date = new Date(dateInput);
    } else if (dateInput && typeof (dateInput as any).toDate === 'function') {
        // Handle Firestore Timestamp
        date = (dateInput as any).toDate();
    } else {
        date = dateInput as Date;
    }

    if (!(date instanceof Date) || isNaN(date.getTime())) return 'Invalid Date';
    
    const defaultOptions: Intl.DateTimeFormatOptions = {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
    };
    return new Intl.DateTimeFormat('en-IN', options || defaultOptions).format(date);
}

/**
 * Helper to generate a change list from two objects.
 */
export function generateChanges(oldVal: any, newVal: any): { field: string, old: any, new: any }[] {
    const changes: { field: string, old: any, new: any }[] = [];
    
    // If both are missing, no changes
    if (!oldVal && !newVal) return changes;

    // Handle CREATE scenario: Everything in newVal is a change from N/A
    if (!oldVal && newVal) {
        Object.keys(newVal).forEach(key => {
            if (['updatedAt', 'createdAt', 'id', 'assignedVerifiers', 'assignedVerifierIds', 'requestedBy', 'status', 'module', 'targetId', 'targetCollection', 'revalidatePath'].includes(key)) return;
            changes.push({
                field: key,
                old: 'N/A',
                new: newVal[key]
            });
        });
        return changes;
    }

    // Handle DELETE scenario: Everything in oldVal is a change to N/A
    if (oldVal && !newVal) {
        Object.keys(oldVal).forEach(key => {
            if (['updatedAt', 'createdAt', 'id', 'assignedVerifiers', 'assignedVerifierIds', 'requestedBy', 'status', 'module', 'targetId', 'targetCollection', 'revalidatePath'].includes(key)) return;
            changes.push({
                field: key,
                old: oldVal[key],
                new: 'DELETED'
            });
        });
        return changes;
    }

    const allKeys = Array.from(new Set([...Object.keys(oldVal), ...Object.keys(newVal)]));
    
    for (const key of allKeys) {
        if (['updatedAt', 'createdAt', 'id', 'assignedVerifiers', 'assignedVerifierIds', 'requestedBy', 'status', 'module', 'targetId', 'targetCollection', 'revalidatePath'].includes(key)) continue;
        
        const oldValStr = JSON.stringify(oldVal[key]);
        const newValStr = JSON.stringify(newVal[key]);
        
        if (oldValStr !== newValStr) {
            changes.push({
                field: key,
                old: oldVal[key] ?? 'N/A',
                new: newVal[key] ?? 'N/A'
            });
        }
    }
    
    return changes;
}

/**
 * Resolves an image source URL, bypassing the proxy for local assets
 * while routing remote URLs through the system proxy for compatibility.
 */
export function getImageSrc(url: string | null | undefined): string {
    if (!url) return '';
    
    // If it's a local asset (starts with /), return as is
    if (url.startsWith('/')) {
        return url;
    }
    
    // If it's an external URL, route through the proxy
    if (url.startsWith('http')) {
        return `/api/image-proxy?url=${encodeURIComponent(url)}`;
    }
    
    return url;
}

/**
 * Converts any object into a plain object safe for Next.js Server Actions.
 * This removes non-serializable properties like class instances (e.g. Firestore Timestamps).
 */
export function serializeForAction<T>(data: T): T {
    if (data === null || data === undefined) return data;
    return JSON.parse(JSON.stringify(data, (key, value) => 
        value === undefined ? null : value
    ));
}

/**
 * Constructs a comprehensive share text message for a donation record.
 */
export function getDonationShareText(donation: any, extraContext?: { leadName?: string; campaignName?: string }): string {
    if (!donation) return '';

    const formattedAmount = `₹${Number(donation.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
    const caseOrReceiptId = donation.caseId || donation.linkSplit?.[0]?.caseId || donation.id?.toUpperCase();
    const initiative = donation.linkSplit?.[0]?.linkName || extraContext?.leadName || extraContext?.campaignName || 'General Cause';

    const lines = [
        `📜 Official Contribution Certificate`,
        `Organization: Baitulmal Samajik Sanstha Solapur`,
        `----------------------------------------`,
        `• Donor Name: ${donation.donorName || 'Generous Contributor'}`,
        `• Total Impact: ${formattedAmount}`,
        `• Receipt / Case ID: ${caseOrReceiptId}`,
        `• Payment Mode: ${donation.donationType || 'Verified Transfer'}`,
        `• Target Initiative: ${initiative}`,
        `• Issue Date: ${donation.donationDate || 'N/A'}`,
        `• Receiver Entity: ${donation.receiverName || 'Baitulmal Solapur'}`,
        `----------------------------------------`,
        `Reg. No: Solapur/0000373/2025 | PAN: AAPAB1213J`,
        `JazakAllah Khair! May Allah accept your contribution and bless you abundantly.`
    ];

    return lines.join('\n');
}

/**
 * Returns true if a linkSplit entry represents unallocated / general organization pool funds
 * rather than a specific campaign or lead initiative.
 */
export function isUnallocatedLink(link: any): boolean {
    if (!link) return true;
    const lId = String(link.linkId || '').trim().toLowerCase();
    return link.linkType === 'general' || lId === 'unallocated' || lId === 'unlinked' || lId === '';
}

/**
 * Returns only real initiative allocations (campaign / lead) for a donation,
 * falling back to legacy campaignId / leadId fields when linkSplit is empty.
 */
export function getAllocatedLinks(d: any): any[] {
    if (!d) return [];
    if (Array.isArray(d.linkSplit) && d.linkSplit.length > 0) {
        return d.linkSplit
            .filter((l: any) => !isUnallocatedLink(l) && Number(l.amount || 0) > 0)
            .map((l: any) => {
                if (l.linkType) return l;
                const rawId = String(l.linkId || '').trim();
                const inferredType = rawId.startsWith('campaign_')
                    ? 'campaign'
                    : rawId.startsWith('lead_')
                        ? 'lead'
                        : undefined;
                return inferredType ? { ...l, linkType: inferredType } : l;
            });
    }
    if (d.campaignId) {
        return [{
            linkId: d.campaignId,
            caseId: d.caseId,
            linkName: d.campaignName || 'Campaign',
            linkType: 'campaign',
            amount: Number(d.amount) || 0,
        }];
    }
    if (d.leadId) {
        return [{
            linkId: d.leadId,
            caseId: d.caseId,
            linkName: d.linkName || 'Lead',
            linkType: 'lead',
            amount: Number(d.amount) || 0,
        }];
    }
    return [];
}

/**
 * Total amount of this donation currently allocated to specific campaigns or leads.
 */
export function getDonationAllocatedAmount(d: any): number {
    return getAllocatedLinks(d).reduce((sum, l) => sum + (Number(l.amount) || 0), 0);
}

/**
 * Remaining unallocated balance of this donation available for linking.
 */
export function getDonationUnallocatedAmount(d: any): number {
    const total = Number(d?.amount) || 0;
    return Math.max(0, total - getDonationAllocatedAmount(d));
}

/**
 * Returns true if the donation has no allocations to any specific campaign or lead.
 */
export function isDonationFullyUnallocated(d: any): boolean {
    return getAllocatedLinks(d).length === 0;
}

function doesLinkEntryMatchInitiative(
    l: any,
    cleanId: string,
    cleanCaseId: string,
    targetType?: 'campaign' | 'lead'
): boolean {
    if (!l || isUnallocatedLink(l)) return false;
    const lId = String(l.linkId || '').trim();
    const strippedLId = lId.replace(/^(campaign|lead)_/, '');
    const lCaseId = String(l.caseId || '').trim();
    const lType = l.linkType;

    if (targetType && lType && lType !== 'general' && lType !== targetType) return false;

    if (cleanId && (lId === cleanId || strippedLId === cleanId)) return true;
    if (cleanCaseId && (lId === cleanCaseId || strippedLId === cleanCaseId)) return true;

    // Only allow cached caseId fallback if linkId doesn't explicitly reference another document ID
    const canUseCaseFallback = !strippedLId || strippedLId === cleanId || (!!cleanCaseId && strippedLId === cleanCaseId);
    if (canUseCaseFallback && cleanCaseId && lCaseId && lCaseId === cleanCaseId) return true;
    if (canUseCaseFallback && cleanId && lCaseId && lCaseId === cleanId) return true;

    return false;
}

/**
 * Checks if a donation record is linked to a specific campaign/lead initiative.
 * Supports matching against initiative document ID, Case ID, prefixed IDs (campaign_*, lead_*),
 * linkSplit entries, and direct caseId/campaignId/leadId fields.
 */
export function isDonationLinkedToInitiative(
    d: any,
    targetId: string,
    targetCaseId?: string,
    targetType?: 'campaign' | 'lead'
): boolean {
    if (!d) return false;
    const cleanId = String(targetId || '').trim();
    const cleanCaseId = String(targetCaseId || '').trim();

    if (!cleanId && !cleanCaseId) return false;

    // Check linkSplit array first when present
    if (Array.isArray(d.linkSplit) && d.linkSplit.length > 0) {
        const hasRealLinks = d.linkSplit.some((l: any) => !isUnallocatedLink(l));
        const matchesLinkSplit = d.linkSplit.some((l: any) => doesLinkEntryMatchInitiative(l, cleanId, cleanCaseId, targetType));
        if (matchesLinkSplit) return true;
        // If linkSplit explicitly exists (even if only 'unallocated'), don't falsely match stale legacy fields unless linkSplit has no real links AND legacy IDs weren't cleaned
        if (hasRealLinks) return false;
    }

    // Direct legacy field matches (only when linkSplit is empty/absent)
    if (cleanId && (d.campaignId === cleanId || d.leadId === cleanId)) return true;
    if (cleanCaseId && (d.campaignId === cleanCaseId || d.leadId === cleanCaseId)) return true;
    if (cleanCaseId && d.caseId && String(d.caseId).trim() === cleanCaseId && (!Array.isArray(d.linkSplit) || d.linkSplit.length === 0)) return true;

    return false;
}

/**
 * Retrieves the specific linkSplit entry from a donation for a campaign/lead initiative.
 */
export function getDonationLinkForInitiative(
    d: any,
    targetId: string,
    targetCaseId?: string,
    targetType?: 'campaign' | 'lead'
): any | null {
    if (!d) return null;
    const cleanId = String(targetId || '').trim();
    const cleanCaseId = String(targetCaseId || '').trim();

    if (Array.isArray(d.linkSplit) && d.linkSplit.length > 0) {
        const matches = d.linkSplit.filter((l: any) => doesLinkEntryMatchInitiative(l, cleanId, cleanCaseId, targetType));
        if (matches.length > 0) {
            const totalMatchedAmount = matches.reduce((sum: number, m: any) => sum + (Number(m.amount) || 0), 0);
            return { ...matches[0], amount: totalMatchedAmount };
        }
    }

    if (isDonationLinkedToInitiative(d, targetId, targetCaseId, targetType)) {
        return {
            linkId: targetId,
            caseId: targetCaseId,
            linkType: targetType || 'general',
            amount: d.amount || 0
        };
    }

    return null;
}

/**
 * Computes live fundraising goal figures for an initiative from a list of donations.
 * Matches server-side syncInitiativeCollectedTotals logic, including allowed types and Zakat surplus.
 */
export function computeInitiativeCollectedBreakdown(
    donations: any[],
    initiative: { id: string; caseId?: string; allowedDonationTypes?: string[] },
    type: 'campaign' | 'lead',
    allCategories: readonly string[],
    zakatAllocatedSum?: number
) {
    const allowedTypes = initiative.allowedDonationTypes && initiative.allowedDonationTypes.length > 0
        ? initiative.allowedDonationTypes
        : allCategories;

    let zakatForGoal = 0;
    let totalZakatReceived = 0;
    let zakatGoalFlaggedTotal = 0;
    let otherEligible = 0;
    let totalVerifiedLinked = 0;
    let linkedVerifiedCount = 0;
    let pendingGoalCollected = 0;

    (donations || []).forEach((d) => {
        if (!d) return;
        if (d.status !== 'Verified' && d.status !== 'Pending') return;
        if (!isDonationLinkedToInitiative(d, initiative.id, initiative.caseId, type)) return;

        const split = getDonationLinkForInitiative(d, initiative.id, initiative.caseId, type);
        const amountForThis = Number(split?.amount) || 0;
        if (amountForThis <= 0) return;

        const totalDonationAmount = Number(d.amount) > 0 ? Number(d.amount) : 1;
        const proportion = amountForThis / totalDonationAmount;
        const typeSplits = (d.typeSplit && d.typeSplit.length > 0)
            ? d.typeSplit
            : (d.type ? [{ category: d.type, amount: d.amount, forFundraising: true }] : [{ category: 'Sadaqah', amount: d.amount, forFundraising: true }]);

        if (d.status === 'Verified') {
            linkedVerifiedCount += 1;
            totalVerifiedLinked += amountForThis;
        }

        typeSplits.forEach((ts: any) => {
            const rawCat = String(ts.category || '').trim();
            const cat = rawCat === 'General' || rawCat === 'Sadqa' ? 'Sadaqah' : rawCat;
            const isZakat = cat.toLowerCase() === 'zakat';
            const isAllowed = allowedTypes.some(t => t.toLowerCase() === cat.toLowerCase());
            const amt = (Number(ts.amount) || 0) * proportion;

            if (d.status === 'Verified' && isZakat) {
                totalZakatReceived += amt;
                if (ts.forFundraising !== false) zakatGoalFlaggedTotal += amt;
            }

            // Allowed initiative categories count toward Goal regardless of legacy per-donation forFundraising=false defaults;
            // Zakat cash allocations (zakatAllocatedSum) are subtracted below so Zakat is never double-counted.
            if (isAllowed) {
                if (d.status === 'Verified') {
                    if (isZakat) zakatForGoal += amt;
                    else otherEligible += amt;
                } else if (d.status === 'Pending') {
                    pendingGoalCollected += amt;
                }
            }
        });
    });

    const zakatSurplus = zakatAllocatedSum !== undefined
        ? Math.max(0, zakatForGoal - zakatAllocatedSum)
        : zakatForGoal;

    return {
        zakatForGoal,
        totalZakatReceived,
        zakatGoalFlaggedTotal,
        otherEligible,
        zakatSurplus,
        grossGoalCollected: otherEligible + zakatForGoal,
        netGoalCollected: otherEligible + zakatSurplus,
        totalVerifiedLinked,
        linkedVerifiedCount,
        pendingGoalCollected,
    };
}

/**
 * Resolves the authoritative goal collected amount for an initiative without sticking to stale higher docCollected.
 */
export function resolveInitiativeDisplayCollected(
    initiative: any,
    breakdown: ReturnType<typeof computeInitiativeCollectedBreakdown>,
    hasKnownZakatAllocation: boolean
): number {
    const rawDocCollected = initiative?.collectedAmount ?? initiative?.collected ?? initiative?.raisedAmount;
    const hasDocCollected = rawDocCollected !== undefined && rawDocCollected !== null && !isNaN(Number(rawDocCollected));
    const docCollected = hasDocCollected ? Number(rawDocCollected) : 0;

    if (breakdown.linkedVerifiedCount === 0) {
        return 0;
    }

    if (hasKnownZakatAllocation) {
        return breakdown.netGoalCollected;
    }

    // When beneficiary zakat allocations aren't loaded (e.g. list cards),
    // trust docCollected only if it lies within the mathematically valid range [otherEligible, grossGoalCollected].
    if (
        hasDocCollected &&
        docCollected >= breakdown.otherEligible - 0.01 &&
        docCollected <= breakdown.grossGoalCollected + 0.01
    ) {
        return docCollected;
    }

    return breakdown.grossGoalCollected;
}

export type MemberInitiativeSectionId =
    | 'published'
    | 'internal'
    | 'hold'
    | 'rejected'
    | 'completed_published'
    | 'completed_internal';

export function isCompletedInitiativeStatus(status?: string): boolean {
    const s = String(status || '').trim().toLowerCase();
    return s === 'completed' || s === 'closed' || s === 'finished' || s === 'archived';
}

/**
 * Classifies a campaign or lead into a distinct member-hub section by status,
 * separating Published vs Not Published Completed/Archived items alongside Rejected, On Hold, Working, and Live items.
 */
export function classifyMemberInitiativeSection(item: {
    status?: string;
    authenticityStatus?: string;
    publicVisibility?: string;
}): MemberInitiativeSectionId {
    const rawStatus = String(item.status || '').trim().toLowerCase();
    const rawAuth = String(item.authenticityStatus || '').trim().toLowerCase();
    const rawVis = String(item.publicVisibility || '').trim().toLowerCase();

    if (rawAuth === 'rejected' || rawStatus === 'rejected') {
        return 'rejected';
    }
    if (isCompletedInitiativeStatus(item.status)) {
        if (rawVis === 'published' && rawAuth === 'verified') {
            return 'completed_published';
        }
        return 'completed_internal';
    }
    if (rawAuth === 'on hold' || rawStatus === 'hold' || rawStatus === 'on hold' || rawVis === 'hold') {
        return 'hold';
    }
    if (rawVis === 'published') {
        return 'published';
    }
    return 'internal';
}

export const SOVEREIGN_ADMIN_UIDS = [
    'cyMl1lQME0Yur1YS3VCms1AvrOJ2',
    'S5efNV5jpTPoxYNv6SnAlv3jNPO2',
    '3gKwUE2JrBT8wngoUxTTN6tLJk03',
    '3gKwUE2JrBT8wngoUxTTN6tLJk0',
] as const;

export const SOVEREIGN_ADMIN_EMAILS = [
    'baitulmalss.solapur@gmail.com',
    'abusufiyan.belif@gmail.com',
    'maazshaikh.official@gmail.com',
    'admin@example.com',
] as const;

export function isSovereignAdminProfile(user?: { id?: string | null; uid?: string | null; email?: string | null } | null): boolean {
    if (!user) return false;
    const uid = user.id || user.uid || '';
    const email = (user.email || '').trim().toLowerCase();
    return (
        (SOVEREIGN_ADMIN_UIDS as readonly string[]).includes(uid) ||
        (SOVEREIGN_ADMIN_EMAILS as readonly string[]).includes(email)
    );
}

export function isAdminRole(role?: string | null): boolean {
    return role === 'Super Admin' || role === 'Admin';
}

export function isSuperAdminRole(role?: string | null): boolean {
    return role === 'Super Admin';
}

/**
 * Checks module or sub-module permission across Standard Users, Scoped Admins, and Super Admins:
 * - Hardcoded Sovereign Admins and `Super Admin` accounts always have full access.
 * - `Admin` accounts with explicitly configured `permissions.<rootModule>` respect those stored flags
 *   (e.g. when User Creation is unchecked in the Admin popup); legacy Admins without explicit keys retain full access.
 * - Standard users require the explicit permission flag (or parent `.admin` flag).
 */
export function hasModulePermission(
    userProfile: { id?: string; email?: string; role?: string; permissions?: Record<string, any> } | null | undefined,
    modulePath: string,
    perm: string = 'read'
): boolean {
    if (!userProfile) return false;
    if (isSovereignAdminProfile(userProfile) || userProfile.role === 'Super Admin') return true;

    const perms = userProfile.permissions as Record<string, any> | undefined;
    const rootModule = modulePath.split('.')[0];
    const hasExplicitFlag = !!getNestedValue(perms, `${modulePath}.${perm}`, false)
        || !!getNestedValue(perms, `${rootModule}.admin`, false);

    if (userProfile.role === 'Admin') {
        if (!perms || !(rootModule in perms)) {
            return true;
        }
        return hasExplicitFlag || !!getNestedValue(perms, `${modulePath}.admin`, false);
    }

    return hasExplicitFlag;
}
