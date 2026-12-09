
'use client';
import { useState, useMemo } from 'react';
import { useParams, useRouter, usePathname } from 'next/navigation';
import { useFirestore, useMemoFirebase, useCollection, useDoc } from '@/firebase';
import { collection, query, where, DocumentReference, doc } from 'firebase/firestore';
import type { Donation, Campaign, Lead, DonationCategory } from '@/lib/types';
import { useSession } from '@/hooks/use-session';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import Link from 'next/link';
import { ArrowLeft, Loader2, DollarSign, CheckCircle2, Hourglass, XCircle } from 'lucide-react';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { cn, getNestedValue, isDonationLinkedToInitiative, getDonationLinkForInitiative } from '@/lib/utils';

export default function DonationsSummaryPage() {
  const params = useParams();
  const pathname = usePathname();
  const campaignId = params.campaignId as string;
  const firestore = useFirestore();
  const { userProfile, isLoading: isProfileLoading } = useSession();
  
  const campaignDocRef = useMemoFirebase(() => {
    if (!firestore || !campaignId) return null;
    return doc(firestore, 'campaigns', campaignId) as DocumentReference<Campaign>;
  }, [firestore, campaignId]);
  const { data: campaign, isLoading: isCampaignLoading } = useDoc<Campaign>(campaignDocRef);
  
  const allDonationsCollectionRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'donations');
  }, [firestore]);
  const { data: allDonations, isLoading: areDonationsLoading } = useCollection<Donation>(allDonationsCollectionRef);

  const donations = useMemo(() => {
    if (!allDonations) return [];
    return allDonations.filter(d => isDonationLinkedToInitiative(d, campaignId, campaign?.caseId, 'campaign'));
  }, [allDonations, campaignId, campaign]);
  
  const canReadSummary = userProfile?.role === 'Super Admin' || userProfile?.role === 'Admin' || !!getNestedValue(userProfile, 'permissions.campaigns.summary.read', false);
  const canReadRation = userProfile?.role === 'Super Admin' || userProfile?.role === 'Admin' || !!getNestedValue(userProfile, 'permissions.campaigns.ration.read', false);
  const canReadBeneficiaries = userProfile?.role === 'Super Admin' || userProfile?.role === 'Admin' || !!getNestedValue(userProfile, 'permissions.campaigns.beneficiaries.read', false);
  const canReadDonations = userProfile?.role === 'Super Admin' || userProfile?.role === 'Admin' || !!getNestedValue(userProfile, 'permissions.campaigns.donations.read', false);

  const { fitraTotal, zakatTotal, sadaqahTotal, fidiyaTotal, interestTotal, lillahTotal, loanTotal, monthlyContributionTotal, grandTotal } = useMemo(() => {
    if (!donations) {
        return { fitraTotal: 0, zakatTotal: 0, sadaqahTotal: 0, fidiyaTotal: 0, interestTotal: 0, lillahTotal: 0, loanTotal: 0, monthlyContributionTotal: 0, grandTotal: 0 };
    }

    let fitra = 0;
    let zakat = 0;
    let sadaqah = 0;
    let fidiya = 0;
    let interest = 0;
    let lillah = 0;
    let loan = 0;
    let monthlyContribution = 0;

    for (const d of donations) {
        if (d.status !== 'Verified') continue;
        const campaignLink = getDonationLinkForInitiative(d, campaignId, campaign?.caseId, 'campaign');
        const amountForThisCampaign = campaignLink?.amount || 0;

        if (amountForThisCampaign === 0) continue;

        const totalDonationAmount = d.amount > 0 ? d.amount : 1;
        const proportionForThisCampaign = amountForThisCampaign / totalDonationAmount;
        
        const splits = d.typeSplit && d.typeSplit.length > 0
            ? d.typeSplit
            : (d.type ? [{ category: d.type as DonationCategory, amount: d.amount }] : []);
            
        splits.forEach(split => {
            const category = (split.category as any) === 'General' || (split.category as any) === 'Sadqa' ? 'Sadaqah' : split.category;
            const splitAmountForThisCampaign = split.amount * proportionForThisCampaign;
            
            switch (category) {
                case 'Fitra':
                    fitra += splitAmountForThisCampaign;
                    break;
                case 'Zakat':
                    zakat += splitAmountForThisCampaign;
                    break;
                case 'Sadaqah':
                    sadaqah += splitAmountForThisCampaign;
                    break;
                case 'Fidiya':
                    fidiya += splitAmountForThisCampaign;
                    break;
                case 'Interest':
                    interest += splitAmountForThisCampaign;
                    break;
                case 'Lillah':
                    lillah += splitAmountForThisCampaign;
                    break;
                case 'Loan':
                    loan += splitAmountForThisCampaign;
                    break;
                case 'Monthly Contribution':
                    monthlyContribution += splitAmountForThisCampaign;
                    break;
            }
        });
    }
    const grandTotal = fitra + zakat + sadaqah + fidiya + interest + lillah + loan + monthlyContribution;

    return {
        fitraTotal: fitra,
        zakatTotal: zakat,
        sadaqahTotal: sadaqah,
        fidiyaTotal: fidiya,
        interestTotal: interest,
        lillahTotal: lillah,
        loanTotal: loan,
        monthlyContributionTotal: monthlyContribution,
        grandTotal: grandTotal,
    };
}, [donations, campaignId, campaign]);

  const statusStats = useMemo(() => {
    if (!donations) {
      return {
        verified: { count: 0, amount: 0 },
        pending: { count: 0, amount: 0 },
        canceled: { count: 0, amount: 0 },
      };
    }
    return donations.reduce((acc, donation) => {
      const status = donation.status || 'Pending';
      const campaignLink = getDonationLinkForInitiative(donation, campaignId, campaign?.caseId, 'campaign');
      const amountForThisCampaign = campaignLink?.amount || 0;

      if (status === 'Verified') {
        acc.verified.count += 1;
        acc.verified.amount += amountForThisCampaign;
      } else if (status === 'Pending') {
        acc.pending.count += 1;
        acc.pending.amount += amountForThisCampaign;
      } else if (status === 'Canceled') {
        acc.canceled.count += 1;
        acc.canceled.amount += amountForThisCampaign;
      }
      return acc;
    }, {
      verified: { count: 0, amount: 0 },
      pending: { count: 0, amount: 0 },
      canceled: { count: 0, amount: 0 },
    });
  }, [donations, campaignId, campaign]);

  const isLoading = isCampaignLoading || areDonationsLoading || isProfileLoading;

  if (isLoading) {
    return (
        <main className="container mx-auto p-4 md:p-8">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </main>
    );
  }

  if (!campaign) {
    return (
      <main className="container mx-auto p-4 md:p-8 text-center">
        <p>Campaign not found.</p>
      </main>
    );
  }

  return (
    <main className="container mx-auto p-4 md:p-8">
       <div className="mb-4">
        <Button variant="outline" asChild>
            <Link href="/campaign-members">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Campaigns
            </Link>
        </Button>
      </div>
       <div className="flex justify-between items-center mb-4">
        <h1 className="text-3xl font-bold">{campaign.name}</h1>
      </div>
      <div className="border-b mb-4">
        <ScrollArea className="w-full whitespace-nowrap">
            <div className="flex w-max space-x-2">
                {canReadSummary && (
                    <Link href={`/campaign-members/${campaignId}/summary`} className={cn("inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", pathname.endsWith('/summary') ? "bg-primary text-primary-foreground shadow hover:bg-primary/90 hover:text-primary-foreground" : "text-muted-foreground hover:bg-primary/10 hover:text-primary")}>Summary</Link>
                )}
                {canReadRation && (
                    <Link href={`/campaign-members/${campaignId}`} className={cn("inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", pathname === `/campaign-members/${campaignId}` ? "bg-primary text-primary-foreground shadow hover:bg-primary/90 hover:text-primary-foreground" : "text-muted-foreground hover:bg-primary/10 hover:text-primary")}>Item Lists</Link>
                )}
                {canReadBeneficiaries && (
                    <Link href={`/campaign-members/${campaignId}/beneficiaries`} className={cn("inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", pathname.startsWith(`/campaign-members/${campaignId}/beneficiaries`) ? "bg-primary text-primary-foreground shadow hover:bg-primary/90 hover:text-primary-foreground" : "text-muted-foreground hover:bg-primary/10 hover:text-primary")}>Beneficiary List</Link>
                )}
                {canReadDonations && (
                     <Link href={`/campaign-members/${campaignId}/donations`} className={cn("inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", pathname.startsWith(`/campaign-members/${campaignId}/donations`) ? "bg-primary text-primary-foreground shadow hover:bg-primary/90 hover:text-primary-foreground" : "text-muted-foreground hover:bg-primary/10 hover:text-primary")}>Donations</Link>
                )}
            </div>
        </ScrollArea>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Donations Summary ({donations.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
              <Card>
                  <CardHeader className="p-2 pb-0 flex-row items-center justify-between"><CardTitle className="text-sm font-medium">Verified</CardTitle><CheckCircle2 className="h-4 w-4 text-success-foreground"/></CardHeader>
                  <CardContent>
                      <div className="text-2xl font-bold">{statusStats.verified.count}</div>
                      <p className="text-xs text-muted-foreground">₹{statusStats.verified.amount.toLocaleString('en-IN')}</p>
                  </CardContent>
              </Card>
              <Card>
                  <CardHeader className="p-2 pb-0 flex-row items-center justify-between"><CardTitle className="text-sm font-medium">Pending</CardTitle><Hourglass className="h-4 w-4 text-muted-foreground"/></CardHeader>
                  <CardContent>
                      <div className="text-2xl font-bold">{statusStats.pending.count}</div>
                      <p className="text-xs text-muted-foreground">₹{statusStats.pending.amount.toLocaleString('en-IN')}</p>
                  </CardContent>
              </Card>
              <Card>
                  <CardHeader className="p-2 pb-0 flex-row items-center justify-between"><CardTitle className="text-sm font-medium">Canceled</CardTitle><XCircle className="h-4 w-4 text-destructive"/></CardHeader>
                  <CardContent>
                      <div className="text-2xl font-bold">{statusStats.canceled.count}</div>
                      <p className="text-xs text-muted-foreground">₹{statusStats.canceled.amount.toLocaleString('en-IN')}</p>
                  </CardContent>
              </Card>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4">
              <Card>
                  <CardHeader className="p-2 pb-0 flex-row items-center justify-between"><CardTitle className="text-sm font-medium">Grand Total</CardTitle></CardHeader>
                  <CardContent className="p-2"><div className="text-2xl font-bold">₹{grandTotal.toLocaleString('en-IN')}</div></CardContent>
              </Card>
              <Card>
                  <CardHeader className="p-2 pb-0 flex-row items-center justify-between"><CardTitle className="text-sm font-medium">Fitra</CardTitle></CardHeader>
                  <CardContent><div className="text-2xl font-bold">₹{fitraTotal.toLocaleString('en-IN')}</div></CardContent>
              </Card>
              <Card>
                  <CardHeader className="p-2 pb-0 flex-row items-center justify-between"><CardTitle className="text-sm font-medium">Zakat</CardTitle></CardHeader>
                  <CardContent><div className="text-2xl font-bold">₹{zakatTotal.toLocaleString('en-IN')}</div></CardContent>
              </Card>
              <Card>
                  <CardHeader className="p-2 pb-0 flex-row items-center justify-between"><CardTitle className="text-sm font-medium">Sadaqah</CardTitle></CardHeader>
                  <CardContent><div className="text-2xl font-bold">₹{sadaqahTotal.toLocaleString('en-IN')}</div></CardContent>
              </Card>
               <Card>
                  <CardHeader className="p-2 pb-0 flex-row items-center justify-between"><CardTitle className="text-sm font-medium">Fidiya</CardTitle></CardHeader>
                  <CardContent><div className="text-2xl font-bold">₹{fidiyaTotal.toLocaleString('en-IN')}</div></CardContent>
              </Card>
              <Card>
                  <CardHeader className="p-2 pb-0 flex-row items-center justify-between"><CardTitle className="text-sm font-medium">Interest</CardTitle></CardHeader>
                  <CardContent><div className="text-2xl font-bold">₹{interestTotal.toLocaleString('en-IN')}</div></CardContent>
              </Card>
              <Card>
                  <CardHeader className="p-2 pb-0 flex-row items-center justify-between"><CardTitle className="text-sm font-medium">Loan</CardTitle></CardHeader>
                  <CardContent><div className="text-2xl font-bold">₹{loanTotal.toLocaleString('en-IN')}</div></CardContent>
              </Card>
              <Card>
                  <CardHeader className="p-2 pb-0 flex-row items-center justify-between"><CardTitle className="text-sm font-medium">Lillah</CardTitle></CardHeader>
                  <CardContent><div className="text-2xl font-bold">₹{lillahTotal.toLocaleString('en-IN')}</div></CardContent>
              </Card>
              <Card>
                  <CardHeader className="p-2 pb-0 flex-row items-center justify-between"><CardTitle className="text-sm font-medium">Monthly Contribution</CardTitle></CardHeader>
                  <CardContent><div className="text-2xl font-bold">₹{monthlyContributionTotal.toLocaleString('en-IN')}</div></CardContent>
              </Card>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
