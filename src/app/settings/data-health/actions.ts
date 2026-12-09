'use server';

import { getAdminServices } from '@/lib/firebase-admin-sdk';
import { FieldValue } from 'firebase-admin/firestore';
import { revalidatePath } from 'next/cache';
import { bulkRecalculateInitiativeTotalsAction, syncInitiativeCollectedTotals } from '../../donations/actions';
import { donationCategories } from '@/lib/modules';
import { computeInitiativeCollectedBreakdown, isCompletedInitiativeStatus, isDonationFullyUnallocated } from '@/lib/utils';
import { formatDateToDDMMYYYY, isValidUseCaseId } from '@/lib/use-case-id';

const ADMIN_SDK_ERROR_MESSAGE = 'Operational Failure: Administrative Services Unavailable.';

export interface DataIssue {
    id: string;
    collection: string;
    docId: string;
    field: string;
    module: string;
    severity: 'critical' | 'warning' | 'info';
    issueType: 'missing_field' | 'wrong_value' | 'orphaned_link' | 'stale_status' | 'calculation_drift';
    currentValue: any;
    suggestedValue: any;
    description: string;
    canAutoFix: boolean;
}

export interface ScanResult {
    success: boolean;
    message: string;
    issues: DataIssue[];
    scannedCounts: Record<string, number>;
}

const CANONICAL_INITIATIVE_STATUSES = ['Upcoming', 'Active', 'Completed'] as const;

/** Validates campaign/lead status against canonical values and auto-fixes legacy "Archived"/"Closed" statuses to "Completed". */
function buildInitiativeStatusIssue(collectionName: 'campaigns' | 'leads', docId: string, rawStatus: unknown): DataIssue | null {
    if (!rawStatus) return null;
    const statusStr = String(rawStatus);
    if ((CANONICAL_INITIATIVE_STATUSES as readonly string[]).includes(statusStr)) return null;

    const moduleLabel = collectionName === 'campaigns' ? 'Campaigns' : 'Leads';
    const singular = collectionName === 'campaigns' ? 'Campaign' : 'Lead';

    if (isCompletedInitiativeStatus(statusStr)) {
        return {
            id: `${collectionName}_${docId}_status_legacy`,
            collection: collectionName,
            docId,
            field: 'status',
            module: moduleLabel,
            severity: 'warning',
            issueType: 'wrong_value',
            currentValue: rawStatus,
            suggestedValue: 'Completed',
            description: `${singular} uses legacy status "${statusStr}". Normalize to "Completed".`,
            canAutoFix: true,
        };
    }

    const lower = statusStr.trim().toLowerCase();
    const caseMatch = CANONICAL_INITIATIVE_STATUSES.find((s) => s.toLowerCase() === lower);
    return {
        id: `${collectionName}_${docId}_status_invalid`,
        collection: collectionName,
        docId,
        field: 'status',
        module: moduleLabel,
        severity: caseMatch ? 'warning' : 'critical',
        issueType: 'wrong_value',
        currentValue: rawStatus,
        suggestedValue: caseMatch || 'Upcoming',
        description: `${singular} has invalid status value "${statusStr}". Must be one of: ${CANONICAL_INITIATIVE_STATUSES.join(', ')}.`,
        canAutoFix: Boolean(caseMatch),
    };
}

/**
 * Comprehensive data health scan across all Firestore collections.
 * Checks for:
 * - Donations: missing typeSplit, missing donorId placeholder, missing linkSplit, wrong status defaults
 * - Campaigns: missing collectedAmount, wrong authenticityStatus defaults
 * - Leads: missing collectedAmount, wrong authenticityStatus defaults, missing requiredAmount
 * - Beneficiaries: missing status defaults, missing verificationStatus
 * - Donors: missing phones[] array, missing status defaults
 * - Settings: missing verificationMode (migration from legacy boolean)
 */
