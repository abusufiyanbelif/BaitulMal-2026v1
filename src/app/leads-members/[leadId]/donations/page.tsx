'use client';
import React, { useState, useMemo, Suspense } from 'react';
import { useParams, useRouter, usePathname, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { useFirestore, useStorage, useAuth, useMemoFirebase, useCollection, useDoc, storageRef, uploadBytes, getDownloadURL } from '@/firebase';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { collection, doc, serverTimestamp, setDoc, updateDoc, type DocumentReference, deleteField } from 'firebase/firestore';
import type { Donation, Lead, Campaign, Beneficiary } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { useSession } from '@/hooks/use-session';
import Resizer from 'react-image-file-resizer';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import Link from 'next/link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { 
    ArrowLeft, 
    Edit, 
    MoreHorizontal, 
    PlusCircle, 
    Trash2, 
    Loader2, 
    Eye, 
    ArrowUp, 
    ArrowDown, 
    ZoomIn, 
    ZoomOut, 
    RotateCw, 
    RefreshCw, 
    Link2Off, 
    ChevronDown, 
    ChevronUp, 
    ImageIcon, 
    Link as LinkIcon,
    CheckSquare,
    X,
    ChevronsUpDown,
    Download,
    UploadCloud,
    IndianRupee,
    Hourglass,
    XCircle,
    Smartphone,
    Wallet,
    CalendarIcon,
    Users,
    CheckCircle2,
    AlertCircle,
    Save,
    Calculator,
    Target,
    DatabaseZap,
    Filter,
    Check,
    Trophy,
    Flag,
    TrendingUp,
    Search
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem
} from '@/components/ui/dropdown-menu';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import { DonationForm, type DonationFormData } from '@/components/donation-form';
import { DonationSearchDialog } from '@/components/donation-search-dialog';
import { CauseProgressBar } from '@/components/cause-progress-bar';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { cn, getNestedValue, getImageSrc, isDonationLinkedToInitiative, getDonationLinkForInitiative, computeInitiativeCollectedBreakdown } from '@/lib/utils';
import { prepareDonationSubmissionWithUploads } from '@/lib/donation-client-utils';
import { bulkUpdateDonationStatusAction, bulkImportDonationsAction, upsertDonationWithDonorAction, bulkMapDonorsAction, bulkUnmapDonorsAction, bulkManualMapDonorsAction, deallocateDonationFromInitiativeAction, bulkDeallocateFromInitiativeAction } from '@/app/donations/actions';
import { donationCategories } from '@/lib/modules';
import { BrandedLoader } from '@/components/branded-loader';
import { DonationImportDialog } from '@/components/donation-import-dialog';
import { DonorSearchDialog } from '@/components/donor-search-dialog';
import { DateRange } from "react-day-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format, parseISO, startOfDay, endOfDay } from 'date-fns';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";

