'use client';

import React from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  ChevronDown,
  FolderKanban,
  RefreshCw,
  Unlink,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { Donation } from '@/lib/types';
import { cn } from '@/lib/utils';

export interface DonationBatchBarProps {
  selectedCount: number;
  isBulkUpdating: boolean;
  onClearSelection: () => void;
  onAutoMapDonors: () => void;
  onManualMapDonor?: () => void;
  onUnmapDonors?: () => void;
  onAllocateToCause: () => void;
  onDeallocateAllCauses: () => void;
  onDeallocateFromThisCause?: () => void;
  deallocateThisCauseLabel?: string;
  onStatusChange: (status: Donation['status']) => void;
  includeCanceledStatus?: boolean;
  canAllocate?: boolean;
  className?: string;
}

/**
 * Shared batch operations toolbar rendered inside donation list headers when >= 1 record is selected.
 */
export function DonationBatchBar({
  selectedCount,
  isBulkUpdating,
  onClearSelection,
  onAutoMapDonors,
  onManualMapDonor,
  onUnmapDonors,
  onAllocateToCause,
  onDeallocateAllCauses,
  onDeallocateFromThisCause,
  deallocateThisCauseLabel = 'Deallocate from This Initiative',
  onStatusChange,
  includeCanceledStatus = false,
  canAllocate = true,
  className,
}: DonationBatchBarProps) {
  if (selectedCount <= 0) return null;

  const hasExtraIdentityActions = Boolean(onManualMapDonor || onUnmapDonors);

  return (
    <div className={cn('mt-4 animate-fade-in-up w-full', className)}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-primary/10 border border-primary/20 backdrop-blur-xl rounded-[20px] shadow-xl">
        <div className="flex items-center gap-3 pr-4 border-r border-primary/10">
          <div className="h-8 w-8 rounded-full bg-primary text-white flex items-center justify-center font-black text-xs shadow-lg shrink-0">
            {selectedCount}
          </div>
          <span className="text-xs font-black tracking-tight text-primary whitespace-nowrap">
            Batch Financial Operations
          </span>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap flex-1">
          {hasExtraIdentityActions ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="bg-white/80 hover:bg-white text-primary font-black h-10 text-[10px] px-4 rounded-xl tracking-widest shadow-sm"
                  disabled={isBulkUpdating}
                >
                  <RefreshCw className={cn('mr-2 h-3.5 w-3.5', isBulkUpdating && 'animate-spin')} />
                  Donor Profiles
                  <ChevronDown className="ml-2 h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56 rounded-2xl shadow-dropdown border-primary/10 p-1.5">
                <DropdownMenuItem onClick={onAutoMapDonors} className="font-bold text-xs p-3 rounded-xl text-primary">
                  <RefreshCw className="mr-2 h-3.5 w-3.5 opacity-60" /> Auto-Map Profiles
                </DropdownMenuItem>
                {onManualMapDonor && (
                  <DropdownMenuItem onClick={onManualMapDonor} className="font-bold text-xs p-3 rounded-xl text-primary">
                    <Users className="mr-2 h-3.5 w-3.5 opacity-60" /> Manually Map to Donor
                  </DropdownMenuItem>
                )}
                {onUnmapDonors && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={onUnmapDonors} className="font-bold text-xs p-3 rounded-xl text-destructive hover:bg-destructive/10 hover:text-destructive focus:bg-destructive/10 focus:text-destructive">
                      <XCircle className="mr-2 h-3.5 w-3.5" /> Unmap from Donor
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onAutoMapDonors}
              className="bg-white/80 hover:bg-white text-primary font-black h-10 text-[10px] px-5 rounded-xl tracking-widest shadow-sm"
              disabled={isBulkUpdating}
            >
              <RefreshCw className={cn('mr-2 h-3.5 w-3.5', isBulkUpdating && 'animate-spin')} /> Auto-Map Profiles
            </Button>
          )}

          {canAllocate && (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onAllocateToCause}
                className="bg-white/80 hover:bg-white text-primary font-black h-10 text-[10px] px-5 rounded-xl tracking-widest shadow-sm"
                disabled={isBulkUpdating}
              >
                <FolderKanban className="mr-2 h-3.5 w-3.5" /> Allocate to Cause
              </Button>

              {onDeallocateFromThisCause ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-black h-10 text-[10px] px-4 rounded-xl tracking-widest shadow-sm"
                      disabled={isBulkUpdating}
                    >
                      <Unlink className="mr-2 h-3.5 w-3.5" />
                      Deallocate / Unlink
                      <ChevronDown className="ml-2 h-3.5 w-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-64 rounded-2xl shadow-dropdown border-primary/10 p-1.5">
                    <DropdownMenuItem onClick={onDeallocateFromThisCause} className="font-bold text-xs p-3 rounded-xl text-amber-800">
                      <Unlink className="mr-2 h-3.5 w-3.5" /> {deallocateThisCauseLabel}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={onDeallocateAllCauses} className="font-bold text-xs p-3 rounded-xl text-destructive hover:bg-destructive/10 hover:text-destructive focus:bg-destructive/10 focus:text-destructive">
                      <XCircle className="mr-2 h-3.5 w-3.5" /> Unlink All Causes (General Pool)
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={onDeallocateAllCauses}
                  className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-black h-10 text-[10px] px-5 rounded-xl tracking-widest shadow-sm"
                  disabled={isBulkUpdating}
                >
                  <Unlink className="mr-2 h-3.5 w-3.5" /> Deallocate / Unlink
                </Button>
              )}
            </>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="bg-white/80 hover:bg-white text-primary font-black h-10 text-[10px] px-5 rounded-xl tracking-widest shadow-sm"
                disabled={isBulkUpdating}
              >
                Authentication <ChevronDown className="ml-2 h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56 rounded-2xl shadow-dropdown border-primary/10 p-1.5">
              <DropdownMenuItem onClick={() => onStatusChange('Verified')} className="font-bold text-xs p-3 rounded-xl text-primary">
                Verify Selection
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onStatusChange('Pending')} className="font-bold text-xs p-3 rounded-xl">
                Revert to Pending
              </DropdownMenuItem>
              {includeCanceledStatus && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => onStatusChange('Canceled')} className="font-bold text-xs p-3 rounded-xl text-destructive hover:bg-destructive/10 hover:text-destructive focus:bg-destructive/10 focus:text-destructive">
                    Set to Canceled
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="ml-auto">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 text-primary/40 hover:text-primary hover:bg-white/50 rounded-xl transition-all"
            onClick={onClearSelection}
            title="Clear Selection"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