export async function scanDataHealthAction(): Promise<ScanResult> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE, issues: [], scannedCounts: {} };

    const issues: DataIssue[] = [];
    const scannedCounts: Record<string, number> = {};

    try {
        const {
            extractStorageObjectPathFromUrl,
            isSharedPurposeBackgroundUrl,
            normalizePurposeFolderName,
        } = await import('@/lib/storage-path');
        const { getDefaultImage } = await import('@/lib/default-images');

        // ============================================================
        // 1. DONATIONS scan
        // ============================================================
        const donationsSnap = await adminDb.collection('donations').get();
        scannedCounts['donations'] = donationsSnap.size;

        donationsSnap.docs.forEach((doc: any) => {
            const d = doc.data();

            // typeSplit missing or empty — required for category calculations
            if (!d.typeSplit || d.typeSplit.length === 0) {
                issues.push({
                    id: `donations_${doc.id}_typeSplit`,
                    collection: 'donations', docId: doc.id,
                    field: 'typeSplit', module: 'Donations',
                    severity: d.type ? 'warning' : 'critical',
                    issueType: 'missing_field',
                    currentValue: d.typeSplit ?? undefined,
                    suggestedValue: d.type && d.amount ? [{ category: d.type, amount: d.amount, forFundraising: false }] : [],
                    description: `Donation record has empty/missing typeSplit. Legacy type="${d.type}" can be migrated.`,
                    canAutoFix: !!d.type && !!d.amount
                });
            }

            // donorId field missing entirely (should be null, not undefined)
            if (d.donorId === undefined) {
                issues.push({
                    id: `donations_${doc.id}_donorId`,
                    collection: 'donations', docId: doc.id,
                    field: 'donorId', module: 'Donations',
                    severity: 'info',
                    issueType: 'missing_field',
                    currentValue: undefined,
                    suggestedValue: null,
                    description: `donorId field is undefined (not null). This breaks identity resolution queries.`,
                    canAutoFix: true
                });
            }

            // linkSplit missing — should exist for all donations for initiative tracking
            if (!d.linkSplit || d.linkSplit.length === 0) {
                issues.push({
                    id: `donations_${doc.id}_linkSplit`,
                    collection: 'donations', docId: doc.id,
                    field: 'linkSplit', module: 'Donations',
                    severity: 'info',
                    issueType: 'missing_field',
                    currentValue: d.linkSplit ?? undefined,
                    suggestedValue: [{ linkId: 'unallocated', linkName: 'Unallocated', linkType: 'general', amount: d.amount || 0 }],
                    description: `Donation has no initiative link. Will be assigned to "Unallocated" general fund.`,
                    canAutoFix: true
                });
            }

            // status field missing
            if (!d.status) {
                issues.push({
                    id: `donations_${doc.id}_status`,
                    collection: 'donations', docId: doc.id,
                    field: 'status', module: 'Donations',
                    severity: 'critical',
                    issueType: 'missing_field',
                    currentValue: d.status,
                    suggestedValue: 'Pending',
                    description: `Donation record has no status field. Defaulting to Pending.`,
                    canAutoFix: true
                });
            }

            // uploadedById missing
            if (!d.uploadedById) {
                issues.push({
                    id: `donations_${doc.id}_uploadedById`,
                    collection: 'donations', docId: doc.id,
                    field: 'uploadedById', module: 'Donations',
                    severity: 'warning',
                    issueType: 'missing_field',
                    currentValue: d.uploadedById,
                    suggestedValue: 'system',
                    description: `Donation record is missing uploadedById (audit trail broken).`,
                    canAutoFix: true
                });
            }

            // Stale legacy links on fully unallocated donations
            if (isDonationFullyUnallocated(d) && (d.campaignId || d.leadId || d.caseId)) {
                if (d.campaignId) {
                    issues.push({
                        id: `donations_${doc.id}_stale_campaignId`,
                        collection: 'donations', docId: doc.id,
                        field: 'campaignId', module: 'Donations',
                        severity: 'warning',
                        issueType: 'orphaned_link',
                        currentValue: d.campaignId,
                        suggestedValue: '__DELETE__',
                        description: `Unallocated donation retains stale legacy campaignId="${d.campaignId}".`,
                        canAutoFix: true
                    });
                }
                if (d.leadId) {
                    issues.push({
                        id: `donations_${doc.id}_stale_leadId`,
                        collection: 'donations', docId: doc.id,
                        field: 'leadId', module: 'Donations',
                        severity: 'warning',
                        issueType: 'orphaned_link',
                        currentValue: d.leadId,
                        suggestedValue: '__DELETE__',
                        description: `Unallocated donation retains stale legacy leadId="${d.leadId}".`,
                        canAutoFix: true
                    });
                }
                if (d.caseId) {
                    issues.push({
                        id: `donations_${doc.id}_stale_caseId`,
                        collection: 'donations', docId: doc.id,
                        field: 'caseId', module: 'Donations',
                        severity: 'warning',
                        issueType: 'orphaned_link',
                        currentValue: d.caseId,
                        suggestedValue: '__DELETE__',
                        description: `Unallocated donation retains stale legacy caseId="${d.caseId}".`,
                        canAutoFix: true
                    });
                }
            }
        });

        const verifiedDonations = donationsSnap.docs
            .map((doc: any) => ({ id: doc.id, ...doc.data() }))
            .filter((d: any) => d.status === 'Verified');

        // ============================================================
        // 2. CAMPAIGNS scan
        // ============================================================
        const campaignsSnap = await adminDb.collection('campaigns').get();
        scannedCounts['campaigns'] = campaignsSnap.size;

        for (const doc of campaignsSnap.docs) {
            const d = doc.data();

            // collectedAmount missing
            if (d.collectedAmount === undefined || d.collectedAmount === null) {
                issues.push({
                    id: `campaigns_${doc.id}_collectedAmount`,
                    collection: 'campaigns', docId: doc.id,
                    field: 'collectedAmount', module: 'Campaigns',
                    severity: 'critical',
                    issueType: 'missing_field',
                    currentValue: d.collectedAmount,
                    suggestedValue: 0,
                    description: `Campaign missing collectedAmount. Financial progress bars will show 0% incorrectly.`,
                    canAutoFix: true
                });
            } else {
                const benSnap = await adminDb.collection(`campaigns/${doc.id}/beneficiaries`).get();
                const zakatAllocatedSum = benSnap.docs.reduce((sum: number, bDoc: any) => {
                    const bData = bDoc.data();
                    return sum + (bData.isEligibleForZakat ? (Number(bData.zakatAllocation) || 0) : 0);
                }, 0);
                const breakdown = computeInitiativeCollectedBreakdown(
                    verifiedDonations,
                    { id: doc.id, caseId: d.caseId, allowedDonationTypes: d.allowedDonationTypes },
                    'campaign',
                    donationCategories,
                    zakatAllocatedSum
                );
                if (Math.abs((Number(d.collectedAmount) || 0) - breakdown.netGoalCollected) > 0.01) {
                    issues.push({
                        id: `campaigns_${doc.id}_collectedAmount_drift`,
                        collection: 'campaigns', docId: doc.id,
                        field: 'collectedAmount', module: 'Campaigns',
                        severity: 'warning',
                        issueType: 'calculation_drift',
                        currentValue: Number(d.collectedAmount) || 0,
                        suggestedValue: breakdown.netGoalCollected,
                        description: `Campaign "${d.name || doc.id}" stored collectedAmount (₹${(Number(d.collectedAmount) || 0).toLocaleString('en-IN')}) drifts from reconciled verified total (₹${breakdown.netGoalCollected.toLocaleString('en-IN')}).`,
                        canAutoFix: true
                    });
                }
            }

            // authenticityStatus missing
            if (!d.authenticityStatus) {
                issues.push({
                    id: `campaigns_${doc.id}_authenticityStatus`,
                    collection: 'campaigns', docId: doc.id,
                    field: 'authenticityStatus', module: 'Campaigns',
                    severity: 'warning',
                    issueType: 'missing_field',
                    currentValue: d.authenticityStatus,
                    suggestedValue: 'Pending Verification',
                    description: `Campaign missing authenticityStatus. Authenticity pipeline won't track this record.`,
                    canAutoFix: true
                });
            }

            // publicVisibility missing
            if (!d.publicVisibility) {
                issues.push({
                    id: `campaigns_${doc.id}_publicVisibility`,
                    collection: 'campaigns', docId: doc.id,
                    field: 'publicVisibility', module: 'Campaigns',
                    severity: 'warning',
                    issueType: 'missing_field',
                    currentValue: d.publicVisibility,
                    suggestedValue: 'Hold',
                    description: `Campaign missing publicVisibility field. Public display logic may break.`,
                    canAutoFix: true
                });
            }

            // status check — normalize legacy "Archived"/"Closed" to "Completed" and validate canonical values
            const campaignStatusIssue = buildInitiativeStatusIssue('campaigns', doc.id, d.status);
            if (campaignStatusIssue) {
                issues.push(campaignStatusIssue);
            }

            // itemCategories missing
            if (d.itemCategories === undefined) {
                issues.push({
                    id: `campaigns_${doc.id}_itemCategories`,
                    collection: 'campaigns', docId: doc.id,
                    field: 'itemCategories', module: 'Campaigns',
                    severity: 'warning',
                    issueType: 'missing_field',
                    currentValue: d.itemCategories,
                    suggestedValue: [],
                    description: `Campaign missing itemCategories array. Beneficiary linking will fail.`,
                    canAutoFix: true
                });
            }

            // imageUrl missing or legacy per-record Storage cover instead of shared backgrounds/{Purpose}/
            const campaignPurpose = d.category || 'General';
            if (!d.imageUrl) {
                issues.push({
                    id: `campaigns_${doc.id}_imageUrl`,
                    collection: 'campaigns', docId: doc.id,
                    field: 'imageUrl', module: 'Campaigns',
                    severity: 'warning',
                    issueType: 'missing_field',
                    currentValue: d.imageUrl,
                    suggestedValue: getDefaultImage(campaignPurpose, d.category, `${d.name || ''} ${d.description || ''}`),
                    description: `Campaign "${d.name || doc.id}" is missing a header background image. Auto-fix assigns a matching Purpose default.`,
                    canAutoFix: true
                });
            } else {
                const campaignImgPath = extractStorageObjectPathFromUrl(d.imageUrl);
                if (campaignImgPath && !isSharedPurposeBackgroundUrl(d.imageUrl)) {
                    issues.push({
                        id: `campaigns_${doc.id}_image_purpose_folder`,
                        collection: 'campaigns', docId: doc.id,
                        field: 'imageUrl', module: 'Campaigns',
                        severity: 'info',
                        issueType: 'wrong_value',
                        currentValue: campaignImgPath,
                        suggestedValue: '__MIGRATE_PURPOSE_BACKGROUND__',
                        description: `Campaign "${d.name || doc.id}" uses a legacy cover image (${campaignImgPath}) instead of shared backgrounds/${normalizePurposeFolderName(campaignPurpose)}/. Auto-fix moves & deduplicates it.`,
                        canAutoFix: true
                    });
                }
            }
        }

        // ============================================================
        // 3. LEADS scan
        // ============================================================
        const leadsSnap = await adminDb.collection('leads').get();
        scannedCounts['leads'] = leadsSnap.size;

        for (const doc of leadsSnap.docs) {
            const d = doc.data();

            // collectedAmount missing
            if (d.collectedAmount === undefined || d.collectedAmount === null) {
                issues.push({
                    id: `leads_${doc.id}_collectedAmount`,
                    collection: 'leads', docId: doc.id,
                    field: 'collectedAmount', module: 'Leads',
                    severity: 'critical',
                    issueType: 'missing_field',
                    currentValue: d.collectedAmount,
                    suggestedValue: 0,
                    description: `Lead missing collectedAmount. Financial progress bars will show 0% incorrectly.`,
                    canAutoFix: true
                });
            } else {
                const benSnap = await adminDb.collection(`leads/${doc.id}/beneficiaries`).get();
                const zakatAllocatedSum = benSnap.docs.reduce((sum: number, bDoc: any) => {
                    const bData = bDoc.data();
                    return sum + (bData.isEligibleForZakat ? (Number(bData.zakatAllocation) || 0) : 0);
                }, 0);
                const breakdown = computeInitiativeCollectedBreakdown(
                    verifiedDonations,
                    { id: doc.id, caseId: d.caseId, allowedDonationTypes: d.allowedDonationTypes },
                    'lead',
                    donationCategories,
                    zakatAllocatedSum
                );
                if (Math.abs((Number(d.collectedAmount) || 0) - breakdown.netGoalCollected) > 0.01) {
                    issues.push({
                        id: `leads_${doc.id}_collectedAmount_drift`,
                        collection: 'leads', docId: doc.id,
                        field: 'collectedAmount', module: 'Leads',
                        severity: 'warning',
                        issueType: 'calculation_drift',
                        currentValue: Number(d.collectedAmount) || 0,
                        suggestedValue: breakdown.netGoalCollected,
                        description: `Lead "${d.name || doc.id}" stored collectedAmount (₹${(Number(d.collectedAmount) || 0).toLocaleString('en-IN')}) drifts from reconciled verified total (₹${breakdown.netGoalCollected.toLocaleString('en-IN')}).`,
                        canAutoFix: true
                    });
                }
            }

            // status check — normalize legacy "Archived"/"Closed" to "Completed" and validate canonical values
            const leadStatusIssue = buildInitiativeStatusIssue('leads', doc.id, d.status);
            if (leadStatusIssue) {
                issues.push(leadStatusIssue);
            }

            // requiredAmount missing for "Completed" leads
            if (isCompletedInitiativeStatus(d.status) && (d.requiredAmount === undefined || d.requiredAmount === null)) {
                issues.push({
                    id: `leads_${doc.id}_requiredAmount`,
                    collection: 'leads', docId: doc.id,
                    field: 'requiredAmount', module: 'Leads',
                    severity: 'warning',
                    issueType: 'missing_field',
                    currentValue: d.requiredAmount,
                    suggestedValue: d.targetAmount || 0,
                    description: `Completed lead has no requiredAmount. Migrating from targetAmount.`,
                    canAutoFix: true
                });
            }

            // authenticityStatus missing
            if (!d.authenticityStatus) {
                issues.push({
                    id: `leads_${doc.id}_authenticityStatus`,
                    collection: 'leads', docId: doc.id,
                    field: 'authenticityStatus', module: 'Leads',
                    severity: 'warning',
                    issueType: 'missing_field',
                    currentValue: d.authenticityStatus,
                    suggestedValue: isCompletedInitiativeStatus(d.status) ? 'Verified' : 'Pending Verification',
                    description: `Lead missing authenticityStatus. Defaulting based on lead status.`,
                    canAutoFix: true
                });
            }

            // publicVisibility missing
            if (!d.publicVisibility) {
                issues.push({
                    id: `leads_${doc.id}_publicVisibility`,
                    collection: 'leads', docId: doc.id,
                    field: 'publicVisibility', module: 'Leads',
                    severity: 'warning',
                    issueType: 'missing_field',
                    currentValue: d.publicVisibility,
                    suggestedValue: 'Hold',
                    description: `Lead missing publicVisibility field. Public display logic may break.`,
                    canAutoFix: true
                });
            }

            // itemCategories missing
            if (d.itemCategories === undefined) {
                issues.push({
                    id: `leads_${doc.id}_itemCategories`,
                    collection: 'leads', docId: doc.id,
                    field: 'itemCategories', module: 'Leads',
                    severity: 'warning',
                    issueType: 'missing_field',
                    currentValue: d.itemCategories,
                    suggestedValue: [],
                    description: `Lead missing itemCategories array.`,
                    canAutoFix: true
                });
            }

            // imageUrl missing or legacy per-record Storage cover instead of shared backgrounds/{Purpose}/
            const leadPurpose = d.purpose || 'Relief';
            if (!d.imageUrl) {
                issues.push({
                    id: `leads_${doc.id}_imageUrl`,
                    collection: 'leads', docId: doc.id,
                    field: 'imageUrl', module: 'Leads',
                    severity: 'warning',
                    issueType: 'missing_field',
                    currentValue: d.imageUrl,
                    suggestedValue: getDefaultImage(leadPurpose, d.otherPurpose, `${d.disease || ''} ${d.otherDisease || ''} ${d.name || ''}`),
                    description: `Lead "${d.name || doc.id}" is missing a header background image. Auto-fix assigns a matching Purpose default.`,
                    canAutoFix: true
                });
            } else {
                const leadImgPath = extractStorageObjectPathFromUrl(d.imageUrl);
                if (leadImgPath && !isSharedPurposeBackgroundUrl(d.imageUrl)) {
                    issues.push({
                        id: `leads_${doc.id}_image_purpose_folder`,
                        collection: 'leads', docId: doc.id,
                        field: 'imageUrl', module: 'Leads',
                        severity: 'info',
                        issueType: 'wrong_value',
                        currentValue: leadImgPath,
                        suggestedValue: '__MIGRATE_PURPOSE_BACKGROUND__',
                        description: `Lead "${d.name || doc.id}" uses a legacy cover image (${leadImgPath}) instead of shared backgrounds/${normalizePurposeFolderName(leadPurpose)}/. Auto-fix moves & deduplicates it.`,
                        canAutoFix: true
                    });
                }
            }
        }

        // Cross-collection Case ID uniqueness & format validation
        const seenCaseIds: Record<string, { collection: 'campaigns' | 'leads'; docId: string; name: string }[]> = {};
        const registerCaseId = (coll: 'campaigns' | 'leads', docId: string, d: any) => {
            const rawCaseId = typeof d?.caseId === 'string' ? d.caseId.trim() : '';
            const modLabel = coll === 'campaigns' ? 'Campaigns' : 'Leads';
            if (!rawCaseId || !isValidUseCaseId(rawCaseId)) {
                issues.push({
                    id: `${coll}_${docId}_caseId_invalid`,
                    collection: coll,
                    docId,
                    field: 'caseId',
                    module: modLabel,
                    severity: 'warning',
                    issueType: rawCaseId ? 'wrong_value' : 'missing_field',
                    currentValue: rawCaseId || null,
                    suggestedValue: formatDateToDDMMYYYY(d.startDate || d.createdAt?.toDate?.()),
                    description: `${coll === 'campaigns' ? 'Campaign' : 'Lead'} "${d.name || docId}" has ${rawCaseId ? `invalid Case ID "${rawCaseId}"` : 'missing Case ID'}. Run Case ID Migration or assign a valid DDMMYYYYXX Case ID.`,
                    canAutoFix: false,
                });
                return;
            }
            if (!seenCaseIds[rawCaseId]) seenCaseIds[rawCaseId] = [];
            seenCaseIds[rawCaseId].push({ collection: coll, docId, name: d.name || docId });
        };

        campaignsSnap.docs.forEach((doc: any) => registerCaseId('campaigns', doc.id, doc.data()));
        leadsSnap.docs.forEach((doc: any) => registerCaseId('leads', doc.id, doc.data()));

        Object.entries(seenCaseIds).forEach(([caseIdVal, holders]) => {
            if (holders.length > 1) {
                holders.forEach((holder) => {
                    const others = holders
                        .filter((h) => !(h.collection === holder.collection && h.docId === holder.docId))
                        .map((h) => `${h.collection === 'campaigns' ? 'Campaign' : 'Lead'} "${h.name}"`)
                        .join(', ');
                    issues.push({
                        id: `${holder.collection}_${holder.docId}_caseId_duplicate`,
                        collection: holder.collection,
                        docId: holder.docId,
                        field: 'caseId',
                        module: holder.collection === 'campaigns' ? 'Campaigns' : 'Leads',
                        severity: 'critical',
                        issueType: 'wrong_value',
                        currentValue: caseIdVal,
                        suggestedValue: 'Run Case ID Migration or assign a unique Case ID',
                        description: `Duplicate Case ID "${caseIdVal}" is shared with ${others}. Donation links can go out of sync until resolved.`,
                        canAutoFix: false,
                    });
                });
            }
        });

        // ============================================================
        // 4. BENEFICIARIES (master collection) scan
        // ============================================================
        const beneficiariesSnap = await adminDb.collection('beneficiaries').get();
        scannedCounts['beneficiaries'] = beneficiariesSnap.size;

        beneficiariesSnap.docs.forEach((doc: any) => {
            const d = doc.data();

            // status missing — must have a default
            if (!d.status) {
                issues.push({
                    id: `beneficiaries_${doc.id}_status`,
                    collection: 'beneficiaries', docId: doc.id,
                    field: 'status', module: 'Beneficiaries',
                    severity: 'critical',
                    issueType: 'missing_field',
                    currentValue: d.status,
                    suggestedValue: 'Pending',
                    description: `Beneficiary has no status. Verification pipeline will skip this record.`,
                    canAutoFix: true
                });
            }

            // addedDate missing
            if (!d.addedDate) {
                const fallback = d.createdAt?.toDate?.()?.toISOString?.()?.split?.('T')?.[0] || new Date().toISOString().split('T')[0];
                issues.push({
                    id: `beneficiaries_${doc.id}_addedDate`,
                    collection: 'beneficiaries', docId: doc.id,
                    field: 'addedDate', module: 'Beneficiaries',
                    severity: 'warning',
                    issueType: 'missing_field',
                    currentValue: d.addedDate,
                    suggestedValue: fallback,
                    description: `Beneficiary missing addedDate. Will use createdAt timestamp as fallback.`,
                    canAutoFix: true
                });
            }

            // kitAmount missing/undefined (should default to 0)
            if (d.kitAmount === undefined) {
                issues.push({
                    id: `beneficiaries_${doc.id}_kitAmount`,
                    collection: 'beneficiaries', docId: doc.id,
                    field: 'kitAmount', module: 'Beneficiaries',
                    severity: 'info',
                    issueType: 'missing_field',
                    currentValue: undefined,
                    suggestedValue: 0,
                    description: `Beneficiary missing kitAmount. Goal calculations will exclude this record.`,
                    canAutoFix: true
                });
            }

            // members must be at least 1
            if (!d.members || d.members < 1) {
                issues.push({
                    id: `beneficiaries_${doc.id}_members`,
                    collection: 'beneficiaries', docId: doc.id,
                    field: 'members', module: 'Beneficiaries',
                    severity: 'warning',
                    issueType: 'wrong_value',
                    currentValue: d.members,
                    suggestedValue: 1,
                    description: `Beneficiary has invalid members count (${d.members}). Defaulting to 1.`,
                    canAutoFix: true
                });
            }
        });

        // ============================================================
        // 5. DONORS scan
        // ============================================================
        const donorsSnap = await adminDb.collection('donors').get();
        scannedCounts['donors'] = donorsSnap.size;

        donorsSnap.docs.forEach((doc: any) => {
            const d = doc.data();

            // status missing
            if (!d.status) {
                issues.push({
                    id: `donors_${doc.id}_status`,
                    collection: 'donors', docId: doc.id,
                    field: 'status', module: 'Donors',
                    severity: 'critical',
                    issueType: 'missing_field',
                    currentValue: d.status,
                    suggestedValue: 'Active',
                    description: `Donor profile has no status field. Profile may not appear in active registry.`,
                    canAutoFix: true
                });
            }

            // phones[] array missing (used for multi-identity queries)
            if (!d.phones || d.phones.length === 0) {
                issues.push({
                    id: `donors_${doc.id}_phones`,
                    collection: 'donors', docId: doc.id,
                    field: 'phones', module: 'Donors',
                    severity: 'info',
                    issueType: 'missing_field',
                    currentValue: d.phones,
                    suggestedValue: d.phone ? [d.phone] : [],
                    description: `Donor missing phones[] array. Multi-identity resolution queries will fail.`,
                    canAutoFix: !!d.phone
                });
            }

            // phone missing entirely
            if (!d.phone) {
                issues.push({
                    id: `donors_${doc.id}_phone`,
                    collection: 'donors', docId: doc.id,
                    field: 'phone', module: 'Donors',
                    severity: 'warning',
                    issueType: 'missing_field',
                    currentValue: d.phone,
                    suggestedValue: null,
                    description: `Donor has no primary phone. Cannot link to donations by phone.`,
                    canAutoFix: false
                });
            }
        });

        // ============================================================
        // 6. SETTINGS scan — check for legacy verificationMode migration
        // ============================================================
        const settingsCollections = [
            { doc: 'donation_config', module: 'Donation Settings' },
            { doc: 'campaign_config', module: 'Campaign Settings' },
            { doc: 'lead_config', module: 'Lead Settings' },
            { doc: 'beneficiary_config', module: 'Beneficiary Settings' },
            { doc: 'donor_config', module: 'Donor Settings' },
        ];

        scannedCounts['settings'] = settingsCollections.length;

        for (const cfg of settingsCollections) {
            const snap = await adminDb.collection('settings').doc(cfg.doc).get();
            if (snap.exists) {
                const d = snap.data()!;
                // Legacy: has isVerificationRequired but no verificationMode
                if (d.isVerificationRequired !== undefined && !d.verificationMode) {
                    issues.push({
                        id: `settings_${cfg.doc}_verificationMode`,
                        collection: 'settings', docId: cfg.doc,
                        field: 'verificationMode', module: cfg.module,
                        severity: 'warning',
                        issueType: 'missing_field',
                        currentValue: undefined,
                        suggestedValue: d.isVerificationRequired ? 'Mandatory' : 'Disabled',
                        description: `${cfg.module} uses legacy boolean verification. Needs migration to verificationMode.`,
                        canAutoFix: true
                    });
                }
            } else {
                // Config doc doesn't exist at all — needs to be seeded
                issues.push({
                    id: `settings_${cfg.doc}_missing`,
                    collection: 'settings', docId: cfg.doc,
                    field: '*', module: cfg.module,
                    severity: 'warning',
                    issueType: 'missing_field',
                    currentValue: null,
                    suggestedValue: { verificationMode: 'Disabled', isVerificationRequired: false, mandatoryFields: {} },
                    description: `${cfg.module} config document doesn't exist. Module defaults will apply.`,
                    canAutoFix: true
                });
            }
        }

        // ============================================================
        // Summary
        // ============================================================
        const criticalCount = issues.filter(i => i.severity === 'critical').length;
        const warningCount = issues.filter(i => i.severity === 'warning').length;

        return {
            success: true,
            message: `Scan complete. Found ${issues.length} issues (${criticalCount} critical, ${warningCount} warnings) across ${Object.values(scannedCounts).reduce((a, b) => a + b, 0)} records.`,
            issues,
            scannedCounts
        };
    } catch (error: any) {
        console.error('Data Health Scan Error:', error);
        return { success: false, message: `Scan Failed: ${error.message}`, issues: [], scannedCounts };
    }
}