function MultiSelectFilter({ title, options, selected, onChange }: { title: string, options: readonly string[], selected: string[], onChange: (val: string[]) => void }) {
    const handleToggle = (opt: string) => {
        const next = selected.includes(opt) ? selected.filter(s => s !== opt) : [...selected, opt];
        onChange(next);
    };

    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-9 text-xs border-primary/10 text-primary rounded-[10px] bg-white font-bold transition-all hover:border-primary/30 min-w-[130px] justify-between shadow-sm">
                    <div className="flex items-center gap-2 truncate">
                        <Filter className={cn("h-3 w-3 shrink-0", selected.length > 0 ? "text-primary opacity-100" : "opacity-40")} />
                        <span className="truncate">{selected.length === 0 ? `All ${title}s` : `${selected.length} ${title}${selected.length > 1 ? 's' : ''}`}</span>
                    </div>
                    <ChevronDown className="h-3 w-3 opacity-50 shrink-0" />
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[200px] p-0 rounded-[12px] shadow-dropdown border-primary/10 overflow-hidden" align="start">
                <Command className="w-full">
                    <CommandInput placeholder={`Search ${title}...`} className="h-9 text-xs font-normal px-3 outline-none w-full border-b" />
                    <CommandList className="max-h-[300px] overflow-y-auto p-1 touch-auto">
                        <CommandEmpty className="py-4 text-center text-xs text-muted-foreground font-normal">No results found.</CommandEmpty>
                        <CommandGroup>
                            <CommandItem 
                                value={`all_${title}`}
                                onSelect={() => onChange([])} 
                                onPointerDown={(e) => { e.preventDefault(); onChange([]); }}
                                onClick={(e) => { e.preventDefault(); onChange([]); }}
                                className="flex items-center gap-2 px-2 py-2 rounded-md hover:bg-primary/5 cursor-pointer font-bold text-xs mb-1 select-none"
                            >
                                <div className={cn("flex h-4 w-4 items-center justify-center rounded border border-primary transition-colors pointer-events-none", selected.length === 0 ? "bg-primary text-white" : "bg-transparent")}>
                                    {selected.length === 0 && <Check className="h-3 w-3 stroke-[3]" />}
                                </div>
                                <span className="flex-1 truncate pointer-events-none">All {title}s</span>
                            </CommandItem>
                            
                            <div className="h-px bg-primary/5 my-1" />

                            {options.map((opt) => (
                                <CommandItem 
                                    key={opt}
                                    value={opt}
                                    onSelect={() => handleToggle(opt)} 
                                    onPointerDown={(e) => { e.preventDefault(); handleToggle(opt); }}
                                    onClick={(e) => { e.preventDefault(); handleToggle(opt); }}
                                    className="flex items-center gap-2 px-2 py-2 rounded-md hover:bg-primary/5 cursor-pointer font-medium text-xs select-none"
                                >
                                    <div className={cn("flex h-4 w-4 items-center justify-center rounded border border-primary transition-colors pointer-events-none", selected.includes(opt) ? "bg-primary text-white" : "bg-transparent")}>
                                        {selected.includes(opt) && <Check className="h-3 w-3 stroke-[3]" />}
                                    </div>
                                    <span className="flex-1 truncate pointer-events-none">{opt}</span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </CommandList>
                    {selected.length > 0 && (
                        <div className="p-1 border-t bg-primary/[0.02]">
                            <Button variant="ghost" size="sm" onClick={() => onChange([])} className="w-full h-8 text-[10px] font-bold text-primary hover:bg-primary/10 rounded-md">
                                Clear All Selections
                            </Button>
                        </div>
                    )}
                </Command>
            </PopoverContent>
        </Popover>
    );
}

const donationGridClass = "grid grid-cols-[40px_60px_180px_110px_110px_100px_100px_100px_120px_120px_80px] items-center gap-4 px-4 py-3 min-w-[1150px]";

interface StatCardProps {
    title: string;
    count: number | string;
    description: string;
    icon: any;
    delay: string;
    isCurrency?: boolean;
    colorClass?: string;
    onClick?: () => void;
}

function StatCard({ title, count, description, icon: Icon, delay, isCurrency = false, colorClass, onClick }: StatCardProps) {
    return (
        <Card 
            onClick={onClick}
            className={cn(
                "flex flex-col p-4 bg-white border-primary/10 shadow-sm animate-fade-in-up transition-all duration-300 hover:shadow-md", 
                onClick && "cursor-pointer hover:-translate-y-1 active:scale-95",
                colorClass
            )} 
            style={{ animationDelay: delay, animationFillMode: 'backwards' }}
        >
            <div className="flex justify-between items-start mb-2">
                <div className="space-y-0.5">
                    <p className="text-[10px] font-bold text-muted-foreground capitalize tracking-tight">{title}</p>
                    <p className="text-2xl font-black text-primary tracking-tight">
                        {isCurrency ? `₹${count}` : count}
                    </p>
                </div>
                <div className="p-2 rounded-lg bg-primary/5 text-primary">
                    <Icon className="h-5 w-5" />
                </div>
            </div>
            <p className="text-[9px] font-medium text-muted-foreground mt-auto">{description}</p>
        </Card>
    );
}

function SortableHeader({ sortKey, children, className, sortConfig, handleSort }: { sortKey: any, children: React.ReactNode, className?: string, sortConfig: { key: string; direction: 'ascending' | 'descending' } | null, handleSort: (key: any) => void }) {
    const isSorted = sortConfig?.key === sortKey;
    return (
        <div className={cn("cursor-pointer hover:bg-muted/50 transition-colors font-bold text-[hsl(var(--table-header-fg))] text-[10px] tracking-tight flex items-center gap-2 capitalize", className)} onClick={() => handleSort(sortKey)}>
            {children}
            {isSorted && (sortConfig?.direction === 'ascending' ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />)}
        </div>
    );
};

function LeadDonationListContent() {
  const params = useParams();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const leadId = params.leadId as string;
  const firestore = useFirestore();
  const storage = useStorage();
  const { toast } = useToast();
  const { userProfile, isLoading: isProfileLoading } = useSession();
  const auth = useAuth();
  
  const leadDocRef = useMemoFirebase(() => {
    if (!firestore || !leadId) return null;
    return doc(firestore, 'leads', leadId) as DocumentReference<Lead>;
  }, [firestore, leadId]);
  const { data: lead, isLoading: isLeadLoading } = useDoc<Lead>(leadDocRef);
  
  const allDonationsCollectionRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'donations');
  }, [firestore]);
  const { data: allDonations, isLoading: areDonationsLoading } = useCollection<Donation>(allDonationsCollectionRef);

  const beneficiariesCollectionRef = useMemoFirebase(() => {
    if (!firestore || !leadId) return null;
    return collection(firestore, `leads/${leadId}/beneficiaries`);
  }, [firestore, leadId]);
  const { data: beneficiaries } = useCollection<Beneficiary>(beneficiariesCollectionRef);

  const zakatAllocatedSum = useMemo(() => {
    return (beneficiaries || []).reduce((sum, b) => {
      return sum + (b.isEligibleForZakat ? (Number(b.zakatAllocation) || 0) : 0);
    }, 0);
  }, [beneficiaries]);

  const allCampaignsCollectionRef = useMemoFirebase(() => firestore ? collection(firestore, 'campaigns') : null, [firestore]);
  const { data: allCampaigns } = useCollection<Campaign>(allCampaignsCollectionRef);

  const leadsCollectionRef = useMemoFirebase(() => firestore ? collection(firestore, 'leads') : null, [firestore]);
  const { data: allLeads } = useCollection<Lead>(leadsCollectionRef);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingDonation, setEditingDonation] = useState<Donation | null>(null);
  const [isUnlinkDialogOpen, setIsUnlinkDialogOpen] = useState(false);
  const [donationToUnlink, setDonationToUnlink] = useState<string | null>(null);
  
  const [isImageViewerOpen, setIsImageViewerOpen] = useState(false);
  const [imageToView, setImageToView] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [identityFilter, setIdentityFilter] = useState<string[]>([]);
  const [methodFilter, setMethodFilter] = useState<string[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string[]>([]);
  const [calculationFilter, setCalculationFilter] = useState<'All' | 'Included' | 'Zakat' | 'Other'>('All');
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'ascending' | 'descending' } | null>({ key: 'donationDate', direction: 'descending'});
  const [openRows, setOpenRows] = useState<Record<string, boolean>>({});
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(15);
  const [includedFilter, setIncludedFilter] = useState<string[]>([]);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkUpdating, setIsBulkUpdating] = useState(false);
  const [isManualMapOpen, setIsManualMapOpen] = useState(false);
  
  const canUpdate = userProfile?.role === 'Admin' || !!getNestedValue(userProfile, 'permissions.leads-members.donations.update', false);
  const canCreate = userProfile?.role === 'Admin' || !!getNestedValue(userProfile, 'permissions.leads-members.donations.create', false);

  const resetAllFilters = () => {
    setSearchTerm('');
    setStatusFilter([]);
    setIdentityFilter([]);
    setMethodFilter([]);
    setCategoryFilter([]);
    setCalculationFilter('All');
    setIncludedFilter([]);
    setDateRange(undefined);
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(
    searchTerm || 
    statusFilter.length > 0 || 
    identityFilter.length > 0 || 
    methodFilter.length > 0 || 
    categoryFilter.length > 0 || 
    calculationFilter !== 'All' || 
    includedFilter.length > 0 || 
    dateRange
  );

  const handleSort = (key: string) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') direction = 'descending';
    setSortConfig({ key, direction });
    setCurrentPage(1);
  };

  const handleUnlinkClick = (id: string) => {
    if (!canUpdate) return;
    setDonationToUnlink(id);
    setIsUnlinkDialogOpen(true);
  };

  const handleUnlinkConfirm = async () => {
    if (!donationToUnlink || !canUpdate || !leadId) return;
    setIsUnlinkDialogOpen(false);
    setIsSubmitting(true);
    try {
        const res = await deallocateDonationFromInitiativeAction(
            donationToUnlink,
            leadId,
            'lead',
            userProfile ? { id: userProfile.id, name: userProfile.name } : undefined
        );
        if (res.success) {
            toast({ title: 'Deallocated', description: res.message, variant: 'success' });
            setDonationToUnlink(null);
        } else {
            toast({ title: 'Deallocation Failed', description: res.message, variant: 'destructive' });
        }
    } catch (error: any) {
        toast({ title: 'Deallocation Failed', description: error.message || 'Operation failed.', variant: 'destructive' });
    } finally {
        setIsSubmitting(false);
    }
  };

  const handleBulkDeallocate = async () => {
    if (selectedIds.length === 0 || !canUpdate || !leadId) return;
    setIsBulkUpdating(true);
    setIsSubmitting(true);
    try {
        const res = await bulkDeallocateFromInitiativeAction(
            selectedIds,
            leadId,
            'lead',
            userProfile ? { id: userProfile.id, name: userProfile.name } : undefined
        );
        if (res.success) {
            toast({ title: 'Batch Deallocation Complete', description: res.message, variant: 'success' });
            setSelectedIds([]);
        } else {
            toast({ title: 'Batch Deallocation Failed', description: res.message, variant: 'destructive' });
        }
    } catch (error: any) {
        toast({ title: 'Batch Deallocation Failed', description: error.message || 'Operation failed.', variant: 'destructive' });
    } finally {
        setIsBulkUpdating(false);
        setIsSubmitting(false);
    }
  };

  const donations = useMemo(() => {
    if (!allDonations || !leadId) return [];
    return allDonations
      .filter(d => isDonationLinkedToInitiative(d, leadId, lead?.caseId, 'lead'))
      .map(d => {
        const leadLink = getDonationLinkForInitiative(d, leadId, lead?.caseId, 'lead');
        const amountForThisLead = leadLink?.amount || 0;
        const isVerified = d.status === 'Verified';

        const splits = d.typeSplit && d.typeSplit.length > 0 ? d.typeSplit : (d.type ? [{ category: d.type, amount: d.amount }] : []);
        const totalDonationAmount = d.amount || 1;
        const ratio = amountForThisLead / totalDonationAmount;
        
        let amountIncludedInGoal = 0;
        splits.forEach(s => {
            const cat = s.category || '';
            const normalized = cat.toLowerCase() === 'sadqa' || cat.toLowerCase() === 'general' ? 'sadaqah' : cat.toLowerCase();
            const isAllowed = !lead?.allowedDonationTypes || lead.allowedDonationTypes.some(t => t.toLowerCase() === normalized);
            const isForFundraising = normalized !== 'zakat' || (s as any).forFundraising !== false;
            
            if (isAllowed && isForFundraising) {
                amountIncludedInGoal += (s.amount * ratio);
            }
        });
        
        const isIncludedInFundraising = isVerified && amountIncludedInGoal > 0;

        return { ...d, amountForThisLead, isIncludedInFundraising, amountIncludedInGoal };
      });
  }, [allDonations, leadId, lead]);

  const filteredAndSortedDonations = useMemo(() => {
    if (!donations) return [];
    let items = [...donations];
    
    if (statusFilter.length > 0) items = items.filter(d => statusFilter.includes(d.status));
    
    if (identityFilter.length > 0) {
        items = items.filter(d => {
            const isLinked = !!d.donorId;
            if (identityFilter.includes('Linked') && isLinked) return true;
            if (identityFilter.includes('Unlinked') && !isLinked) return true;
            return false;
        });
    }

    if (methodFilter.length > 0) {
        items = items.filter(d => methodFilter.includes(d.donationType));
    }
    if (categoryFilter.length > 0) {
        items = items.filter(d => {
            if (d.typeSplit && d.typeSplit.length > 0) {
                return d.typeSplit.some(s => categoryFilter.includes(s.category));
            }
            return d.type ? categoryFilter.includes(d.type) : false;
        });
    }

    if (calculationFilter === 'Included') {
        items = items.filter(d => (d as any).isIncludedInFundraising);
    } else if (calculationFilter === 'Zakat') {
        items = items.filter(d => {
            if (!(d as any).isIncludedInFundraising) return false;
            const splits = d.typeSplit && d.typeSplit.length > 0 ? d.typeSplit : (d.type ? [{ category: d.type, amount: d.amount }] : []);
            return splits.some(s => s.category?.toLowerCase() === 'zakat');
        });
    } else if (calculationFilter === 'Other') {
        items = items.filter(d => {
            if (!(d as any).isIncludedInFundraising) return false;
            const splits = d.typeSplit && d.typeSplit.length > 0 ? d.typeSplit : (d.type ? [{ category: d.type, amount: d.amount }] : []);
            return splits.some(s => s.category?.toLowerCase() !== 'zakat');
        });
    }

    if (includedFilter.length > 0) {
        items = items.filter(d => {
            const isIncluded = (d as any).isIncludedInFundraising;
            if (includedFilter.includes('Included') && isIncluded) return true;
            if (includedFilter.includes('Excluded') && !isIncluded) return true;
            return false;
        });
    }

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      items = items.filter(d => 
        (d.donorName || '').toLowerCase().includes(term) || 
        (d.receiverName || '').toLowerCase().includes(term) || 
        (d.donorPhone || '').includes(term)
      );
    }
    if (dateRange?.from) {
        const from = startOfDay(dateRange.from);
        const to = dateRange.to ? endOfDay(dateRange.to) : endOfDay(dateRange.from);
        items = items.filter(d => {
            if (!d.donationDate) return false;
            try {
                const dDate = parseISO(d.donationDate);
                return dDate >= from && dDate <= to;
            } catch (e) { return false; }
        });
    }
    if (sortConfig !== null) {
      items.sort((a, b) => {
        if (sortConfig.key === 'srNo') return 0;
        const aVal = (a as any)[sortConfig.key];
        const bVal = (b as any)[sortConfig.key];
        if (typeof aVal === 'number' && typeof bVal === 'number') return sortConfig.direction === 'ascending' ? aVal - bVal : bVal - aVal;
        return sortConfig.direction === 'ascending' ? String(aVal).localeCompare(String(bVal)) : String(bVal).localeCompare(String(aVal));
      });
    }
    return items;
  }, [donations, searchTerm, statusFilter, identityFilter, methodFilter, categoryFilter, calculationFilter, includedFilter, dateRange, sortConfig]);

  const stats = useMemo(() => {
      const allData = donations || [];
      const verified = allData.filter(d => d.status === 'Verified');
      const breakdown = computeInitiativeCollectedBreakdown(
          allData,
          { id: leadId, caseId: lead?.caseId, allowedDonationTypes: lead?.allowedDonationTypes },
          'lead',
          donationCategories,
          zakatAllocatedSum
      );

      return {
          total: allData.length,
          verifiedCount: verified.length,
          pendingCount: allData.filter(d => d.status === 'Pending').length,
          unlinked: allData.filter(d => !d.donorId).length,
          online: allData.filter(d => d.donationType === 'Online Payment').length,
          cash: allData.filter(d => d.donationType === 'Cash').length,
          includedInGoal: breakdown.netGoalCollected,
          zakatIncluded: breakdown.zakatSurplus,
          otherIncluded: breakdown.otherEligible,
          zakatAllocatedToBeneficiaries: zakatAllocatedSum,
          totalAmount: breakdown.totalVerifiedLinked,
          pendingAmount: breakdown.pendingGoalCollected,
      };
  }, [donations, lead, leadId, zakatAllocatedSum]);

  const handleEdit = (donation: Donation) => {
    if (!canUpdate) return;
    setEditingDonation(donation);
    setIsFormOpen(true);
  };

  const handleViewImage = (url: string) => {
    setImageToView(url);
    setZoom(1);
    setRotation(0);
    setIsImageViewerOpen(true);
  };
  
  const handleFormSubmit = async (data: DonationFormData) => {
    if (!firestore || !storage || !userProfile || !allCampaigns || !allLeads) return;
    
    setIsFormOpen(false);
    setIsSubmitting(true);

    try {
        const processedDonationData = await prepareDonationSubmissionWithUploads({
            data,
            existingDonationId: editingDonation?.id || null,
            storage,
            allCampaigns,
            allLeads,
        });

        const result = await upsertDonationWithDonorAction(
            editingDonation?.id || null,
            processedDonationData as any,
            { id: userProfile.id, name: userProfile.name }
        );

        if (result.success) {
            toast({ title: "Success", description: result.message, variant: 'success' });
        } else {
            toast({ title: "Error", description: result.message, variant: 'destructive' });
        }
    } catch (error: any) {
        toast({ title: "Failed", description: error.message, variant: 'destructive' });
    } finally {
        setIsSubmitting(false);
        setEditingDonation(null);
    }
  };
  
  const totalPages = Math.ceil(filteredAndSortedDonations.length / itemsPerPage);
  const paginatedDonations = useMemo(() => filteredAndSortedDonations.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage), [filteredAndSortedDonations, currentPage, itemsPerPage]);

  const filteredTotalAmount = useMemo(() => {
    return filteredAndSortedDonations.reduce((sum, d) => sum + (d.amountForThisLead || 0), 0);
  }, [filteredAndSortedDonations]);

  const toggleSelectAll = (checked: boolean | string) => {
    const isChecked = checked === true;
    if (isChecked) {
        setSelectedIds(paginatedDonations.map(d => d.id));
    } else {
        setSelectedIds([]);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const handleBulkStatusChange = async (newStatus: Donation['status']) => {
    if (selectedIds.length === 0) return;
    setIsBulkUpdating(true);
    setIsSubmitting(true);
    try {
        const res = await bulkUpdateDonationStatusAction(selectedIds, newStatus);
        if (res.success) {
            toast({ title: "Bulk Update Successful", description: res.message, variant: "success" });
            setSelectedIds([]);
        } else {
            toast({ title: "Update Failed", description: res?.message || "Failed To Update Status.", variant: "destructive" });
        }
    } finally {
        setIsBulkUpdating(false);
        setIsSubmitting(false);
    }
  };

  const handleBulkMapDonors = async () => {
      if (selectedIds.length === 0 || !userProfile) return;
      setIsBulkUpdating(true);
      setIsSubmitting(true);
      try {
          const res = await bulkMapDonorsAction(selectedIds, { id: userProfile.id, name: userProfile.name });
          if (res.success) {
              toast({ title: "Auto-Mapping Complete", description: res.message, variant: "success" });
              setSelectedIds([]);
          } else {
              toast({ title: "Auto-Mapping Failed", description: res.message, variant: "destructive" });
          }
      } finally { setIsBulkUpdating(false); setIsSubmitting(false); }
  };

  const handleBulkUnmapDonors = async () => {
      if (selectedIds.length === 0 || !userProfile) return;
      setIsBulkUpdating(true);
      setIsSubmitting(true);
      try {
          const res = await bulkUnmapDonorsAction(selectedIds, { id: userProfile.id, name: userProfile.name });
          if (res.success) {
              toast({ title: "Unmapping Complete", description: res.message, variant: "success" });
              setSelectedIds([]);
          } else {
              toast({ title: "Unmapping Failed", description: res.message, variant: "destructive" });
          }
      } finally { setIsBulkUpdating(false); setIsSubmitting(false); }
  };

  const handleBulkManualMap = async (donor: any) => {
      if (selectedIds.length === 0 || !userProfile || !donor.id) return;
      setIsBulkUpdating(true);
      setIsSubmitting(true);
      try {
          const res = await bulkManualMapDonorsAction(selectedIds, donor.id, { id: userProfile.id, name: userProfile.name });
          if (res.success) {
              toast({ title: "Manual Mapping Complete", description: res.message, variant: "success" });
              setSelectedIds([]);
              setIsManualMapOpen(false);
          } else {
              toast({ title: "Manual Mapping Failed", description: res.message, variant: "destructive" });
          }
      } finally { setIsBulkUpdating(false); setIsSubmitting(false); }
  };

  const handleExport = () => {
    if (!donations || donations.length === 0) return;
    const headers = ['ID', 'Case ID', 'Donor Name', 'Donor Phone', 'Receiver Name', 'Referral', 'Total Amount', 'Donation Date', 'Status', 'Donation Type', 'Comments', 'Suggestions'];
    const rows = donations.map(d => [
        d.id,
        (d as any).caseId || lead?.caseId || d.id,
        `"${d.donorName || ''}"`,
        d.donorPhone || '',
        `"${(d.receiverName || '' )}"`,
        `"${(d.referral || '')}"`,
        d.amount || 0,
        d.donationDate || '',
        d.status || 'Pending',
        d.donationType || '',
        `"${(d.comments || '').replace(/"/g, '""')}"`,
        `"${(d.suggestions || '').replace(/"/g, '""')}"`
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `donations_lead_${leadId}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleImport = async (records: Partial<Donation>[]) => {
    if (!userProfile || !lead) return;
    setIsSubmitting(true);
    try {
        const res = await bulkImportDonationsAction(
            records, 
            { id: userProfile.id, name: userProfile.name },
            { type: 'lead', id: lead.id, name: lead.name }
        );
        if (res && res.success) toast({ title: 'Import Complete', description: res.message, variant: 'success' });
        else toast({ title: 'Import Failed', description: res?.message || "Import Failed.", variant: 'destructive' });
    } finally {
        setIsSubmitting(false);
    }
  };

  const isLoading = isLeadLoading || areDonationsLoading || isProfileLoading || isSubmitting;
  
  if (isLoading && !lead) return <BrandedLoader />;
  if (!lead) return <div className="p-8 text-center text-primary font-bold"><p>Lead Found.</p><Button asChild variant="outline" className="mt-4 border-primary/20 text-primary"><Link href="/leads-members"><ArrowLeft className="mr-2"/>Back</Link></Button></div>;

  return (
    <main className="container mx-auto p-4 md:p-8 space-y-6 text-primary font-normal relative overflow-hidden">
        {isSubmitting && <BrandedLoader message="Processing Appeal Action..." />}
        <div className="mb-4"><Button variant="outline" asChild className="font-bold border-primary/10 text-primary transition-transform active:scale-95 text-primary"><Link href="/leads-members"><ArrowLeft className="mr-2 h-4 w-4" /> Back To Leads</Link></Button></div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <h1 className="text-3xl font-bold tracking-tight text-primary">{lead.name}</h1>
            <div className="flex items-center gap-2 flex-wrap">
                {lead.caseId && <Badge variant="secondary" className="text-[10px] font-mono font-bold bg-primary/10 text-primary border-primary/20">Case ID: {lead.caseId}</Badge>}
            </div>
        </div>
        
        <div className="border-b border-primary/10 mb-4">
            <ScrollArea className="w-full whitespace-nowrap">
                <div className="flex w-max space-x-2 pb-2">
                    <Link href={`/leads-members/${leadId}/summary`} className={cn("inline-flex items-center justify-center whitespace-nowrap rounded-md px-4 py-2 text-sm font-bold transition-all duration-200", pathname.endsWith('/summary') ? "bg-primary text-white shadow-md" : "text-muted-foreground font-bold hover:bg-primary/10 hover:text-primary")}>Summary</Link>
                    <Link href={`/leads-members/${leadId}`} className={cn("inline-flex items-center justify-center whitespace-nowrap rounded-md px-4 py-2 text-sm font-bold transition-all duration-200", pathname === `/leads-members/${leadId}` ? "bg-primary text-white shadow-md" : "text-muted-foreground font-bold hover:bg-primary/10 hover:text-primary")}>Item List</Link>
                    <Link href={`/leads-members/${leadId}/beneficiaries`} className={cn("inline-flex items-center justify-center whitespace-nowrap rounded-md px-4 py-2 text-sm font-bold transition-all duration-200", pathname.startsWith(`/leads-members/${leadId}/beneficiaries`) ? "bg-primary text-white shadow-md" : "text-muted-foreground font-bold hover:bg-primary/10 hover:text-primary")}>Beneficiary List</Link>
                    <Link href={`/leads-members/${leadId}/donations`} className={cn("inline-flex items-center justify-center whitespace-nowrap rounded-md px-4 py-2 text-sm font-bold transition-all duration-200", pathname.startsWith(`/leads-members/${leadId}/donations`) ? "bg-primary text-white shadow-md" : "text-muted-foreground font-bold hover:bg-primary/10 hover:text-primary")}>Donations</Link>
                    <Link href={`/leads-members/${leadId}/audit`} className={cn("inline-flex items-center justify-center whitespace-nowrap rounded-md px-4 py-2 text-sm font-bold transition-all duration-200", pathname.endsWith('/audit') ? "bg-primary text-white shadow-md" : "text-muted-foreground font-bold hover:bg-primary/10 hover:text-primary")}>Audit Trail</Link>
                </div>
                <ScrollBar orientation="horizontal" />
            </ScrollArea>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <StatCard 
                title="Lead Target" 
                count={(lead?.targetAmount || 0).toLocaleString('en-IN')} 
                description="Organization Goal" 
                icon={Flag} 
                delay="0ms" 
                isCurrency 
                colorClass="bg-primary/5 border-primary/20"
            />
            <StatCard 
                title="Total Collected" 
                count={stats.totalAmount.toLocaleString('en-IN')} 
                description="All Confirmed Funds" 
                icon={Trophy} 
                delay="50ms" 
                isCurrency 
                colorClass="bg-amber-50 border-amber-200"
                onClick={() => setStatusFilter(['Verified'])}
            />
            <StatCard 
                title="Achievement" 
                count={`${(lead?.targetAmount && lead.targetAmount > 0) ? ((stats.includedInGoal / lead.targetAmount) * 100).toFixed(1) : '0.0'}%`} 
                description="Goal Fundraising Progress" 
                icon={TrendingUp} 
                delay="100ms" 
                colorClass="bg-indigo-50 border-indigo-200"
            />
        </div>

        {(lead?.targetAmount || 0) > 0 && (
            <Card className="border-primary/10 bg-white shadow-sm mb-4">
                <CardContent className="p-4 sm:p-5">
                    <CauseProgressBar
                        targetAmount={lead?.targetAmount || 0}
                        collectedAmount={stats.includedInGoal}
                        pendingAmount={stats.pendingAmount}
                        size="lg"
                        showDetails={true}
                    />
                </CardContent>
            </Card>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <StatCard 
                title="Raised For Goal" 
                count={stats.includedInGoal.toLocaleString('en-IN')} 
                description="Included In Fundraising" 
                icon={Target} 
                delay="150ms" 
                isCurrency 
                colorClass="bg-green-50 border-green-200"
                onClick={() => setIncludedFilter(['Included'])}
            />
            <StatCard 
                title="Zakat Allocated" 
                count={stats.zakatIncluded.toLocaleString('en-IN')} 
                description="Zakat Portion Linked" 
                icon={DatabaseZap} 
                delay="200ms" 
                isCurrency 
                colorClass="bg-blue-50 border-blue-200"
                onClick={() => setCategoryFilter(['Zakat'])}
            />
            <StatCard 
                title="Remaining (Goal)" 
                count={stats.otherIncluded.toLocaleString('en-IN')} 
                description="Non-Zakat Funds" 
                icon={IndianRupee} 
                delay="250ms" 
                isCurrency
                onClick={() => setCategoryFilter(donationCategories.filter(c => c !== 'Zakat'))}
            />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-4">
            <StatCard 
                title="Total" 
                count={stats.total} 
                description="All Records Logged" 
                icon={Users} 
                delay="300ms" 
                onClick={() => { setStatusFilter([]); setIdentityFilter([]); setMethodFilter([]); setCategoryFilter([]); setIncludedFilter([]); setSearchTerm(''); }}
            />
            <StatCard 
                title="Verified" 
                count={stats.verifiedCount} 
                description="Finalized Records" 
                icon={CheckCircle2} 
                delay="350ms" 
                onClick={() => setStatusFilter(['Verified'])}
            />
            <StatCard 
                title="Pending" 
                count={stats.pendingCount} 
                description="Awaiting Review" 
                icon={Hourglass} 
                delay="400ms" 
                onClick={() => setStatusFilter(['Pending'])}
            />
            <StatCard 
                title="Unlinked" 
                count={stats.unlinked} 
                description="Needs Profile Mapping" 
                icon={AlertCircle} 
                delay="450ms" 
                colorClass={stats.unlinked > 0 ? "bg-amber-50 border-amber-200" : ""} 
                onClick={() => setIdentityFilter(['Unlinked'])}
            />
            <StatCard 
                title="Online Pay" 
                count={stats.online} 
                description="Digital Transfers" 
                icon={Smartphone} 
                delay="500ms" 
                onClick={() => setMethodFilter(['Online Payment'])}
            />
            <StatCard 
                title="Cash" 
                count={stats.cash} 
                description="Physical Collections" 
                icon={Wallet} 
                delay="550ms" 
                onClick={() => setMethodFilter(['Cash'])}
            />
        </div>

        {selectedIds.length > 0 && (
            <div className="sticky top-[73px] z-40 animate-fade-in-up w-full">
                <div className="flex items-center justify-start gap-4 px-4 py-2 bg-primary/5 border border-primary/20 backdrop-blur-md rounded-xl shadow-sm mb-4">
                    <div className="flex items-center gap-2 pr-4 border-r border-primary/10">
                        <CheckSquare className="h-4 w-4 text-primary" />
                        <span className="text-xs font-bold tracking-tight whitespace-nowrap text-primary">{selectedIds.length} Selected</span>
                    </div>
                    
                    <div className="flex items-center gap-1">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="sm" className="text-primary hover:bg-primary/10 font-bold h-8 text-xs px-3" disabled={isBulkUpdating}>
                                    Change Status
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-56 rounded-xl shadow-dropdown border-primary/10">
                                <DropdownMenuItem onClick={() => handleBulkStatusChange('Verified')} className="font-normal text-primary">Set To Verified</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleBulkStatusChange('Pending')} className="font-normal">Set To Pending</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleBulkStatusChange('Canceled')} className="font-normal text-destructive">Set To Canceled</DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={handleBulkMapDonors} className="font-bold text-primary">
                                    <RefreshCw className="mr-2 h-4 w-4 opacity-60" /> Auto-Map Identities
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setIsManualMapOpen(true)} className="font-bold text-primary">
                                    <Users className="mr-2 h-4 w-4 opacity-60" /> Manually Map to Donor
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={handleBulkUnmapDonors} className="font-bold text-destructive">
                                    <XCircle className="mr-2 h-4 w-4" /> Unmap from Donor
                                </DropdownMenuItem>
                                {canUpdate && (
                                    <DropdownMenuItem onClick={handleBulkDeallocate} className="font-bold text-amber-700">
                                        <XCircle className="mr-2 h-4 w-4" /> Deallocate from Lead
                                    </DropdownMenuItem>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>

                    <div className="ml-auto">
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-primary/40 hover:text-primary rounded-full" onClick={() => setSelectedIds([])}>
                            <X className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
            </div>
        )}

        <Card className="animate-fade-in-zoom border-primary/10 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-primary/5 border-b p-4 sm:p-6">
                <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                    <div className="space-y-1.5">
                        <CardTitle className="text-xl font-bold tracking-tight text-primary">Donation List ({filteredAndSortedDonations.length})</CardTitle>
                        <CardDescription className="font-normal text-primary/70">Verified Contribution Logs For This Individual Case.</CardDescription>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button variant="outline" size="sm" onClick={handleExport} className="font-bold border-primary/20 text-primary active:scale-95 transition-transform"><Download className="mr-2 h-4 w-4"/> Export CSV</Button>
                        <Button variant="outline" size="sm" onClick={() => setIsImportOpen(true)} className="font-bold border-primary/20 text-primary active:scale-95 transition-transform"><UploadCloud className="mr-2 h-4 w-4"/> Import Data</Button>
                        {canUpdate && <Button variant="outline" onClick={() => setIsSearchOpen(true)} className="font-bold border-primary/20 text-primary active:scale-95 transition-transform"><LinkIcon className="mr-2 h-4 w-4"/> Select From Master</Button>}
                        {canCreate && <Button onClick={() => { setEditingDonation(null); setIsFormOpen(true); }} className="font-bold shadow-md active:scale-95 transition-transform rounded-[12px]"><PlusCircle className="mr-2 h-4 w-4"/> Add Record</Button>}
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-4">
                    <div className="flex items-center gap-1.5 shrink-0">
                        <div className="relative w-[180px] sm:w-[220px]">
                            <Input 
                                placeholder="Search Donor..." 
                                value={searchTerm} 
                                onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }} 
                                onKeyDown={(e) => { if (e.key === 'Enter') setCurrentPage(1); }}
                                className="pl-8 pr-7 h-9 text-xs font-normal bg-white rounded-xl border-primary/20" 
                            />
                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-primary opacity-40" />
                            {searchTerm && (
                                <button onClick={() => setSearchTerm('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary p-0.5">
                                    <X className="h-3 w-3" />
                                </button>
                            )}
                        </div>
                        <Button 
                            type="button" 
                            onClick={() => setCurrentPage(1)} 
                            size="sm" 
                            className="h-9 px-3 bg-primary hover:bg-primary/90 text-white font-bold rounded-xl text-xs shadow-sm flex items-center gap-1"
                        >
                            <Search className="h-3 w-3" />
                            Search
                        </Button>
                        {hasActiveFilters && (
                            <Button
                                type="button"
                                onClick={resetAllFilters}
                                variant="outline"
                                size="sm"
                                className="h-9 px-3 border-destructive/20 text-destructive hover:bg-destructive/10 font-bold rounded-xl text-xs flex items-center gap-1 bg-white"
                                title="Reset All Filters"
                            >
                                <RotateCw className="h-3 w-3" />
                                Clear Filters
                            </Button>
                        )}
                    </div>
                    
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button variant="outline" className={cn("w-[220px] shrink-0 justify-start h-9 text-xs border-primary/10 text-primary font-bold rounded-[10px] bg-white transition-all hover:border-primary/30", !dateRange && "text-muted-foreground")}>
                                <CalendarIcon className="mr-2 h-3 w-3 opacity-40" />
                                {dateRange?.from ? (dateRange.to ? <>{format(dateRange.from, "LLL dd")} - {format(dateRange.to, "LLL dd")}</> : format(dateRange.from, "LLL dd, y")) : "Select Date Range"}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                            <Calendar initialFocus mode="range" selected={dateRange} onSelect={(d) => { setDateRange(d); setCurrentPage(1); }} numberOfMonths={2} />
                        </PopoverContent>
                    </Popover>
                    {dateRange && <Button variant="ghost" size="icon" className="h-9 w-9 text-primary/40 hover:text-primary shrink-0" onClick={() => { setDateRange(undefined); setCurrentPage(1); }}><X className="h-4 w-4"/></Button>}

                    <MultiSelectFilter 
                        title="Status" 
                        options={['Verified', 'Pending', 'Canceled']} 
                        selected={statusFilter} 
                        onChange={setStatusFilter} 
                    />
                    
                    <MultiSelectFilter 
                        title="Identity" 
                        options={['Linked', 'Unlinked']} 
                        selected={identityFilter} 
                        onChange={setIdentityFilter} 
                    />

                    <MultiSelectFilter 
                        title="Method" 
                        options={['Online Payment', 'Cash', 'Check', 'Other']} 
                        selected={methodFilter} 
                        onChange={setMethodFilter} 
                    />

                    <MultiSelectFilter 
                        title="Fundraising" 
                        options={['Included', 'Excluded']} 
                        selected={includedFilter} 
                        onChange={setIncludedFilter} 
                    />

                    <MultiSelectFilter 
                        title="Category" 
                        options={donationCategories} 
                        selected={categoryFilter} 
                        onChange={setCategoryFilter} 
                    />
                </div>
            </CardHeader>
            <CardContent className="p-0">
                <ScrollArea className="w-full">
                    <div className={cn("bg-[hsl(var(--table-header-bg))] border-b border-primary/10 text-[11px] font-bold text-[hsl(var(--table-header-fg))] tracking-tight", donationGridClass)}>
                        <div className="flex justify-center">
                            <Checkbox 
                                checked={paginatedDonations.length > 0 && selectedIds.length === paginatedDonations.length}
                                onCheckedChange={toggleSelectAll}
                                className="border-primary/40 data-[state=checked]:bg-primary"
                            />
                        </div>
                        <SortableHeader sortKey="srNo" className="w-[60px]" sortConfig={sortConfig} handleSort={handleSort}>#</SortableHeader>
                        <SortableHeader sortKey="donorName" sortConfig={sortConfig} handleSort={handleSort}>Donor</SortableHeader>
                        <SortableHeader sortKey="amountForThisLead" className="text-right" sortConfig={sortConfig} handleSort={handleSort}><Calculator className="mr-1 h-3 w-3 opacity-40"/> Amount</SortableHeader>
                        <SortableHeader sortKey="donationDate" sortConfig={sortConfig} handleSort={handleSort}>Date</SortableHeader>
                        <div className="font-bold text-[hsl(var(--table-header-fg))] text-[10px] tracking-tight">Method</div>
                        <div className="font-bold text-[hsl(var(--table-header-fg))] text-[10px] tracking-tight">Category</div>
                        <div className="font-bold text-[hsl(var(--table-header-fg))] text-[10px] tracking-tight">Status</div>
                        <div className="font-bold text-[hsl(var(--table-header-fg))] text-[10px] tracking-tight text-center">Initiative</div>
                        <div className="text-right pr-4 font-bold text-[hsl(var(--table-header-fg))] text-[10px] tracking-tight">Actions</div>
                    </div>
                    <div className="w-full max-h-[70vh]">
                        {filteredAndSortedDonations.length === 0 ? (
                            <div className="py-12 text-center space-y-3 px-4">
                                <div className="w-12 h-12 rounded-full bg-primary/5 text-primary flex items-center justify-center mx-auto">
                                    <Search className="h-6 w-6 opacity-40" />
                                </div>
                                <div className="space-y-1">
                                    <h3 className="text-sm font-bold text-primary">No Matching Donations Found</h3>
                                    <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                                        No lead donation records match your search term or active filters.
                                    </p>
                                </div>
                                {hasActiveFilters && (
                                    <Button onClick={resetAllFilters} variant="outline" size="sm" className="font-bold border-primary/20 text-primary rounded-xl h-9 px-4 bg-white shadow-sm text-xs">
                                        <RotateCw className="h-3.5 w-3.5 mr-1.5" /> Reset All Filters
                                    </Button>
                                )}
                            </div>
                        ) : (
                            <>
                                {paginatedDonations.map((donation, index) => {
                            const isOpen = openRows[donation.id] || false;
                            const isSelected = selectedIds.includes(donation.id);
                            return (
                                <React.Fragment key={donation.id}>
                                    <div className={cn("hover:bg-[hsl(var(--table-row-hover))] transition-colors cursor-pointer border-b border-primary/10 bg-white items-center", donationGridClass)} onClick={() => setOpenRows(prev => ({...prev, [donation.id]: !prev[donation.id]}))}>
                                        <div className="flex justify-center" onClick={(e) => e.stopPropagation()}>
                                            <Checkbox 
                                                checked={isSelected}
                                                onCheckedChange={() => toggleSelect(donation.id)}
                                                className="border-primary/40 data-[state=checked]:bg-primary"
                                            />
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Button variant="ghost" size="icon" className="h-8 w-8 text-primary" disabled={!donation.transactions || donation.transactions.length === 0}>{isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</Button>
                                            <span className="font-mono text-xs opacity-60">{(currentPage - 1) * itemsPerPage + index + 1}</span>
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <div className="font-bold text-sm text-primary truncate">{donation.donorName}</div>
                                                {!donation.donorId && <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
                                            </div>
                                            <div className="text-[10px] text-muted-foreground font-mono">{donation.donorPhone}</div>
                                        </div>
                                        <div className="text-right font-bold font-mono text-primary text-sm flex items-center justify-end gap-1">
                                            {donation.isIncludedInFundraising && <Calculator className="h-3 w-3 text-green-600 opacity-60" />}
                                            ₹{donation.amountForThisLead.toFixed(2)}
                                        </div>
                                        <div className="text-xs font-normal text-primary/80 text-center">{donation.donationDate}</div>
                                        <div className="text-center"><Badge variant="secondary" className="text-[9px] font-bold">{donation.donationType}</Badge></div>
                                        <div className="flex flex-wrap justify-center gap-1 overflow-hidden">
                                            {(donation.typeSplit && donation.typeSplit.length > 0) ? (
                                                donation.typeSplit.map(s => (
                                                    <Badge key={s.category} variant="outline" className="text-[8px] px-1 py-0 border-primary/20 text-primary/70">{s.category}</Badge>
                                                ))
                                            ) : (
                                                <Badge variant="outline" className="text-[8px] px-1 py-0 border-primary/20 text-primary/70">{donation.type || 'N/A'}</Badge>
                                            )}
                                        </div>
                                        <div className="text-center">
                                            <Badge variant={donation.status === 'Verified' ? 'eligible' : donation.status === 'Canceled' ? 'destructive' : 'secondary'} className="text-[9px] font-bold">
                                                {donation.status}
                                            </Badge>
                                        </div>
                                        <div className="truncate text-[10px] font-normal text-muted-foreground text-center">{lead.name}</div>
                                        <div className="text-right pr-4" onClick={e => e.stopPropagation()}>
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 text-primary transition-transform active:scale-90"><MoreHorizontal className="h-4 w-4"/></Button></DropdownMenuTrigger>
                                                <DropdownMenuContent align="end" className="rounded-[12px] border-primary/10 shadow-dropdown">
                                                    <DropdownMenuItem onClick={() => router.push(`/leads-members/${leadId}/donations/${donation.id}`)} className="text-primary font-normal cursor-pointer"><Eye className="mr-2 h-4 w-4 opacity-60" /> Details</DropdownMenuItem>
                                                    {canUpdate && <DropdownMenuItem onClick={() => handleEdit(donation)} className="text-primary font-normal"><Edit className="mr-2 h-4 w-4 opacity-60" /> Edit Record</DropdownMenuItem>}
                                                    {canUpdate && <DropdownMenuItem onClick={() => handleUnlinkClick(donation.id)} className="text-destructive font-normal"><Link2Off className="mr-2 h-4 w-4 opacity-60" /> Unlink From Project</DropdownMenuItem>}
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </div>
                                    </div>
                                    {isOpen && (
                                        <div className="bg-primary/[0.01] border-b border-primary/10 p-4 animate-fade-in-up">
                                            <div className="max-w-4xl mx-auto space-y-4">
                                                <h4 className="text-[10px] font-bold text-primary capitalize tracking-widest flex items-center gap-2"><IndianRupee className="h-3.5 w-3.5"/> Linked Transactions</h4>
                                                <div className="border border-primary/10 rounded-xl bg-white shadow-sm overflow-hidden">
                                                    <ScrollArea className="w-full">
                                                        <Table>
                                                            <TableHeader className="bg-primary/5">
                                                                <TableRow>
                                                                    <TableHead className="text-[9px] font-bold text-primary tracking-tight capitalize">Value (₹)</TableHead>
                                                                    <TableHead className="text-[9px] font-bold text-primary tracking-tight capitalize">Reference</TableHead>
                                                                    <TableHead className="text-right text-[9px] font-bold text-primary tracking-tight pr-6 capitalize">Proof</TableHead>
                                                                </TableRow>
                                                            </TableHeader>
                                                            <TableBody>
                                                                {(donation.transactions || []).map((tx) => (
                                                                    <TableRow key={tx.id} className="hover:bg-primary/[0.02]">
                                                                        <TableCell className="font-bold font-mono text-sm text-primary">₹{tx.amount.toFixed(2)}</TableCell>
                                                                        <TableCell className="font-mono text-xs opacity-70 text-primary">{tx.transactionId || 'N/A'}</TableCell>
                                                                        <TableCell className="text-right pr-6">{tx.screenshotUrl ? (<Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); handleViewImage(tx.screenshotUrl!); }} className="font-bold text-[10px] h-7 border-primary/20 text-primary hover:bg-primary/5 transition-transform active:scale-95 shadow-none"><ImageIcon className="mr-1 h-3 w-3" /> View Artifact</Button>) : <span className="text-muted-foreground text-[10px] capitalize opacity-40">None</span>}</TableCell>
                                                                    </TableRow>
                                                                ))}
                                                            </TableBody>
                                                        </Table>
                                                        <ScrollBar orientation="horizontal" />
                                                    </ScrollArea>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </React.Fragment>
                            );
                        })}
                        {filteredAndSortedDonations.length > 0 && (
                            <div className={cn("bg-primary/5 border-t border-primary/20 font-bold py-3", donationGridClass)}>
                                <div />
                                <div />
                                <div className="text-right">Page Total:</div>
                                <div className="text-right font-mono text-primary text-sm pr-1">₹{paginatedDonations.reduce((sum, d) => sum + d.amountForThisLead, 0).toLocaleString('en-IN')}</div>
                                <div className="col-span-6" />
                                <div className="text-right pr-4 text-[10px] text-muted-foreground">Filtered Total: ₹{filteredTotalAmount.toLocaleString('en-IN')}</div>
                            </div>
                        )}
                            </>
                        )}
                    </div>
                    <ScrollBar orientation="horizontal" />
                    <ScrollBar orientation="vertical" />
                </ScrollArea>
            </CardContent>
            {totalPages > 1 && (
                <CardFooter className="flex items-center justify-between border-t bg-primary/5 px-4 py-4">
                    <p className="text-[10px] font-bold text-muted-foreground">Page {currentPage} Of {totalPages}</p>
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="font-bold border-primary/20 h-8 text-primary transition-transform active:scale-95">Previous</Button>
                        <Button variant="outline" size="sm" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="font-bold border-primary/20 h-8 text-primary transition-transform active:scale-95">Next</Button>
                    </div>
                </CardFooter>
            )}
        </Card>

        <Dialog open={isFormOpen} onOpenChange={(open) => { setIsFormOpen(open); if(!open) setEditingDonation(null); }}>
            <DialogContent className="max-w-2xl h-[90vh] flex flex-col p-0 overflow-hidden rounded-[16px] border-primary/10">
                <DialogHeader className="p-6 bg-primary/5 border-b shrink-0">
                    <DialogTitle className="text-xl font-bold text-primary tracking-tight">
                        {editingDonation ? 'Modify Donation Profile' : 'Donation Details To Be Add'}
                    </DialogTitle>
                </DialogHeader>
                <div className="flex-1 min-h-0 relative overflow-hidden flex flex-col">
                    <DonationForm 
                        donation={editingDonation} 
                        onSubmit={handleFormSubmit} 
                        onCancel={() => setIsFormOpen(false)} 
                        leads={allLeads || []} 
                        campaigns={allCampaigns || []} 
                        defaultLinkId={`lead_${leadId}`} 
                    />
                </div>
            </DialogContent>
        </Dialog>

        <DonationImportDialog open={isImportOpen} onOpenChange={setIsImportOpen} onImport={handleImport} />

        {lead && (
            <DonationSearchDialog 
                open={isSearchOpen} 
                onOpenChange={setIsSearchOpen} 
                targetId={leadId} 
                targetName={lead.name} 
                targetType="lead" 
                allowedTypes={lead.allowedDonationTypes || [...donationCategories]} 
            />
        )}

        <AlertDialog open={isUnlinkDialogOpen} onOpenChange={setIsUnlinkDialogOpen}>
            <AlertDialogContent className="rounded-[16px] border-primary/10 shadow-dropdown"><AlertDialogHeader><AlertDialogTitle className="font-bold text-destructive">Unlink From Project?</AlertDialogTitle><AlertDialogDescription className="font-normal text-primary/70">Detach This Record From The Current Lead Initiative? The Master Record Will Remain Verified.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="font-bold border-primary/10 text-primary">Cancel</AlertDialogCancel><AlertDialogAction onClick={handleUnlinkConfirm} className="bg-destructive text-white font-bold hover:bg-destructive/90 rounded-[12px] transition-transform active:scale-95 shadow-md">Confirm Unlink</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
        </AlertDialog>

        <DonorSearchDialog 
            open={isManualMapOpen} 
            onOpenChange={setIsManualMapOpen} 
            onSelectDonor={handleBulkManualMap} 
        />

        <Dialog open={isImageViewerOpen} onOpenChange={setIsImageViewerOpen}>
          <DialogContent className="max-w-4xl max-h-[95vh] flex flex-col p-0 rounded-[12px] border-primary/10 overflow-hidden shadow-2xl animate-fade-in-zoom">
              <DialogHeader className="px-6 py-4 bg-primary/5 border-b">
                  <DialogTitle className="text-xl font-bold text-primary tracking-tight capitalize tracking-widest">Transaction Artifact Viewer</DialogTitle>
              </DialogHeader>
              <ScrollArea className="flex-1 bg-secondary/20">
                  <div className="relative min-h-[70vh] w-full flex items-center justify-center p-4">
                      {imageToView && (
                          <Image src={getImageSrc(imageToView)} alt="Evidence Document" fill sizes="100vw" className="object-contain transition-transform origin-center" style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }} unoptimized />
                      )}
                  </div>
                  <ScrollBar orientation="horizontal" />
                  <ScrollBar orientation="vertical" />
              </ScrollArea>
              <DialogFooter className="sm:justify-center pt-4 flex-wrap gap-2 px-6 py-4 border-t bg-white flex">
                  <Button variant="secondary" size="sm" onClick={() => setZoom(z => Math.min(z * 1.2, 5))} className="font-bold text-[10px] border-primary/10 text-primary transition-transform active:scale-95"><ZoomIn className="mr-1 h-4 w-4"/> Zoom In</Button>
                  <Button variant="secondary" size="sm" onClick={() => setZoom(z => Math.max(z / 1.2, 0.5)) } className="font-bold text-[10px] border-primary/10 text-primary transition-transform active:scale-95"><ZoomOut className="mr-1 h-4 w-4"/> Zoom Out</Button>
                  <Button variant="secondary" size="sm" onClick={() => setRotation(r => r + 90)} className="font-bold text-[10px] border-primary/10 text-primary transition-transform active:scale-95"><RotateCw className="mr-1 h-4 w-4"/> Rotate</Button>
                  <Button variant="secondary" size="sm" onClick={() => { setZoom(1); setRotation(0); }} className="font-bold text-[10px] border-primary/10 text-primary transition-transform active:scale-95"><RefreshCw className="mr-1 h-4 w-4"/> Reset</Button>
              </DialogFooter>
          </DialogContent>
        </Dialog>
    </main>
  );
}

export default function DonationsPage() {
    return (
        <Suspense fallback={<BrandedLoader message="Syncing Lead Donations..." />}>
            <LeadDonationListContent />
        </Suspense>
    );
}
