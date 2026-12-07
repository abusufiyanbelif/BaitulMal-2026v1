'use client';
import { useMemo } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useFirestore, useMemoFirebase, collection, query, where, doc } from '@/firebase';
import { useSession } from '@/hooks/use-session';
import type { Campaign, Lead, Donation, DonationCategory, BrandingSettings, Beneficiary } from '@/lib/types';
import { donationCategories } from '@/lib/modules';
import { isDonationLinkedToInitiative, getDonationLinkForInitiative, computeInitiativeCollectedBreakdown, resolveInitiativeDisplayCollected } from '@/lib/utils';

/**
 * usePublicData - High-fidelity organizational impact reporting.
 * Strictly filters for Published/Verified initiatives for all public-facing calculations.
 */
export function usePublicData() {
  const firestore = useFirestore();
  const { user, isStaff, isLoading: isSessionLoading } = useSession();

  const brandingRef = useMemoFirebase(() => (firestore) ? doc(firestore, 'settings', 'branding') : null, [firestore]);
  const visRef = useMemoFirebase(() => (firestore) ? doc(firestore, 'settings', 'donation_visibility') : null, [firestore]);
  const benVisRef = useMemoFirebase(() => (firestore) ? doc(firestore, 'settings', 'beneficiary_visibility') : null, [firestore]);

  const { data: brandingSettings, isLoading: isBrandingLoading } = useDoc<BrandingSettings>(brandingRef);
  const { data: visSettings, isLoading: isVisLoading } = useDoc<any>(visRef);
  const { data: benVisSettings, isLoading: isBenVisLoading } = useDoc<any>(benVisRef);

  const campaignsCollectionRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'campaigns');
  }, [firestore]);

  const leadsCollectionRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'leads');
  }, [firestore]);
  
  const beneficiariesCollectionRef = useMemoFirebase(() => {
    if (!firestore || !user?.uid || !isStaff) return null;
    return collection(firestore, 'beneficiaries');
  }, [firestore, user?.uid, isStaff]);

  const donationsCollectionRef = useMemoFirebase(() => {
    if (!firestore) return null;
    if (user?.uid && isStaff) {
      return collection(firestore, 'donations');
    }
    return query(collection(firestore, 'donations'), where('status', '==', 'Verified'));
  }, [firestore, user?.uid, isStaff]);

  const { data: rawCampaigns, isLoading: areCampaignsLoading } = useCollection<Campaign>(campaignsCollectionRef);
  const { data: rawLeads, isLoading: areLeadsLoading } = useCollection<Lead>(leadsCollectionRef);
  const { data: beneficiaries, isLoading: areBeneficiariesLoading } = useCollection<Beneficiary>(beneficiariesCollectionRef);
  const { data: rawDonations, isLoading: areDonationsLoading } = useCollection<Donation>(donationsCollectionRef);

  const campaigns = useMemo(() => {
    if (!rawCampaigns) return [];
    return rawCampaigns.filter(c => c.authenticityStatus === 'Verified' && c.publicVisibility === 'Published');
  }, [rawCampaigns]);

  const leads = useMemo(() => {
    if (!rawLeads) return [];
    return rawLeads.filter(l => l.authenticityStatus === 'Verified' && l.publicVisibility === 'Published');
  }, [rawLeads]);

  const donations = useMemo(() => {
    if (!rawDonations) return [];
    return rawDonations.filter(d => d.status === 'Verified');
  }, [rawDonations]);

  const pendingDonationsList = useMemo(() => {
    if (!rawDonations) return [];
    return rawDonations.filter(d => d.status === 'Pending');
  }, [rawDonations]);

  const isLoading = areCampaignsLoading || areLeadsLoading || areDonationsLoading || (user && isStaff ? areBeneficiariesLoading : false) || isSessionLoading || isBrandingLoading || isVisLoading || isBenVisLoading;

  const memoizedData = useMemo(() => {
    if (isLoading || !campaigns || !leads || !donations) {
      return {
        campaignsWithProgress: [],
        leadsWithProgress: [],
        overallSummary: {
          totalTarget: 0,
          grandTotalRaised: 0,
          totalCollectedForGoals: 0,
          grandTotalUnlinked: 0,
          progress: 0,
          familiesImpacted: 0,
          repeatBeneficiariesCount: 0,
          isRepeatBeneficiariesVisible: true,
          showUnlinkedFunds: false,
        },
        yearlySummary: [],
        categorySummary: [],
        recentDonationsFormatted: [],
        summaryDateRange: null,
        isTickerActiveVisible: true,
        isTickerDonationVisible: true,
        isTickerCompletedVisible: true,
        skipIds: new Set<string>(),
        maxCompleted: 5
      };
    }

    const activeInitiativeIds = new Set([...campaigns.map(c => c.id), ...leads.map(l => l.id)]);
    const skipIds = new Set(brandingSettings?.tickerSkipIds || []);
    const maxDonations = brandingSettings?.tickerMaxDonations ?? 15;
    const maxCompleted = brandingSettings?.tickerMaxCompleted ?? 5;
    const isTickerActiveVisible = brandingSettings?.isTickerActiveVisible !== false;
    const isTickerDonationVisible = brandingSettings?.isTickerDonationVisible !== false;
    const isTickerCompletedVisible = brandingSettings?.isTickerCompletedVisible !== false;

    const startDate = brandingSettings?.summaryStartDate || '';
    const endDate = brandingSettings?.summaryEndDate || '';

    const allPublicInitiatives = [
        ...campaigns.map(c => ({ id: c.id, caseId: c.caseId, name: c.name, type: 'campaign' as const })),
        ...leads.map(l => ({ id: l.id, caseId: l.caseId, name: l.name, type: 'lead' as const })),
    ];

    // --- RECONCILIATION ENGINE ---
    // Calculates verified and pending contributions for an individual initiative cleanly
    const reconcileInitiative = (item: Campaign | Lead, isCampaign: boolean) => {
        const itemType = isCampaign ? 'campaign' : 'lead';
        const breakdown = computeInitiativeCollectedBreakdown(
            [...donations, ...pendingDonationsList],
            { id: item.id, caseId: item.caseId, allowedDonationTypes: item.allowedDonationTypes },
            itemType,
            donationCategories
        );

        const target = Number(item.targetAmount) || 0;
        const finalCollected = resolveInitiativeDisplayCollected(item, breakdown, false);
        const totalPending = breakdown.pendingGoalCollected;
        const progress = target > 0 ? (finalCollected / target) * 100 : 0;
        const pendingProgress = target > 0 ? (totalPending / target) * 100 : 0;

        return {
            collected: finalCollected,
            pendingAmount: totalPending,
            target,
            progress: Math.min(progress, 100),
            pendingProgress: Math.min(pendingProgress, Math.max(0, 100 - Math.min(progress, 100))),
            totalLinkedAmount: finalCollected + totalPending
        };
    };

    const campaignsWithProgress = campaigns.map(c => ({ ...c, ...reconcileInitiative(c, true) }));
    const leadsWithProgress = leads.map(l => ({ ...l, ...reconcileInitiative(l, false) }));

    const getLinkedPublicInitiatives = (d: Donation) => {
        const matched: { id: string; name: string; type: 'campaign' | 'lead'; amount: number }[] = [];
        allPublicInitiatives.forEach(init => {
            if (isDonationLinkedToInitiative(d, init.id, init.caseId, init.type)) {
                const link = getDonationLinkForInitiative(d, init.id, init.caseId, init.type);
                const amt = Number(link?.amount) || 0;
                if (amt > 0) {
                    matched.push({ id: init.id, name: init.name, type: init.type, amount: amt });
                }
            }
        });
        return matched;
    };

    // FILTER DONATIONS: Only those linked to Published & Verified initiatives
    const publicLinkedEntries = donations
        .filter(d => {
            const dDate = d.donationDate || '';
            return (!startDate || dDate >= startDate) && (!endDate || dDate <= endDate);
        })
        .map(d => {
            const matched = getLinkedPublicInitiatives(d);
            const linkedAmount = Math.min(Number(d.amount) || 0, matched.reduce((s, m) => s + m.amount, 0));
            return { donation: d, matched, linkedAmount };
        })
        .filter(entry => entry.matched.length > 0 && entry.linkedAmount > 0);

    // --- OVERALL CALCULATION ---
    const combinedItems = [...campaignsWithProgress, ...leadsWithProgress];
    const totalTarget = combinedItems.reduce((sum, item) => sum + item.target, 0);
    const totalGoalReceived = combinedItems.reduce((sum, item) => sum + item.collected, 0);
    
    // grandTotalRaised: Sum of all verified allocation amounts linked to these public initiatives
    const grandTotalRaised = publicLinkedEntries.reduce((sum, e) => sum + e.linkedAmount, 0);

    const overallProgress = totalTarget > 0 ? (totalGoalReceived / totalTarget) * 100 : 0;

    const amountsByCategory = publicLinkedEntries.reduce((acc, { donation: d, linkedAmount }) => {
      const totalAmount = d.amount || 1;
      const proportion = linkedAmount / totalAmount;

      const splits = d.typeSplit && d.typeSplit.length > 0 ? d.typeSplit : (d.type ? [{ category: d.type as DonationCategory, amount: d.amount }] : []);
      splits.forEach(split => {
        const rawCategory = (split.category as string || '').trim();
        const normalizedCategory = rawCategory === 'General' || rawCategory === 'Sadqa' ? 'Sadaqah' : rawCategory;
        const category = donationCategories.find(c => c.toLowerCase() === normalizedCategory.toLowerCase());
        
        if (category) {
          acc[category] = (acc[category] || 0) + (split.amount * proportion);
        }
      });
      return acc;
    }, {} as Record<DonationCategory, number>);

    const yearlyData: Record<string, { totalGoalReceived: number; overallTotalReceived: number; totalTarget: number; }> = {};
    
    combinedItems.forEach(item => {
        if (item.startDate && item.target) {
            const year = item.startDate.split('-')[0];
            if (!yearlyData[year]) {
                yearlyData[year] = { totalGoalReceived: 0, overallTotalReceived: 0, totalTarget: 0 };
            }
            yearlyData[year].totalTarget += item.target;
            yearlyData[year].totalGoalReceived += item.collected;
        }
    });

    publicLinkedEntries.forEach(({ donation, linkedAmount }) => {
        const year = donation.donationDate?.split('-')[0];
        if (year && yearlyData[year]) {
            yearlyData[year].overallTotalReceived += linkedAmount;
        }
    });
    
    const sortedYearlyData = Object.entries(yearlyData)
        .map(([year, data]) => ({ 
            year, 
            ...data, 
            progress: data.totalTarget > 0 ? (data.totalGoalReceived / data.totalTarget) * 100 : 0 
        }))
        .filter(y => y.totalGoalReceived > 0 || y.overallTotalReceived > 0)
        .sort((a, b) => parseInt(b.year) - parseInt(a.year));

    const recentDonationsFormatted = isTickerDonationVisible ? publicLinkedEntries
        .sort((a, b) => new Date(b.donation.donationDate).getTime() - new Date(a.donation.donationDate).getTime())
        .slice(0, maxDonations)
        .map(({ donation: d, matched, linkedAmount }) => {
            const primaryLink = matched[0];
            const initiativeName = primaryLink?.name || 'General Fund';
            return {
                id: d.id,
                text: `₹${linkedAmount.toLocaleString('en-IN')} For ${initiativeName}`,
                href: (primaryLink?.type === 'campaign') 
                    ? `/campaign-public/${primaryLink.id}/summary` 
                    : (primaryLink?.type === 'lead') 
                        ? `/leads-public/${primaryLink.id}/summary` 
                        : '#'
            };
        }) : [];

    const publicFamiliesImpacted = (user && isStaff && beneficiaries)
        ? beneficiaries.length
        : (benVisSettings?.publicTotalCount || combinedItems.reduce((s, i) => s + ((i as any).beneficiaryStats?.total || 0), 0));

    const publicRepeatCount = (user && isStaff && beneficiaries)
        ? beneficiaries.filter(b => (b.initiativeCount || 0) > 1).length
        : (benVisSettings?.publicRepeatCount || 0);

    return {
      campaignsWithProgress,
      leadsWithProgress,
      overallSummary: {
        totalTarget,
        grandTotalRaised,
        totalCollectedForGoals: totalGoalReceived,
        grandTotalUnlinked: 0, // In public view, we don't show global unlinked pool
        progress: overallProgress,
        familiesImpacted: publicFamiliesImpacted,
        repeatBeneficiariesCount: publicRepeatCount,
        isRepeatBeneficiariesVisible: benVisSettings?.public_repeat_card !== false && visSettings?.public_repeat_card !== false,
        showUnlinkedFunds: false
      },
      yearlySummary: sortedYearlyData,
      categorySummary: Object.entries(amountsByCategory).map(([name, value]) => ({ name, value, fill: `var(--color-${name.replace(/\s+/g, '')})` })),
      recentDonationsFormatted,
      summaryDateRange: (startDate || endDate) ? { start: startDate, end: endDate } : null,
      isTickerActiveVisible,
      isTickerDonationVisible,
      isTickerCompletedVisible,
      skipIds,
      maxCompleted
    };

  }, [isLoading, campaigns, leads, donations, pendingDonationsList, beneficiaries, brandingSettings, visSettings, benVisSettings, user]);

  return { isLoading, ...memoizedData };
}