/**
 * Auto-fix a batch of issues. Applies the suggestedValue to the target document.
 */
/**
 * Moves and deduplicates a single Campaign or Lead custom background image from legacy
 * per-record storage (`campaigns/{id}/...` or `leads/{id}/...`) into the shared
 * Purpose folder (`backgrounds/{Purpose}/...`) and registers it in `purpose_backgrounds`.
 */
async function migrateInitiativeBackgroundToPurposeFolder(
    adminDb: any,
    bucket: any,
    collectionName: 'campaigns' | 'leads',
    docId: string
): Promise<{ migrated: boolean; newUrl?: string; newFilename?: string; reason?: string }> {
    const docRef = adminDb.collection(collectionName).doc(docId);
    const docSnap = await docRef.get();
    if (!docSnap.exists) return { migrated: false, reason: 'not_found' };

    const data = docSnap.data() || {};
    const {
        extractStorageObjectPathFromUrl,
        isSharedPurposeBackgroundUrl,
        buildPurposeBackgroundUploadNames,
        normalizePurposeFolderName,
    } = await import('@/lib/storage-path');
    const { getDefaultImage } = await import('@/lib/default-images');

    const rawPurpose = collectionName === 'campaigns'
        ? (data.category || 'General')
        : (data.purpose || 'Relief');
    const label = collectionName === 'campaigns'
        ? (data.name || 'Campaign')
        : (data.name || 'Appeal');
    const keywordHint = collectionName === 'campaigns'
        ? `${data.name || ''} ${data.description || ''}`
        : `${data.disease || ''} ${data.otherDisease || ''} ${data.name || ''}`;

    if (!data.imageUrl) {
        const fallbackUrl = getDefaultImage(rawPurpose, collectionName === 'campaigns' ? data.category : data.otherPurpose, keywordHint);
        await docRef.update({
            imageUrl: fallbackUrl,
            imageUrlFilename: 'registry_default.png',
            updatedAt: FieldValue.serverTimestamp(),
        });
        return { migrated: true, newUrl: fallbackUrl, newFilename: 'registry_default.png' };
    }

    if (isSharedPurposeBackgroundUrl(data.imageUrl)) {
        return { migrated: false, reason: 'already_shared_or_default' };
    }

    const oldStoragePath = extractStorageObjectPathFromUrl(data.imageUrl);
    if (!oldStoragePath) {
        return { migrated: false, reason: 'external_url' };
    }

    const purposeFolder = normalizePurposeFolderName(rawPurpose);

    // Check if an earlier migrated record already relocated this exact source Storage object
    const alreadyMigratedSnap = await adminDb
        .collection('purpose_backgrounds')
        .where('migratedFromPaths', 'array-contains', oldStoragePath)
        .limit(1)
        .get();

    if (!alreadyMigratedSnap.empty) {
        const existing = alreadyMigratedSnap.docs[0];
        const existingData = existing.data() || {};
        const existingUrl = existingData.url || existingData.imageUrl;
        if (existingUrl) {
            await docRef.update({
                imageUrl: existingUrl,
                imageUrlFilename: existingData.filename || 'purpose_background.png',
                updatedAt: FieldValue.serverTimestamp(),
            });
            await existing.ref.update({
                usageCount: FieldValue.increment(1),
                updatedAt: FieldValue.serverTimestamp(),
            }).catch(() => {});
            return {
                migrated: true,
                newUrl: existingUrl,
                newFilename: existingData.filename || 'purpose_background.png',
            };
        }
    }

    const srcFile = bucket.file(oldStoragePath);
    const [exists] = await srcFile.exists();
    if (!exists) {
        return { migrated: false, reason: 'storage_object_missing' };
    }

    const [fileBuffer] = await srcFile.download();
    const { createHash } = await import('crypto');
    const fileHash = createHash('sha256').update(fileBuffer).digest('hex');

    // Deduplicate by SHA-256 within the same normalized Purpose folder (single-field query to avoid custom composite index dependency)
    const hashMatchesSnap = await adminDb
        .collection('purpose_backgrounds')
        .where('fileHash', '==', fileHash)
        .get();
    const matchingPurposeDoc = hashMatchesSnap.docs.find((d: any) => d.data()?.purpose === purposeFolder);

    let targetUrl: string;
    let targetFilename: string;

    if (matchingPurposeDoc) {
        const matchedData = matchingPurposeDoc.data() || {};
        targetUrl = matchedData.url || matchedData.imageUrl;
        targetFilename = matchedData.filename || 'purpose_background.png';
        await matchingPurposeDoc.ref.update({
            usageCount: FieldValue.increment(1),
            migratedFromPaths: FieldValue.arrayUnion(oldStoragePath),
            updatedAt: FieldValue.serverTimestamp(),
        }).catch(() => {});

        if (oldStoragePath.startsWith(`${collectionName}/`)) {
            await srcFile.delete().catch(() => {});
        }
    } else {
        const names = buildPurposeBackgroundUploadNames(rawPurpose, label);
        targetUrl = await moveAndRenameStorageObject(bucket, oldStoragePath, names.storagePath);
        targetFilename = names.dbFilename;

        const newBgRef = adminDb.collection('purpose_backgrounds').doc();
        await newBgRef.set({
            id: newBgRef.id,
            purpose: names.purposeFolder,
            category: collectionName === 'campaigns' ? rawPurpose : '',
            label: `${names.purposeFolder} - ${label}`.slice(0, 100),
            filename: targetFilename,
            storagePath: names.storagePath,
            url: targetUrl,
            imageUrl: targetUrl,
            fileHash,
            sourceType: 'migration',
            uploadedByName: 'System Migration',
            migratedFromPaths: [oldStoragePath],
            usageCount: 1,
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
        });
    }

    await docRef.update({
        imageUrl: targetUrl,
        imageUrlFilename: targetFilename,
        updatedAt: FieldValue.serverTimestamp(),
    });

    return { migrated: true, newUrl: targetUrl, newFilename: targetFilename };
}

