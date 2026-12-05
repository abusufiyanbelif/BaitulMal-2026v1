'use client';

import React from 'react';
import { Badge } from '@/components/ui/badge';
import { donationCategories } from '@/lib/modules';

interface InitiativeGoalMetaProps {
    allowedDonationTypes?: string[];
    targetAmount: number;
    collectedForGoal: number;
    otherEligible?: number;
    totalVerifiedLinked: number;
    totalZakatReceived: number;
    zakatGoalFlaggedTotal?: number;
    zakatAllocatedAmount?: number;
}

/**
 * Displays which donation types count toward an initiative's progress bar
 * alongside any funds collected or disbursed apart from the fundraising goal.
 */
export function InitiativeGoalMeta({
    allowedDonationTypes,
    targetAmount,
    collectedForGoal,
    otherEligible = 0,
    totalVerifiedLinked,
    totalZakatReceived,
    zakatGoalFlaggedTotal = 0,
    zakatAllocatedAmount = 0,
}: InitiativeGoalMetaProps) {
    const activeAllowedTypes =
        allowedDonationTypes && allowedDonationTypes.length > 0
            ? allowedDonationTypes
            : [...donationCategories];

    const isAllAllowed = activeAllowedTypes.length >= donationCategories.length;
    const isZakatAllowed = activeAllowedTypes.some(t => t.toLowerCase() === 'zakat');
    const separateNonGoalAmount = Math.max(0, totalVerifiedLinked - collectedForGoal);
    const hasApartBreakdown = separateNonGoalAmount > 0.01 || zakatAllocatedAmount > 0.01;
    const zakatInGoal = isZakatAllowed ? Math.max(0, collectedForGoal - otherEligible) : 0;
    const zakatApartFromGoal = Math.max(0, totalZakatReceived - zakatInGoal);
    const otherExcludedAmount = Math.max(0, separateNonGoalAmount - zakatApartFromGoal);

    return (
        <div className="space-y-2.5 pt-1 text-left">
            <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-muted-foreground tracking-tight">
                        Progress Bar Types ({isAllAllowed ? 'All' : `${activeAllowedTypes.length}/${donationCategories.length}`})
                    </span>
                    {!isZakatAllowed && (
                        <Badge variant="outline" className="text-[9px] h-4 px-1.5 font-bold border-amber-300 bg-amber-50 text-amber-800">
                            Zakat Excluded From Goal
                        </Badge>
                    )}
                </div>
                <div className="flex flex-wrap gap-1">
                    {activeAllowedTypes.map((type) => (
                        <Badge
                            key={type}
                            variant="secondary"
                            className="text-[9px] h-4 px-1.5 font-bold bg-primary/5 text-primary border border-primary/10"
                        >
                            {type}
                        </Badge>
                    ))}
                </div>
            </div>

            {hasApartBreakdown && (
                <div className="rounded-lg border border-primary/10 bg-primary/[0.02] p-2 space-y-1 text-[10px]">
                    <div className="flex items-center justify-between font-bold text-primary">
                        <span className="text-muted-foreground font-normal">Total Collected (All Types)</span>
                        <span className="font-mono">₹{totalVerifiedLinked.toLocaleString('en-IN')}</span>
                    </div>
                    {separateNonGoalAmount > 0.01 && (
                        <div className="flex items-center justify-between font-bold text-amber-800">
                            <span className="font-normal">Apart From Goal</span>
                            <span className="font-mono">₹{separateNonGoalAmount.toLocaleString('en-IN')}</span>
                        </div>
                    )}
                    {(zakatApartFromGoal > 0.01 || otherExcludedAmount > 0.01) && separateNonGoalAmount > 0.01 && (
                        <div className="flex items-center justify-between text-[9px] text-muted-foreground gap-2 flex-wrap">
                            {zakatApartFromGoal > 0.01 && (
                                <span>Zakat: ₹{zakatApartFromGoal.toLocaleString('en-IN')}{!isZakatAllowed && zakatGoalFlaggedTotal > 0 ? ` (₹${zakatGoalFlaggedTotal.toLocaleString('en-IN')} goal-ticked)` : ''}</span>
                            )}
                            {otherExcludedAmount > 0.01 && (
                                <span>Other Excluded: ₹{otherExcludedAmount.toLocaleString('en-IN')}</span>
                            )}
                        </div>
                    )}
                    {zakatAllocatedAmount > 0.01 && (
                        <div className="flex items-center justify-between font-bold text-emerald-700 pt-0.5 border-t border-primary/10">
                            <span className="font-normal">Separate Zakat Cash · Combined</span>
                            <span className="font-mono">
                                ₹{zakatAllocatedAmount.toLocaleString('en-IN')} · ₹{(targetAmount + zakatAllocatedAmount).toLocaleString('en-IN')}
                            </span>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