export async function fixDataIssuesAction(
    issueIds: string[],
    allIssues: DataIssue[]
): Promise<{ success: boolean; message: string; fixedCount: number }> {
    const { adminDb, adminStorage } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE, fixedCount: 0 };

    const toFix = allIssues.filter(i => issueIds.includes(i.id) && i.canAutoFix);
    if (toFix.length === 0) return { success: true, message: 'No auto-fixable issues selected.', fixedCount: 0 };

    try {
        const purposeBgIssues = toFix.filter(
            i => i.field === 'imageUrl' && i.suggestedValue === '__MIGRATE_PURPOSE_BACKGROUND__'
        );
        const standardIssues = toFix.filter(
            i => !(i.field === 'imageUrl' && i.suggestedValue === '__MIGRATE_PURPOSE_BACKGROUND__')
        );

        let fixedCount = 0;

        if (purposeBgIssues.length > 0 && adminStorage) {
            const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'docuextract-q8vaa.firebasestorage.app';
            const bucket = adminStorage.bucket(bucketName);
            for (const issue of purposeBgIssues) {
                if (issue.collection === 'campaigns' || issue.collection === 'leads') {
                    const res = await migrateInitiativeBackgroundToPurposeFolder(adminDb, bucket, issue.collection, issue.docId);
                    if (res.migrated) fixedCount++;
                }
            }
        }

        // Group standard field updates by collection + docId for batch efficiency
        const groupedUpdates: Record<string, { collection: string; docId: string; updates: Record<string, any> }> = {};

        for (const issue of standardIssues) {
            const key = `${issue.collection}/${issue.docId}`;
            if (!groupedUpdates[key]) {
                groupedUpdates[key] = { collection: issue.collection, docId: issue.docId, updates: {} };
            }
            if (issue.field === '*') {
                // Whole document — use set with suggested object
                Object.assign(groupedUpdates[key].updates, issue.suggestedValue);
            } else {
                groupedUpdates[key].updates[issue.field] = issue.suggestedValue === '__DELETE__'
                    ? FieldValue.delete()
                    : issue.suggestedValue;
                if (issue.field === 'imageUrl' && typeof issue.suggestedValue === 'string' && issue.suggestedValue.startsWith('/defaults/images/')) {
                    groupedUpdates[key].updates.imageUrlFilename = 'registry_default.png';
                }
            }
        }

        const CHUNK_SIZE = 450;
        const entries = Object.values(groupedUpdates);

        for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
            const batch = adminDb.batch();
            const chunk = entries.slice(i, i + CHUNK_SIZE);
            for (const entry of chunk) {
                const ref = adminDb.collection(entry.collection).doc(entry.docId);
                // Check if it's a "missing doc" fix (entire doc doesn't exist)
                const isNewDoc = standardIssues.find(t => t.collection === entry.collection && t.docId === entry.docId && t.field === '*');
                if (isNewDoc) {
                    batch.set(ref, { ...entry.updates, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                } else {
                    batch.update(ref, { ...entry.updates, updatedAt: FieldValue.serverTimestamp() });
                }
                fixedCount++;
            }
            await batch.commit();
        }

        // Revalidate all affected paths
        revalidatePath('/donations');
        revalidatePath('/donations/summary');
        revalidatePath('/campaign-members');
        revalidatePath('/leads-members');
        revalidatePath('/campaign-public');
        revalidatePath('/leads-public');
        revalidatePath('/beneficiaries');
        revalidatePath('/donors');
        revalidatePath('/dashboard');
        revalidatePath('/analytics');
        revalidatePath('/settings', 'layout');

        return { success: true, message: `Successfully fixed ${fixedCount} records.`, fixedCount };
    } catch (error: any) {
        console.error('Data Fix Error:', error);
        return { success: false, message: `Fix Failed: ${error.message}`, fixedCount: 0 };
    }
}


/**
 * Recalculate all initiative collected amounts from scratch (verified donations only).
 * Now leverages the robust Zakat surplus reconciliation logic.
 */
export async function recalculateAllCollectedAmountsAction(): Promise<{ success: boolean; message: string }> {
    return await bulkRecalculateInitiativeTotalsAction();
}

export async function initializePortalCredentialsAction(): Promise<{ success: boolean; message: string; updatedDonors: number; updatedBeneficiaries: number }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE, updatedDonors: 0, updatedBeneficiaries: 0 };

    try {
        let updatedDonors = 0;
        let updatedBeneficiaries = 0;

        const donorsSnap = await adminDb.collection('donors').get();
        const benSnap = await adminDb.collection('beneficiaries').get();

        const batch = adminDb.batch();
        let batchCount = 0;

        for (const doc of donorsSnap.docs) {
            const data = doc.data();
            if (!data.password) {
                batch.set(doc.ref, { password: 'password', updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                updatedDonors++;
                batchCount++;
                if (batchCount >= 450) {
                    await batch.commit();
                    batchCount = 0;
                }
            }
        }

        for (const doc of benSnap.docs) {
            const data = doc.data();
            if (!data.password) {
                batch.set(doc.ref, { password: 'password', updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                updatedBeneficiaries++;
                batchCount++;
                if (batchCount >= 450) {
                    await batch.commit();
                    batchCount = 0;
                }
            }
        }

        if (batchCount > 0) {
            await batch.commit();
        }

        return { 
            success: true, 
            message: `Successfully initialized passwords for ${updatedDonors} Donors and ${updatedBeneficiaries} Beneficiaries.`, 
            updatedDonors, 
            updatedBeneficiaries 
        };
    } catch (e: any) {
        console.error('Portal Credentials Initialization Error:', e);
        return { success: false, message: `Initialization Failed: ${e.message}`, updatedDonors: 0, updatedBeneficiaries: 0 };
    }
}

/**
 * Migration action to backfill / re-format all existing Campaigns and Leads to standard DDMMYYYYXX Case IDs
 * and cascade link updates to linked donations and system logs.
 */
export async function migrateUseCaseIdsAction(): Promise<{
    success: boolean;
    message: string;
    migratedCampaigns: number;
    migratedLeads: number;
    updatedDonations: number;
}> {
    const { adminDb } = getAdminServices();
    if (!adminDb) {
        return { success: false, message: ADMIN_SDK_ERROR_MESSAGE, migratedCampaigns: 0, migratedLeads: 0, updatedDonations: 0 };
    }

    try {
        let migratedCampaigns = 0;
        let migratedLeads = 0;
        let updatedDonations = 0;

        const [campSnap, leadSnap, donSnap] = await Promise.all([
            adminDb.collection('campaigns').get(),
            adminDb.collection('leads').get(),
            adminDb.collection('donations').get(),
        ]);

        type InitiativeEntry = {
            collName: 'campaigns' | 'leads';
            type: 'campaign' | 'lead';
            id: string;
            ref: any;
            name: string;
            oldCaseId: string;
            targetCaseId: string;
            dateKey: string;
            sortTime: number;
        };

        const allEntries: InitiativeEntry[] = [];
        const addEntries = (snap: any, collName: 'campaigns' | 'leads') => {
            snap.forEach((doc: any) => {
                const data = doc.data() || {};
                const rawDate = data.createdAt?.toDate?.() || (data.startDate ? new Date(data.startDate) : new Date());
                const dateKey = formatDateToDDMMYYYY(data.startDate || rawDate);
                const sortTime = data.createdAt?.toDate?.()?.getTime?.() || new Date(data.startDate || 0).getTime() || 0;
                allEntries.push({
                    collName,
                    type: collName === 'campaigns' ? 'campaign' : 'lead',
                    id: doc.id,
                    ref: doc.ref,
                    name: typeof data.name === 'string' ? data.name : '',
                    oldCaseId: typeof data.caseId === 'string' ? data.caseId.trim() : '',
                    targetCaseId: '',
                    dateKey,
                    sortTime,
                });
            });
        };

        addEntries(campSnap, 'campaigns');
        addEntries(leadSnap, 'leads');
        allEntries.sort((a, b) => a.sortTime - b.sortTime);

        const usedCaseIds = new Set<string>();
        const dateMaxSeq: Record<string, number> = {};

        const recordSeqUsage = (dateKey: string, caseId: string) => {
            if (caseId.startsWith(dateKey)) {
                const suffix = caseId.slice(dateKey.length);
                if (/^\d+$/.test(suffix)) {
                    const num = parseInt(suffix, 10);
                    if (!isNaN(num) && num > (dateMaxSeq[dateKey] || 0)) {
                        dateMaxSeq[dateKey] = num;
                    }
                }
            }
        };

        // Pass 1: preserve already valid & globally unique Case IDs
        for (const entry of allEntries) {
            if (isValidUseCaseId(entry.oldCaseId) && !usedCaseIds.has(entry.oldCaseId)) {
                entry.targetCaseId = entry.oldCaseId;
                usedCaseIds.add(entry.oldCaseId);
                recordSeqUsage(entry.dateKey, entry.oldCaseId);
            }
        }

        // Pass 2: assign sequential globally unique DDMMYYYYXX for missing, invalid, or colliding Case IDs
        const initWrites: { ref: any; data: Record<string, any> }[] = [];
        for (const entry of allEntries) {
            if (!entry.targetCaseId) {
                let seq = (dateMaxSeq[entry.dateKey] || 0) + 1;
                let candidate = `${entry.dateKey}${String(seq).padStart(2, '0')}`;
                while (usedCaseIds.has(candidate)) {
                    seq += 1;
                    candidate = `${entry.dateKey}${String(seq).padStart(2, '0')}`;
                }
                dateMaxSeq[entry.dateKey] = seq;
                usedCaseIds.add(candidate);
                entry.targetCaseId = candidate;
            }

            if (entry.oldCaseId !== entry.targetCaseId) {
                initWrites.push({
                    ref: entry.ref,
                    data: {
                        caseId: entry.targetCaseId,
                        updatedAt: FieldValue.serverTimestamp(),
                    },
                });
                if (entry.collName === 'campaigns') migratedCampaigns++;
                else migratedLeads++;
            }
        }

        const CHUNK_SIZE = 400;
        for (let i = 0; i < initWrites.length; i += CHUNK_SIZE) {
            const batch = adminDb.batch();
            initWrites.slice(i, i + CHUNK_SIZE).forEach((w) => batch.update(w.ref, w.data));
            await batch.commit();
        }

        // Lookup maps scoped by (type, docId) so colliding oldCaseIds never cross-contaminate
        const byTypedDocId = new Map<string, InitiativeEntry>();
        const uniqueByOldCaseId = new Map<string, InitiativeEntry>();
        const duplicateOldCaseIds = new Set<string>();
        allEntries.forEach((e) => {
            byTypedDocId.set(`${e.type}:${e.id}`, e);
            if (e.oldCaseId) {
                if (uniqueByOldCaseId.has(e.oldCaseId)) {
                    duplicateOldCaseIds.add(e.oldCaseId);
                } else {
                    uniqueByOldCaseId.set(e.oldCaseId, e);
                }
            }
        });
        duplicateOldCaseIds.forEach((dup) => uniqueByOldCaseId.delete(dup));

        // Sync donation links against canonical Case IDs and docIds
        const donationWrites: { ref: any; data: Record<string, any> }[] = [];
        donSnap.forEach((dDoc: any) => {
            const dData = dDoc.data();
            let isAffected = false;
            let resolvedTopCaseId = dData.caseId;
            let updatedDirectCampaignId = dData.campaignId;
            let updatedDirectLeadId = dData.leadId;

            if (dData.campaignId) {
                const raw = String(dData.campaignId).trim();
                const matched = byTypedDocId.get(`campaign:${raw}`) ||
                    allEntries.find((e) => e.type === 'campaign' && e.oldCaseId === raw);
                if (matched) {
                    if (updatedDirectCampaignId !== matched.id) {
                        updatedDirectCampaignId = matched.id;
                        isAffected = true;
                    }
                    if (resolvedTopCaseId !== matched.targetCaseId) {
                        resolvedTopCaseId = matched.targetCaseId;
                        isAffected = true;
                    }
                }
            }
            if (dData.leadId) {
                const raw = String(dData.leadId).trim();
                const matched = byTypedDocId.get(`lead:${raw}`) ||
                    allEntries.find((e) => e.type === 'lead' && e.oldCaseId === raw);
                if (matched) {
                    if (updatedDirectLeadId !== matched.id) {
                        updatedDirectLeadId = matched.id;
                        isAffected = true;
                    }
                    if (resolvedTopCaseId !== matched.targetCaseId) {
                        resolvedTopCaseId = matched.targetCaseId;
                        isAffected = true;
                    }
                }
            }

            let updatedLinkSplit = dData.linkSplit;
            if (Array.isArray(dData.linkSplit)) {
                updatedLinkSplit = dData.linkSplit.map((l: any) => {
                    if (!l || l.linkType === 'general' || l.linkId === 'unallocated' || l.linkId === 'general') {
                        return l;
                    }
                    const rawId = String(l.linkId || '').trim();
                    const strippedId = rawId.replace(/^(campaign|lead)_/, '');
                    const rawCase = String(l.caseId || '').trim();
                    const lType = l.linkType;

                    let matched: InitiativeEntry | undefined;
                    if (lType === 'campaign' || lType === 'lead') {
                        matched = byTypedDocId.get(`${lType}:${strippedId}`) ||
                            allEntries.find((e) => e.type === lType && (e.oldCaseId === strippedId || (rawCase && !strippedId && e.oldCaseId === rawCase)));
                    } else {
                        matched = byTypedDocId.get(`campaign:${strippedId}`) ||
                            byTypedDocId.get(`lead:${strippedId}`) ||
                            (strippedId ? uniqueByOldCaseId.get(strippedId) : undefined) ||
                            (rawCase ? uniqueByOldCaseId.get(rawCase) : undefined);
                    }

                    if (!matched) return l;

                    const needsUpdate =
                        l.linkId !== matched.id ||
                        l.caseId !== matched.targetCaseId ||
                        (matched.name && l.linkName !== matched.name) ||
                        !l.linkType;

                    if (needsUpdate) {
                        isAffected = true;
                        return {
                            ...l,
                            linkType: l.linkType || matched.type,
                            linkId: matched.id,
                            caseId: matched.targetCaseId,
                            ...(matched.name ? { linkName: matched.name } : {}),
                        };
                    }
                    return l;
                });

                const firstLinked = updatedLinkSplit.find((l: any) => l && l.linkType !== 'general' && l.linkId !== 'unallocated' && l.caseId);
                if (firstLinked && resolvedTopCaseId !== firstLinked.caseId) {
                    resolvedTopCaseId = firstLinked.caseId;
                    isAffected = true;
                }
            }

            if (isAffected) {
                const donUpdates: Record<string, any> = {
                    updatedAt: FieldValue.serverTimestamp(),
                };
                if (updatedLinkSplit !== undefined) donUpdates.linkSplit = updatedLinkSplit;
                if (updatedDirectCampaignId !== undefined) donUpdates.campaignId = updatedDirectCampaignId;
                if (updatedDirectLeadId !== undefined) donUpdates.leadId = updatedDirectLeadId;
                if (resolvedTopCaseId !== undefined) donUpdates.caseId = resolvedTopCaseId;
                donationWrites.push({ ref: dDoc.ref, data: donUpdates });
                updatedDonations++;
            }
        });

        for (let i = 0; i < donationWrites.length; i += CHUNK_SIZE) {
            const batch = adminDb.batch();
            donationWrites.slice(i, i + CHUNK_SIZE).forEach((w) => batch.update(w.ref, w.data));
            await batch.commit();
        }

        await bulkRecalculateInitiativeTotalsAction();

        try {
            revalidatePath('/campaign-members');
            revalidatePath('/leads-members');
            revalidatePath('/campaign-public');
            revalidatePath('/leads-public');
            revalidatePath('/donations');
            revalidatePath('/donations/summary');
            revalidatePath('/donors');
            revalidatePath('/beneficiaries');
            revalidatePath('/donor-portal');
            revalidatePath('/donor-portal/donations');
            revalidatePath('/beneficiary-portal');
            revalidatePath('/dashboard');
            revalidatePath('/analytics');
            revalidatePath('/public-summary');
            revalidatePath('/');
            revalidatePath('/settings/data-health');
        } catch (e) {}

        return {
            success: true,
            message: `Migration & Sync completed successfully! Standardized ${migratedCampaigns} Campaigns and ${migratedLeads} Leads with ${updatedDonations} donation Case ID cross-references updated.`,
            migratedCampaigns,
            migratedLeads,
            updatedDonations,
        };
    } catch (error: any) {
        console.error('Case ID Migration Error:', error);
        return {
            success: false,
            message: `Migration Failed: ${error.message}`,
            migratedCampaigns: 0,
            migratedLeads: 0,
            updatedDonations: 0,
        };
    }
}

/**
 * Server Action for editing a Case ID and performing a cascading update.
 */
export async function updateSingleUseCaseIdAction(
    collectionName: 'campaigns' | 'leads',
    docId: string,
    oldCaseId: string | undefined,
    newCaseId: string,
    updatedBy: { id: string; name: string }
): Promise<{ success: boolean; message: string }> {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };

    const { cascadeUpdateUseCaseIdAdmin } = await import('@/lib/use-case-id');
    const result = await cascadeUpdateUseCaseIdAdmin(
        adminDb,
        collectionName,
        docId,
        oldCaseId,
        newCaseId,
        updatedBy
    );

    if (result.success) {
        // Also rename Storage folder to match new Case ID
        await renameStorageFolderAction(collectionName, docId, oldCaseId, newCaseId);

        // Reconcile initiative collected totals & timestamps
        await syncInitiativeCollectedTotals(adminDb, [
            {
                linkId: docId,
                linkName: '',
                linkType: collectionName === 'campaigns' ? 'campaign' : 'lead',
                amount: 0,
                caseId: newCaseId.trim(),
            },
        ]);

        revalidatePath('/campaign-members');
        revalidatePath('/leads-members');
        revalidatePath('/campaign-public');
        revalidatePath('/leads-public');
        revalidatePath(`/campaign-members/${docId}/summary`);
        revalidatePath(`/campaign-members/${docId}/donations`);
        revalidatePath(`/campaign-members/${docId}/donations/summary`);
        revalidatePath(`/campaign-public/${docId}/summary`);
        revalidatePath(`/leads-members/${docId}/summary`);
        revalidatePath(`/leads-members/${docId}/donations`);
        revalidatePath(`/leads-members/${docId}/donations/summary`);
        revalidatePath(`/leads-public/${docId}/summary`);
        revalidatePath('/donations');
        revalidatePath('/donations/summary');
        revalidatePath('/donors');
        revalidatePath('/donor-portal');
        revalidatePath('/dashboard');
        revalidatePath('/analytics');
        revalidatePath('/public-summary');
        revalidatePath('/');
    }

    return { success: result.success, message: result.message };
}

/**
 * Copies a GCS object to `destinationPath` with a Firebase download token, deletes the source if moved,
 * and returns a valid `firebasestorage.googleapis.com` download URL.
 */
async function moveAndRenameStorageObject(
    bucket: any,
    sourcePath: string,
    destinationPath: string
): Promise<string> {
    const srcFile = bucket.file(sourcePath);
    const destFile = bucket.file(destinationPath);

    let token: string | undefined;
    if (sourcePath !== destinationPath) {
        await srcFile.copy(destFile);
    }

    try {
        const [meta] = await destFile.getMetadata();
        const existingTokens = meta?.metadata?.firebaseStorageDownloadTokens;
        if (typeof existingTokens === 'string' && existingTokens.trim()) {
            token = existingTokens.split(',')[0].trim();
        }
    } catch {}

    if (!token) {
        const { randomUUID } = await import('crypto');
        token = randomUUID();
        await destFile.setMetadata({
            metadata: { firebaseStorageDownloadTokens: token },
        }).catch(() => {});
    }

    await destFile.makePublic().catch(() => {});

    if (sourcePath !== destinationPath) {
        await srcFile.delete().catch(() => {});
    }

    return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(destinationPath)}?alt=media&token=${token}`;
}

/**
 * Renames Cloud Storage folders & filenames for a Campaign or Lead so both the folder
 * (`module/{caseId}_{docId}/`) and files (`{caseId}_{docId}_...`) include Case ID + Doc ID.
 * Updates imageUrl, imageUrlFilename, and documents[].url / documents[].name in Firestore.
 */
export async function renameStorageFolderAction(
    collectionName: 'campaigns' | 'leads',
    docId: string,
    oldCaseId: string | undefined,
    newCaseId: string
): Promise<{ success: boolean; message: string; movedFilesCount?: number }> {
    const { adminDb, adminStorage } = getAdminServices();
    if (!adminDb || !adminStorage) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };

    try {
        const {
            getStorageFolderName,
            extractStorageObjectPathFromUrl,
            stripKnownStoragePrefixes,
            buildInitiativeBackgroundNames,
            isSharedPurposeBackgroundUrl,
        } = await import('@/lib/storage-path');

        const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'docuextract-q8vaa.firebasestorage.app';
        const bucket = adminStorage.bucket(bucketName);

        const docRef = adminDb.collection(collectionName).doc(docId);
        const docSnap = await docRef.get();
        const data = (docSnap.exists ? docSnap.data() : {}) as any;

        const canonicalCaseId = (newCaseId || data?.caseId || '').trim();
        const modulePrefix: 'campaign' | 'lead' = collectionName === 'campaigns' ? 'campaign' : 'lead';
        const canonicalName = typeof data?.name === 'string' ? data.name : '';
        const newPrefixToken = getStorageFolderName(canonicalCaseId, docId);
        const newPrefix = `${collectionName}/${newPrefixToken}/`;

        // Collect all files belonging to this doc from legacy folders, old Case ID folders, and current URLs
        const discoveredPaths = new Set<string>();
        const candidatePrefixes = new Set<string>([`${collectionName}/${docId}/`]);
        if (oldCaseId && oldCaseId.trim()) {
            candidatePrefixes.add(`${collectionName}/${getStorageFolderName(oldCaseId.trim(), docId)}/`);
            candidatePrefixes.add(`${collectionName}/${oldCaseId.trim()}/`);
        }
        // Also scan existing folder under current newPrefix so files missing the CaseID_docID_ filename prefix get renamed
        candidatePrefixes.add(newPrefix);

        for (const pref of Array.from(candidatePrefixes)) {
            const [files] = await bucket.getFiles({ prefix: pref }).catch(() => [[]]);
            files.forEach((f: any) => {
                if (f?.name && !f.name.endsWith('/')) {
                    discoveredPaths.add(f.name);
                }
            });
        }

        const hasSharedPurposeBackground = isSharedPurposeBackgroundUrl(data?.imageUrl);
        const imageStoragePath = hasSharedPurposeBackground ? null : extractStorageObjectPathFromUrl(data?.imageUrl);
        if (imageStoragePath && !imageStoragePath.startsWith('backgrounds/')) discoveredPaths.add(imageStoragePath);

        if (Array.isArray(data?.documents)) {
            data.documents.forEach((docItem: any) => {
                const p = extractStorageObjectPathFromUrl(docItem?.url);
                if (p) discoveredPaths.add(p);
            });
        }

        const movedPathMap = new Map<string, string>();
        let movedCount = 0;

        for (const oldObjectPath of Array.from(discoveredPaths)) {
            if (oldObjectPath.startsWith('backgrounds/')) continue;
            const fileNameOnly = oldObjectPath.split('/').pop() || 'file';
            const isDocument = oldObjectPath.includes('/documents/') || (Array.isArray(data?.documents) && data.documents.some((d: any) => extractStorageObjectPathFromUrl(d?.url) === oldObjectPath));

            let destObjectPath = oldObjectPath;
            if (isDocument) {
                const cleanBase = stripKnownStoragePrefixes(fileNameOnly, docId).replace(/[^a-zA-Z0-9._-]/g, '_');
                const alreadyNormalized =
                    oldObjectPath.startsWith(`${newPrefix}documents/`) &&
                    fileNameOnly.startsWith(`${newPrefixToken}_`);
                if (!alreadyNormalized) {
                    const tsMatch = fileNameOnly.match(/(\d{10,15})_/);
                    const ts = tsMatch ? tsMatch[1] : String(Date.now());
                    destObjectPath = `${newPrefix}documents/${newPrefixToken}_${ts}_${cleanBase}`;
                }
            } else if (imageStoragePath === oldObjectPath || fileNameOnly === 'background.png' || fileNameOnly.endsWith('_background.png')) {
                const targetBgName = buildInitiativeBackgroundNames(modulePrefix, canonicalCaseId, docId, canonicalName).storageFileName;
                destObjectPath = `${newPrefix}${targetBgName}`;
            } else {
                const cleanBase = stripKnownStoragePrefixes(fileNameOnly, docId).replace(/[^a-zA-Z0-9._-]/g, '_');
                const alreadyNormalized = oldObjectPath.startsWith(newPrefix) && fileNameOnly.startsWith(`${newPrefixToken}_`);
                destObjectPath = alreadyNormalized ? oldObjectPath : `${newPrefix}${newPrefixToken}_${cleanBase}`;
            }

            if (destObjectPath !== oldObjectPath) {
                try {
                    const [exists] = await bucket.file(oldObjectPath).exists();
                    if (exists) {
                        const newUrl = await moveAndRenameStorageObject(bucket, oldObjectPath, destObjectPath);
                        movedPathMap.set(oldObjectPath, newUrl);
                        movedCount++;
                    }
                } catch (moveErr) {
                    console.error(`Failed moving ${oldObjectPath} -> ${destObjectPath}:`, moveErr);
                }
            }
        }

        if (docSnap.exists) {
            const updatePayload: Record<string, any> = {};
            let isUpdated = false;

            if (data.imageUrl) {
                const oldImgPath = extractStorageObjectPathFromUrl(data.imageUrl);
                if (oldImgPath && movedPathMap.has(oldImgPath)) {
                    updatePayload.imageUrl = movedPathMap.get(oldImgPath);
                    isUpdated = true;
                }
                if (data.imageUrlFilename !== 'registry_default.png' && !hasSharedPurposeBackground) {
                    const expectedBgDbName = buildInitiativeBackgroundNames(modulePrefix, canonicalCaseId, docId, canonicalName).dbFilename;
                    if (!data.imageUrlFilename || !data.imageUrlFilename.includes(newPrefixToken)) {
                        updatePayload.imageUrlFilename = expectedBgDbName;
                        isUpdated = true;
                    }
                }
            }

            if (Array.isArray(data.documents) && data.documents.length > 0) {
                const updatedDocs = data.documents.map((docItem: any) => {
                    const oldDocPath = extractStorageObjectPathFromUrl(docItem?.url);
                    const nextUrl = (oldDocPath && movedPathMap.get(oldDocPath)) || docItem?.url;
                    const cleanDocTitle = stripKnownStoragePrefixes(docItem?.name || 'document', docId);
                    const nextDocName = `${newPrefixToken}_${cleanDocTitle}`;

                    if (nextUrl !== docItem?.url || nextDocName !== docItem?.name) {
                        isUpdated = true;
                        return { ...docItem, name: nextDocName, url: nextUrl };
                    }
                    return docItem;
                });
                if (isUpdated) {
                    updatePayload.documents = updatedDocs;
                }
            }

            if (isUpdated) {
                await docRef.update(updatePayload);
            }
        }

        return { success: true, message: `Moved/renamed ${movedCount} files to storage path ${newPrefix}`, movedFilesCount: movedCount };
    } catch (e: any) {
        console.error('Storage Folder Rename Error:', e);
        return { success: false, message: `Storage rename error: ${e.message}` };
    }
}

/**
 * Server Action to rename Cloud Storage folders & files for a Donation when its linked Case IDs change.
 * Embeds concatenated Case IDs + Donation ID into both folder (`donations/{caseIds}_{donationId}/`)
 * and file names (`{caseIds}_{donationId}_...`).
 */
export async function renameDonationStorageFolderAction(
    donationId: string,
    oldCaseIds?: string[],
    newCaseIds?: string[]
): Promise<{ success: boolean; message: string; movedFilesCount?: number }> {
    const { adminDb, adminStorage } = getAdminServices();
    if (!adminDb || !adminStorage) return { success: false, message: ADMIN_SDK_ERROR_MESSAGE };

    try {
        const {
            getDonationStorageFolderName,
            buildDonationFilePrefixToken,
            extractCaseIdsFromDonation,
            extractStorageObjectPathFromUrl,
            stripKnownStoragePrefixes,
        } = await import('@/lib/storage-path');

        const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'docuextract-q8vaa.firebasestorage.app';
        const bucket = adminStorage.bucket(bucketName);

        const docRef = adminDb.collection('donations').doc(donationId);
        const docSnap = await docRef.get();
        const data = (docSnap.exists ? docSnap.data() : {}) as any;

        const canonicalCaseIds = newCaseIds !== undefined ? newCaseIds : extractCaseIdsFromDonation(data);

        // Resolve canonical donor name if donorId is linked
        let resolvedDonorName = typeof data?.donorName === 'string' ? data.donorName : '';
        if (data?.donorId) {
            const dSnap = await adminDb.collection('donors').doc(data.donorId).get();
            const dData = dSnap.data();
            if (dSnap.exists && dData?.name) {
                resolvedDonorName = dData.name;
            }
        }

        const newFolderToken = getDonationStorageFolderName(canonicalCaseIds, donationId);
        const newPrefix = `donations/${newFolderToken}/`;
        const newFilePrefixToken = buildDonationFilePrefixToken({
            caseIds: canonicalCaseIds,
            donationId,
            donorId: data?.donorId,
            donorName: resolvedDonorName,
        });

        const discoveredPaths = new Set<string>();
        const candidatePrefixes = new Set<string>([
            `donations/${donationId}/`,
            `donations/unallocated_${donationId}/`,
            newPrefix,
        ]);
        if (oldCaseIds && oldCaseIds.length > 0) {
            candidatePrefixes.add(`donations/${getDonationStorageFolderName(oldCaseIds, donationId)}/`);
        }

        for (const pref of Array.from(candidatePrefixes)) {
            const [files] = await bucket.getFiles({ prefix: pref }).catch(() => [[]]);
            files.forEach((f: any) => {
                if (f?.name && !f.name.endsWith('/')) {
                    discoveredPaths.add(f.name);
                }
            });
        }

        const directUrls: (string | undefined)[] = [
            data?.paymentProofUrl,
            data?.receiptUrl,
            ...(Array.isArray(data?.transactions) ? data.transactions.map((t: any) => t?.screenshotUrl) : []),
            ...(Array.isArray(data?.documents) ? data.documents.map((d: any) => d?.url) : []),
        ];
        directUrls.forEach((u) => {
            const p = extractStorageObjectPathFromUrl(u);
            if (p) discoveredPaths.add(p);
        });

        const movedPathMap = new Map<string, string>();
        let movedCount = 0;

        for (const oldObjectPath of Array.from(discoveredPaths)) {
            const fileNameOnly = oldObjectPath.split('/').pop() || 'evidence.png';
            const isDocument =
                oldObjectPath.includes('/documents/') ||
                (Array.isArray(data?.documents) && data.documents.some((d: any) => extractStorageObjectPathFromUrl(d?.url) === oldObjectPath));

            const cleanBase = stripKnownStoragePrefixes(fileNameOnly, donationId).replace(/[^a-zA-Z0-9._-]/g, '_');
            const alreadyNormalized =
                (isDocument ? oldObjectPath.startsWith(`${newPrefix}documents/`) : oldObjectPath.startsWith(newPrefix)) &&
                fileNameOnly.startsWith(`${newFilePrefixToken}_`);

            let destObjectPath = oldObjectPath;
            if (!alreadyNormalized) {
                destObjectPath = isDocument
                    ? `${newPrefix}documents/${newFilePrefixToken}_${cleanBase}`
                    : `${newPrefix}${newFilePrefixToken}_${cleanBase}`;
            }

            if (destObjectPath !== oldObjectPath) {
                try {
                    const [exists] = await bucket.file(oldObjectPath).exists();
                    if (exists) {
                        const newUrl = await moveAndRenameStorageObject(bucket, oldObjectPath, destObjectPath);
                        movedPathMap.set(oldObjectPath, newUrl);
                        movedCount++;
                    }
                } catch (moveErr) {
                    console.error(`Failed moving donation file ${oldObjectPath} -> ${destObjectPath}:`, moveErr);
                }
            }
        }

        if (docSnap.exists) {
            const updatePayload: Record<string, any> = {};
            let isUpdated = false;

            const remapUrl = (url?: string) => {
                const p = extractStorageObjectPathFromUrl(url);
                if (p && movedPathMap.has(p)) {
                    isUpdated = true;
                    return movedPathMap.get(p);
                }
                return url;
            };

            if (data.paymentProofUrl) {
                const next = remapUrl(data.paymentProofUrl);
                if (next !== data.paymentProofUrl) updatePayload.paymentProofUrl = next;
            }
            if (data.receiptUrl) {
                const next = remapUrl(data.receiptUrl);
                if (next !== data.receiptUrl) updatePayload.receiptUrl = next;
            }
            if (Array.isArray(data.transactions) && data.transactions.length > 0) {
                let txChanged = false;
                const nextTxs = data.transactions.map((tx: any) => {
                    if (!tx?.screenshotUrl) return tx;
                    const nextUrl = remapUrl(tx.screenshotUrl);
                    const urlObjPath = extractStorageObjectPathFromUrl(nextUrl);
                    const fallbackBase = `${data.donationDate || 'tx'}_${tx.id || 'evidence'}.png`;
                    const rawName = (urlObjPath ? urlObjPath.split('/').pop() : tx.screenshotFilename) || fallbackBase;
                    const cleanTail = stripKnownStoragePrefixes(rawName, donationId);
                    const nextFilename = `${newFilePrefixToken}_${cleanTail}`;

                    if (nextUrl !== tx.screenshotUrl || nextFilename !== tx.screenshotFilename) {
                        txChanged = true;
                        isUpdated = true;
                        return { ...tx, screenshotUrl: nextUrl, screenshotFilename: nextFilename };
                    }
                    return tx;
                });
                if (txChanged) updatePayload.transactions = nextTxs;
            }
            if (Array.isArray(data.documents) && data.documents.length > 0) {
                let docsChanged = false;
                const nextDocs = data.documents.map((docItem: any) => {
                    const nextUrl = remapUrl(docItem?.url);
                    const cleanDocTitle = stripKnownStoragePrefixes(docItem?.name || 'document', donationId);
                    const nextName = `${newFilePrefixToken}_${cleanDocTitle}`;
                    if (nextUrl !== docItem?.url || nextName !== docItem?.name) {
                        docsChanged = true;
                        isUpdated = true;
                        return { ...docItem, name: nextName, url: nextUrl };
                    }
                    return docItem;
                });
                if (docsChanged) updatePayload.documents = nextDocs;
            }

            if (isUpdated) {
                await docRef.update(updatePayload);
            }
        }

        return { success: true, message: `Moved/renamed ${movedCount} donation files to ${newPrefix}`, movedFilesCount: movedCount };
    } catch (e: any) {
        console.error('Donation Storage Folder Rename Error:', e);
        return { success: false, message: `Donation storage rename error: ${e.message}` };
    }
}

/**
 * Server Action to scan all campaigns, leads, and donations and migrate their Cloud Storage folders
 * to the standardized Case ID format (caseId_docId or multi-case concatenated caseId1_caseId2_docId).
 */
export async function migrateStorageFoldersAction(): Promise<{
    success: boolean;
    message: string;
    migratedCampaignFolders: number;
    migratedLeadFolders: number;
    migratedDonationFolders: number;
    totalFilesMoved: number;
}> {
    const { adminDb, adminStorage } = getAdminServices();
    if (!adminDb || !adminStorage) return {
        success: false,
        message: ADMIN_SDK_ERROR_MESSAGE,
        migratedCampaignFolders: 0,
        migratedLeadFolders: 0,
        migratedDonationFolders: 0,
        totalFilesMoved: 0
    };

    try {
        const { generateNextUseCaseIdAdmin } = await import('@/lib/use-case-id');
        const { extractCaseIdsFromDonation } = await import('@/lib/storage-path');

        let migratedCampaignFolders = 0;
        let migratedLeadFolders = 0;
        let migratedDonationFolders = 0;
        let totalFilesMoved = 0;

        const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'docuextract-q8vaa.firebasestorage.app';
        const bucket = adminStorage.bucket(bucketName);

        const processCollectionStorage = async (colName: 'campaigns' | 'leads') => {
            const snap = await adminDb.collection(colName).get();
            for (const doc of snap.docs) {
                const data = doc.data();
                let caseId = data.caseId as string | undefined;

                if (!caseId) {
                    caseId = await generateNextUseCaseIdAdmin(adminDb, data.startDate || new Date().toISOString(), colName);
                    await doc.ref.update({ caseId });
                }

                // Migrate legacy per-record cover image into shared backgrounds/{Purpose}/ and deduplicate
                const bgRes = await migrateInitiativeBackgroundToPurposeFolder(adminDb, bucket, colName, doc.id);
                if (bgRes.migrated) {
                    totalFilesMoved++;
                }

                const res = await renameStorageFolderAction(colName, doc.id, undefined, caseId);
                if (res.success && ((res.movedFilesCount || 0) > 0 || bgRes.migrated)) {
                    totalFilesMoved += res.movedFilesCount || 0;
                    if (colName === 'campaigns') migratedCampaignFolders++;
                    else migratedLeadFolders++;
                }
            }
        };

        const processDonationStorage = async () => {
            const snap = await adminDb.collection('donations').get();
            for (const doc of snap.docs) {
                const data = doc.data();
                const caseIds = extractCaseIdsFromDonation(data);
                const res = await renameDonationStorageFolderAction(doc.id, undefined, caseIds);
                if (res.success && (res.movedFilesCount || 0) > 0) {
                    totalFilesMoved += res.movedFilesCount || 0;
                    migratedDonationFolders++;
                }
            }
        };

        await processCollectionStorage('campaigns');
        await processCollectionStorage('leads');
        await processDonationStorage();

        try {
            revalidatePath('/campaign-members');
            revalidatePath('/leads-members');
            revalidatePath('/donations');
            revalidatePath('/settings/data-health');
        } catch (e) {}

        return {
            success: true,
            message: `Storage migration complete! Renamed ${migratedCampaignFolders} campaign, ${migratedLeadFolders} lead, and ${migratedDonationFolders} donation folders. Moved ${totalFilesMoved} files total.`,
            migratedCampaignFolders,
            migratedLeadFolders,
            migratedDonationFolders,
            totalFilesMoved
        };
    } catch (e: any) {
        console.error('Migrate Storage Folders Error:', e);
        return {
            success: false,
            message: `Storage migration failed: ${e.message}`,
            migratedCampaignFolders: 0,
            migratedLeadFolders: 0,
            migratedDonationFolders: 0,
            totalFilesMoved: 0
        };
    }
}

