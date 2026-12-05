'use client';

import React, { useState, useMemo, useEffect, Suspense, useCallback } from 'react';
import { useParams, useRouter, usePathname, useSearchParams } from 'next/navigation';
import { 
    useFirestore, 
    useStorage, 
    useMemoFirebase, 
    useCollection, 
    useDoc, 
    collection, 
    doc, 
    serverTimestamp, 
    updateDoc,
    deleteDoc,
    type DocumentReference 
} from '@/firebase';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import type { Beneficiary, Campaign } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { useSession } from '@/hooks/use-session';
import Resizer from 'react-image-file-resizer';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { 
    ArrowLeft, 
    PlusCircle, 
    Search,
    CopyPlus,
    MoreHorizontal, 
    ChevronDown, 
    Loader2, 
    Trash2, 
    Edit, 
    Eye, 
    Hourglass, 
    CheckCircle2, 
    ChevronsUpDown, 
    Coins, 
    XCircle, 
    Filter, 
    Check, 
    UploadCloud, 
    Download, 
    Users, 
    X, 
    Info, 
    CheckSquare, 
    ClipboardCheck,
    CalendarIcon
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator
} from '@/components/ui/dropdown-menu';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { BeneficiaryForm, type BeneficiaryFormData } from '@/components/beneficiary-form';
import { BeneficiarySearchDialog } from '@/components/beneficiary-search-dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { cn, getNestedValue } from '@/lib/utils';
import { updateMasterBeneficiaryAction, bulkImportBeneficiariesAction, bulkUpdateInitiativeBeneficiaryStatusAction, bulkUpdateBeneficiaryVettingAction, bulkUpdateMasterZakatAction, upsertInitiativeBeneficiaryAction } from '@/app/beneficiaries/actions';
import { syncInitiativeTotalsByIdAction } from '@/app/donations/actions';
import { recalculateCampaignGoalAction } from '@/app/campaign-members/actions';
import { BrandedLoader } from '@/components/branded-loader';
import { SectionLoader } from '@/components/section-loader';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { BeneficiaryImportDialog } from '@/components/beneficiary-import-dialog';
import { DateRange } from "react-day-picker";
import { Calendar } from "@/components/ui/calendar";
import { format, parseISO, startOfDay, endOfDay } from 'date-fns';

function MultiSelectFilter({ title, options, selected, onChange }: { title: string, options: string[], selected: string[], onChange: (val: string[]) => void }) {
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

const gridClass = "grid grid-cols-[40px_40px_50px_200px_120px_140px_140px_100px_120px_120px_150px_60px] items-center gap-4 px-4 py-3 min-w-[1300px]";

function StatCard({ title, count, description, icon: Icon, colorClass, delay, onClick, isCurrency }: { title: string, count: number | string, description: string, icon: any, colorClass?: string, delay: string, onClick?: () => void, isCurrency?: boolean }) {
    return (
        <Card 
            onClick={onClick}
            className={cn(
                "flex flex-col p-4 bg-white border-primary/10 shadow-sm animate-fade-in-up transition-all hover:shadow-md", 
                onClick && "cursor-pointer hover:-translate-y-1 active:scale-95",
                colorClass
            )} 
            style={{ animationDelay: delay, animationFillMode: 'backwards' }}
        >
            <div className="flex justify-between items-start mb-2">
                <div className="space-y-0.5">
                    <p className="text-[10px] font-bold text-muted-foreground tracking-tight capitalize">{title}</p>
                    <p className="text-2xl font-black text-primary tracking-tight">{count}</p>
                </div>
                <div className="p-2 rounded-lg bg-primary/5 text-primary">
                    <Icon className="h-5 w-5" />
                </div>
            </div>
            <p className="text-[9px] font-medium text-muted-foreground mt-auto">{description}</p>
        </Card>
    );
}

function BeneficiaryListContent() {
  const params = useParams();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const campaignId = typeof params?.campaignId === "string" ? params.campaignId : "";
  const firestore = useFirestore();
  const storage = useStorage();
  const { toast } = useToast();
  const { userProfile, isLoading: isProfileLoading } = useSession();
  
  const campaignDocRef = useMemoFirebase(() => (firestore && campaignId) ? doc(firestore, 'campaigns', campaignId) as DocumentReference<Campaign> : null, [firestore, campaignId]);
  const { data: campaign, isLoading: isCampaignLoading } = useDoc<Campaign>(campaignDocRef);
  const beneficiariesCollectionRef = useMemoFirebase(() => (firestore && campaignId) ? collection(firestore, 'campaigns', campaignId, 'beneficiaries') : null, [firestore, campaignId]);
  const { data: beneficiaries, isLoading: areBeneficiariesLoading } = useCollection<Beneficiary>(beneficiariesCollectionRef);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [zakatFilter, setZakatFilter] = useState<string[]>([]);
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [selectedReferrals, setSelectedReferrals] = useState<string[]>([]);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [editingBeneficiary, setEditingBeneficiary] = useState<Beneficiary | null>(null);
  
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkUpdating, setIsBulkUpdating] = useState(false);

  const [currentPages, setCurrentPages] = useState<Record<string, number>>({});
  const itemsPerPage = 15;

  const canUpdate = userProfile?.role === 'Admin' || !!getNestedValue(userProfile, 'permissions.campaigns.beneficiaries.update', false);

  const toggleReferral = useCallback((referral: string) => {
    setSelectedReferrals(prev => 
        prev.includes(referral) ? prev.filter(r => r !== referral) : [...prev, referral]
    );
    setCurrentPages({});
  }, []);

  const isRation = campaign?.category === 'Ration';
  const itemGivenLabel = isRation ? 'Kits Given' : 'Assistance Given';
  const itemPendingLabel = isRation ? 'Pending Kits' : 'Pending Support';

  const availableCategories = useMemo(() => {
    if (!campaign?.itemCategories) return [];
    return campaign.itemCategories.filter(c => c.name !== 'Item Price List');
  }, [campaign]);

  const uniqueReferrals = useMemo(() => {
    if (!beneficiaries) return [];
    const sources = new Set<string>();
    beneficiaries.forEach(b => {
        if (b.referralBy?.trim()) sources.add(b.referralBy.trim());
    });
    return Array.from(sources).sort();
  }, [beneficiaries]);

  const filteredBeneficiaries = useMemo(() => {
    if (!beneficiaries) return [];
    return beneficiaries.filter(b => {
        const matchesSearch = (b.name?.toLowerCase().includes(searchTerm.toLowerCase()) || b.phone?.includes(searchTerm) || b.address?.toLowerCase().includes(searchTerm.toLowerCase()));
        const matchesStatus = statusFilter.length === 0 || statusFilter.includes(b.status || 'Pending');
        const matchesZakat = zakatFilter.length === 0 || (zakatFilter.includes('Eligible') ? b.isEligibleForZakat : !b.isEligibleForZakat);
        const matchesReferral = selectedReferrals.length === 0 || (b.referralBy && selectedReferrals.includes(b.referralBy.trim()));
        
        let matchesDate = true;
        if (dateRange?.from) {
            const from = startOfDay(dateRange.from);
            const to = dateRange.to ? endOfDay(dateRange.to) : endOfDay(dateRange.from);
            if (!b.addedDate) matchesDate = false;
            else {
                try {
                    const bDate = parseISO(b.addedDate);
                    matchesDate = bDate >= from && bDate <= to;
                } catch(e) { matchesDate = false; }
            }
        }

        return matchesSearch && matchesStatus && matchesZakat && matchesDate && matchesReferral;
    });
  }, [beneficiaries, searchTerm, statusFilter, zakatFilter, dateRange, selectedReferrals]);

  const stats = useMemo(() => {
      const allData = beneficiaries || [];
      return {
          total: allData.length,
          pending: allData.filter(b => b.status === 'Pending').length,
          verified: allData.filter(b => b.verificationStatus === 'Verified').length,
          given: allData.filter(b => b.status === 'Given').length,
          hold: allData.filter(b => b.verificationStatus === 'Hold').length,
          needDetails: allData.filter(b => b.verificationStatus === 'Need More Details').length,
          totalAmount: allData.reduce((sum, b) => sum + (b.kitAmount || 0), 0),
          totalZakat: allData.reduce((sum, b) => sum + (b.isEligibleForZakat ? (b.zakatAllocation || 0) : 0), 0)
      };
  }, [beneficiaries]);

  const beneficiariesByCategory = useMemo(() => {
    const groups: Record<string, Beneficiary[]> = {};
    availableCategories.forEach(cat => {
        groups[cat.id] = filteredBeneficiaries.filter(b => b.itemCategoryId === cat.id);
    });
    const uncategorized = filteredBeneficiaries.filter(b => !b.itemCategoryId || !availableCategories.find(c => c.id === b.itemCategoryId));
    if (uncategorized.length > 0) groups['uncategorized'] = uncategorized;
    return groups;
  }, [filteredBeneficiaries, availableCategories]);

  const toggleGroup = (id: string) => {
    setOpenGroups(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleSelectAll = (checked: boolean | string) => {
    const isChecked = checked === true;
    if (isChecked) {
        setSelectedIds(filteredBeneficiaries.map(b => b.id));
    } else {
        setSelectedIds([]);
    }
  };

  const toggleSelectAllForCategory = (catId: string, checked: boolean) => {
    const categoryIds = beneficiariesByCategory[catId]?.map(b => b.id) || [];
    if (checked) {
        setSelectedIds(prev => Array.from(new Set([...prev, ...categoryIds])));
    } else {
        setSelectedIds(prev => prev.filter(id => !categoryIds.includes(id)));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const handleBulkDisbursementChange = async (newStatus: Beneficiary['status']) => {
    if (selectedIds.length === 0) return;
    setIsBulkUpdating(true);
    const res = await bulkUpdateInitiativeBeneficiaryStatusAction('campaign', campaignId, selectedIds, newStatus);
    if (res && res.success) {
        toast({ title: "Status Updated", description: res.message, variant: "success" });
        setSelectedIds([]);
    } else {
        toast({ title: "Failed", description: res?.message || "Bulk Update Failed.", variant: "destructive" });
    }
    setIsBulkUpdating(false);
  };

  const handleBulkVerificationChange = async (newStatus: Beneficiary['status']) => {
    if (!userProfile || selectedIds.length === 0) return;
    setIsBulkUpdating(true);
    const res = await bulkUpdateBeneficiaryVettingAction(selectedIds, newStatus, { id: userProfile.id, name: userProfile.name }, { type: 'campaign', id: campaignId });
    if (res && res.success) {
        toast({ title: "Verification Updated", description: res.message, variant: "success" });
        setSelectedIds([]);
    } else {
        toast({ title: "Failed", description: res?.message || "Bulk Update Failed.", variant: "destructive" });
    }
    setIsBulkUpdating(false);
  };

  const handleBulkZakatChange = async (isEligible: boolean) => {
    if (!userProfile || selectedIds.length === 0) return;
    setIsBulkUpdating(true);
    const res = await bulkUpdateMasterZakatAction(selectedIds, isEligible, { id: userProfile.id, name: userProfile.name });
    if (res && res.success) {
        toast({ title: "Zakat Eligibility Updated", description: res.message, variant: "success" });
        setSelectedIds([]);
    } else {
        toast({ title: "Failed", description: res?.message || "Bulk Update Failed.", variant: "destructive" });
    }
    setIsBulkUpdating(false);
  };

  const handleStatusChange = (beneficiary: Beneficiary, newStatus: any) => {
    if (!firestore || !campaignId || !canUpdate) return;
    const ref = doc(firestore, 'campaigns', campaignId, 'beneficiaries', beneficiary.id);
    updateDoc(ref, { status: newStatus }).catch((err: any) => errorEmitter.emit('permission-error', new FirestorePermissionError({ path: ref.path, operation: 'update', requestResourceData: { status: newStatus } })));
  };

  const handleVerificationChange = (beneficiary: Beneficiary, newStatus: any) => {
    if (!userProfile || !canUpdate || !firestore || !campaignId) return;
    updateMasterBeneficiaryAction(beneficiary.id, { status: newStatus }, { id: userProfile.id, name: userProfile.name });
    const ref = doc(firestore, 'campaigns', campaignId, 'beneficiaries', beneficiary.id);
    updateDoc(ref, { verificationStatus: newStatus }).catch((err: any) => errorEmitter.emit('permission-error', new FirestorePermissionError({ path: ref.path, operation: 'update', requestResourceData: { verificationStatus: newStatus } })));
  };

  const handleZakatToggle = async (beneficiary: Beneficiary) => {
    if (!canUpdate || !userProfile || !firestore || !campaignId) return;
    const newZakatStatus = !beneficiary.isEligibleForZakat;
    const ref = doc(firestore, 'campaigns', campaignId, 'beneficiaries', beneficiary.id);
    try {
        await updateDoc(ref, { isEligibleForZakat: newZakatStatus });
        await updateMasterBeneficiaryAction(beneficiary.id, { isEligibleForZakat: newZakatStatus }, { id: userProfile.id, name: userProfile.name });
        await syncInitiativeTotalsByIdAction('campaign', campaignId);
        toast({ title: newZakatStatus ? 'Marked Zakat Eligible' : 'Marked Not Eligible', variant: 'success' });
    } catch (err: any) {
        errorEmitter.emit('permission-error', new FirestorePermissionError({ path: ref.path, operation: 'update', requestResourceData: { isEligibleForZakat: newZakatStatus } }));
    }
  };

  const handleRemoveFromInitiative = (beneficiaryId: string) => {
    if (!firestore || !campaignId || !canUpdate) return;
    if (!confirm('Are You Certain?')) return;
    const ref = doc(firestore, 'campaigns', campaignId, 'beneficiaries', beneficiaryId);
    deleteDoc(ref).then(async () => {
        await recalculateCampaignGoalAction(campaignId);
        toast({ title: 'Removed From Campaign', variant: 'success' });
    }).catch((err: any) => errorEmitter.emit('permission-error', new FirestorePermissionError({ path: ref.path, operation: 'delete' })));
  };

  const handleFormSubmit = async (data: BeneficiaryFormData, masterIdOrEvent?: string | React.BaseSyntheticEvent) => {
    setIsSubmitting(true);
    if (!firestore || !storage || !campaignId || !userProfile || !campaign) { setIsSubmitting(false); return; }
    
    try {
        const masterId = typeof masterIdOrEvent === 'string' ? masterIdOrEvent : editingBeneficiary?.id;
        
        let idProofUrl = editingBeneficiary?.idProofUrl || '';
        const fileList = data.idProofFile as FileList | undefined;
        if (fileList && fileList.length > 0) {
            const file = fileList[0];
            const resizedBlob = await new Promise<Blob>((resolve) => { (Resizer as any).imageFileResizer(file, 1024, 1024, 'PNG', 100, 0, (blob: any) => resolve(blob as Blob), 'blob'); });
            const tempId = masterId || doc(collection(firestore, 'beneficiaries')).id;
            const fRef = storageRef(storage, `beneficiaries/${tempId}/id_proof.png`);
            await uploadBytes(fRef, resizedBlob);
            idProofUrl = await getDownloadURL(fRef);
        }
        
        const { idProofFile, idProofDeleted, ...rest } = data;
        const finalBeneficiaryId = masterId || doc(collection(firestore, 'beneficiaries')).id;
        
        const fullData = { 
            ...rest, 
            id: finalBeneficiaryId, 
            idProofUrl, 
            addedDate: editingBeneficiary?.addedDate || new Date().toISOString().split('T')[0],
        };

        const result = await upsertInitiativeBeneficiaryAction(
            'campaign', 
            campaignId, 
            fullData as any, 
            { id: userProfile.id, name: userProfile.name }
        );

        if (result.success) {
            toast({ title: 'Success', description: result.message, variant: 'success' });
            setIsFormOpen(false);
            setEditingBeneficiary(null);
        } else {
            toast({ title: 'Save Failed', description: result.message, variant: 'destructive' });
        }
    } catch (e: any) {
        toast({ title: 'Operation Error', description: e.message || 'An unexpected error occurred.', variant: 'destructive' });
    } finally {
        setIsSubmitting(false);
    }
  };

  const handleImport = async (records: Partial<Beneficiary>[]) => {
    if (!userProfile) return;
    const res = await bulkImportBeneficiariesAction(records, { id: userProfile.id, name: userProfile.name }, { type: 'campaign', id: campaignId });
    if (res && res.success) toast({ title: 'Import Complete', description: res.message, variant: 'success' });
    else toast({ title: 'Import Failed', description: res?.message || "Import Operation Failed.", variant: 'destructive' });
  };

  const handleExport = () => {
    if (!beneficiaries || beneficiaries.length === 0) return;
    const headers = ['ID', 'Name', 'Phone', 'Address', 'Age', 'Occupation', 'Total Members', 'Earning Members', 'Male', 'Female', 'ID Type', 'ID Number', 'Referral By', 'Requirement Amount', 'Zakat Eligible', 'Zakat Allocation', 'Verification Status', 'Disbursement Status', 'Notes'];
    const rows = beneficiaries.map(b => [
        b.id,
        `"${b.name || ''}"`,
        b.phone || '',
        `"${(b.address || '').replace(/"/g, '""')}"`,
        b.age || '',
        b.occupation || '',
        b.members || '',
        b.earningMembers || '',
        b.male || '',
        b.female || '',
        b.idProofType || '',
        b.idNumber || '',
        `"${b.referralBy || ''}"`,
        b.kitAmount || 0,
        b.isEligibleForZakat ? 'Yes' : 'No',
        b.zakatAllocation || 0,
        b.verificationStatus || 'Pending',
        b.status || 'Pending',
        `"${(b.notes || '').replace(/"/g, '""')}"`
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `beneficiaries_full_camp_${campaignId}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const isLoading = isCampaignLoading || areBeneficiariesLoading || isProfileLoading;
  
  if (isLoading && !campaign) return <BrandedLoader />;
  if (!campaign) return <p className="text-center mt-20 text-primary font-bold">Campaign Record Not Found.</p>;

  return (
    <main className="container mx-auto p-4 md:p-8 space-y-6 text-primary font-normal relative">
        <div className="mb-4">
            <Button variant="outline" asChild className="font-bold border-primary/10 text-primary transition-transform active:scale-95">
                <Link href="/campaign-members"><ArrowLeft className="mr-2 h-4 w-4" /> Back To Campaigns</Link>
            </Button>
        </div>
        
        <h1 className="text-4xl font-bold tracking-tight text-primary">{campaign.name}</h1>
        
        <div className="border-b border-primary/10 mb-4">
            <ScrollArea className="w-full whitespace-nowrap">
                <div className="flex w-max space-x-2 pb-2">
                    <Link href={`/campaign-members/${campaignId}/summary`} className={cn("inline-flex items-center justify-center whitespace-nowrap rounded-md px-4 py-2 text-sm font-bold transition-all duration-200", pathname.endsWith('/summary') ? "bg-primary text-white shadow-md" : "text-muted-foreground font-bold hover:bg-primary/10 hover:text-primary")}>Summary</Link>
                    <Link href={`/campaign-members/${campaignId}`} className={cn("inline-flex items-center justify-center whitespace-nowrap rounded-md px-4 py-2 text-sm font-bold transition-all duration-200", pathname === `/campaign-members/${campaignId}` ? "bg-primary text-white shadow-md" : "text-muted-foreground font-bold hover:bg-primary/10 hover:text-primary")}>Item Lists</Link>
                    <Link href={`/campaign-members/${campaignId}/beneficiaries`} className={cn("inline-flex items-center justify-center whitespace-nowrap rounded-md px-4 py-2 text-sm font-bold transition-all duration-200", pathname.startsWith(`/campaign-members/${campaignId}/beneficiaries`) ? "bg-primary text-white shadow-md" : "text-muted-foreground font-bold hover:bg-primary/10 hover:text-primary")}>Beneficiary List</Link>
                    <Link href={`/campaign-members/${campaignId}/donations`} className={cn("inline-flex items-center justify-center whitespace-nowrap rounded-md px-4 py-2 text-sm font-bold transition-all duration-200", pathname.startsWith(`/campaign-members/${campaignId}/donations`) ? "bg-primary text-white shadow-md" : "text-muted-foreground font-bold hover:bg-primary/10 hover:text-primary")}>Donations</Link>
                    <Link href={`/campaign-members/${campaignId}/audit`} className={cn("inline-flex items-center justify-center whitespace-nowrap rounded-md px-4 py-2 text-sm font-bold transition-all duration-200", pathname.endsWith('/audit') ? "bg-primary text-white shadow-md" : "text-muted-foreground font-bold hover:bg-primary/10 hover:text-primary")}>Audit Trail</Link>
                </div>
                <ScrollBar orientation="horizontal" />
            </ScrollArea>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-3xl font-bold text-primary tracking-tight">Beneficiary Registry ({beneficiaries?.length || 0})</h2>
            <div className="flex gap-4">
                <p className="text-sm font-bold text-muted-foreground opacity-70">Total Requirement: <span className="font-mono text-primary">₹{stats.totalAmount.toLocaleString('en-IN')}</span></p>
                <p className="text-sm font-bold text-muted-foreground opacity-70">Zakat Allocated: <span className="font-mono text-primary">₹{stats.totalZakat.toLocaleString('en-IN')}</span></p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleExport} className="font-bold border-primary/20 text-primary active:scale-95 transition-transform">
              <Download className="mr-2 h-4 w-4"/> Export Full CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => setIsImportOpen(true)} className="font-bold border-primary/20 text-primary active:scale-95 transition-transform">
              <UploadCloud className="mr-2 h-4 w-4"/> Import Data
            </Button>
            <Button variant="outline" size="sm" onClick={() => setIsSearchOpen(true)} className="font-bold border-primary/10 text-primary bg-white hover:bg-primary/5 active:scale-95 transition-transform">
              <CopyPlus className="mr-2 h-4 w-4"/> Select From Master
            </Button>
            <Button size="sm" onClick={() => { setEditingBeneficiary(null); setIsFormOpen(true); }} className="bg-primary hover:bg-primary/90 text-white font-bold active:scale-95 transition-transform shadow-md rounded-[12px]">
              <PlusCircle className="mr-2 h-4 w-4"/> Add New Recipient
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <StatCard 
                title="Total" 
                count={stats.total} 
                description="Combined Recipients" 
                icon={Users} 
                delay="100ms" 
                onClick={() => { setStatusFilter([]); setZakatFilter([]); setSelectedReferrals([]); setSearchTerm(''); }}
            />
            <StatCard 
                title="Pending" 
                count={stats.pending} 
                description="Awaiting Support" 
                icon={Hourglass} 
                delay="150ms" 
                onClick={() => { setStatusFilter(['Pending']); }}
            />
            <StatCard 
                title="Verified" 
                count={stats.verified} 
                description="Assistance Secured" 
                icon={CheckCircle2} 
                delay="200ms" 
                onClick={() => { setStatusFilter(['Verified']); }}
            />
            <StatCard 
                title="Given" 
                count={stats.given} 
                description={itemGivenLabel} 
                icon={CheckCircle2} 
                delay="250ms" 
                colorClass="border-primary/10 bg-primary/5 shadow-inner" 
                onClick={() => { setStatusFilter(['Given']); }}
            />
            <StatCard 
                title="Hold" 
                count={stats.hold} 
                description="Suspended Profiles" 
                icon={XCircle} 
                delay="300ms" 
                onClick={() => { setStatusFilter(['Hold']); }}
            />
            <StatCard 
                title="Zakat Sum" 
                count={stats.totalZakat.toLocaleString('en-IN')} 
                description="Total Zakat Allocated" 
                icon={Coins} 
                delay="350ms" 
                isCurrency
                colorClass="bg-blue-50 border-blue-200"
            />
        </div>

        <div className="flex flex-wrap items-center gap-3 bg-primary/5 p-4 rounded-xl border border-primary/10 shadow-sm">
          <div className="flex items-center gap-1.5 flex-1 min-w-[250px]">
            <div className="relative flex-1">
                <Input 
                    placeholder="Search Name, Phone..." 
                    value={searchTerm} 
                    onChange={(e) => setSearchTerm(e.target.value)} 
                    className="pl-10 pr-8 h-10 text-sm border-primary/10 focus-visible:ring-primary font-normal text-primary rounded-[12px] bg-white" 
                />
                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-primary/50">
                    <Search className="h-4 w-4" />
                </div>
                {searchTerm && (
                    <button onClick={() => setSearchTerm('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary p-0.5">
                        <X className="h-3.5 w-3.5" />
                    </button>
                )}
            </div>
            <Button 
                type="button" 
                size="sm" 
                className="h-10 px-4 bg-primary hover:bg-primary/90 text-white font-bold rounded-[12px] text-xs shadow-sm flex items-center gap-1.5 shrink-0"
            >
                <Search className="h-3.5 w-3.5" />
                Search
            </Button>
          </div>

          <Popover>
                <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("w-[220px] justify-start h-10 text-sm border-primary/10 text-primary font-bold rounded-[12px] bg-white transition-all hover:border-primary/30", !dateRange && "text-muted-foreground")}>
                        <CalendarIcon className="mr-2 h-4 w-4 opacity-40" />
                        {dateRange?.from ? (dateRange.to ? <>{format(dateRange.from, "LLL dd")} - {format(dateRange.to, "LLL dd")}</> : format(dateRange.from, "LLL dd, y")) : "Select Date Range"}
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                    <Calendar initialFocus mode="range" selected={dateRange} onSelect={(d) => { setDateRange(d); setCurrentPages({}); }} numberOfMonths={2} />
                </PopoverContent>
            </Popover>
            {dateRange && <Button variant="ghost" size="icon" className="h-10 w-10 text-primary/40 hover:text-primary shrink-0" onClick={() => { setDateRange(undefined); setCurrentPages({}); }}><X className="h-4 w-4"/></Button>}

          <Popover>
                <PopoverTrigger asChild>
                    <Button variant="outline" className="w-[220px] justify-between h-10 text-sm border-primary/10 text-primary font-bold rounded-[12px] bg-white transition-all hover:border-primary/30">
                        <div className="flex items-center gap-2 truncate">
                            <Filter className="h-3.5 w-3.5 opacity-40 shrink-0" />
                            <span className="truncate">
                                {selectedReferrals.length === 0 ? "All Referral Sources" : `${selectedReferrals.length} Selected`}
                            </span>
                        </div>
                        <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[250px] p-0 rounded-[12px] shadow-dropdown border-primary/10" align="start">
                    <Command className="w-full">
                        <CommandInput placeholder="Search Referrals..." className="h-9 font-normal px-3 py-2 outline-none w-full" />
                        <CommandList className="max-h-[300px] overflow-y-auto">
                            <CommandEmpty className="py-2 text-center text-xs text-muted-foreground font-normal">No Source Found.</CommandEmpty>
                            <CommandGroup className="p-1">
                                <CommandItem onSelect={() => setSelectedReferrals([])} className="flex items-center px-2 py-1.5 rounded-md hover:bg-primary/5 cursor-pointer font-bold text-xs">
                                    <div className={cn("mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary", selectedReferrals.length === 0 ? "bg-primary text-primary-foreground" : "opacity-50")}>
                                        {selectedReferrals.length === 0 && <Check className="h-3 w-3" />}
                                    </div>
                                    <span>Show All Sources</span>
                                </CommandItem>
                                {uniqueReferrals.map((source) => (
                                    <CommandItem key={source} onSelect={() => toggleReferral(source)} className="flex items-center px-2 py-1.5 rounded-md hover:bg-primary/5 cursor-pointer font-normal text-xs">
                                        <div className={cn("mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary", selectedReferrals.includes(source) ? "bg-primary text-primary-foreground" : "opacity-50")}>
                                            {selectedReferrals.includes(source) && <Check className="h-3 w-3" />}
                                        </div>
                                        <span className="truncate">{source}</span>
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        </CommandList>
                    </Command>
                </PopoverContent>
            </Popover>

            <MultiSelectFilter 
                title="Status" 
                options={['Pending', 'Verified', 'Given', 'Hold', 'Need More Details']} 
                selected={statusFilter} 
                onChange={(v) => { setStatusFilter(v); setCurrentPages({}); }} 
            />

            <MultiSelectFilter 
                title="Zakat Eligibility" 
                options={['Eligible', 'Not Eligible']} 
                selected={zakatFilter} 
                onChange={(v) => { setZakatFilter(v); setCurrentPages({}); }} 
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
                                    Disbursement
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-48 rounded-xl shadow-dropdown border-primary/10">
                                <DropdownMenuItem onClick={() => handleBulkDisbursementChange('Given')} className="font-normal">Mark Given</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleBulkDisbursementChange('Verified')} className="font-normal">Mark Secured</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleBulkDisbursementChange('Pending')} className="font-normal">Mark Pending</DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>

                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="sm" className="text-primary hover:bg-primary/10 font-bold h-8 text-xs px-3" disabled={isBulkUpdating}>
                                    Verification
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-48 rounded-xl shadow-dropdown border-primary/10">
                                <DropdownMenuItem onClick={() => handleBulkVerificationChange('Verified')} className="font-normal text-primary">Mark Verified</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleBulkVerificationChange('Pending')} className="font-normal">Mark Pending</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleBulkVerificationChange('Hold')} className="font-normal">Mark Hold</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleBulkVerificationChange('Need More Details')} className="font-normal">More Details</DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>

                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="sm" className="text-primary hover:bg-primary/10 font-bold h-8 text-xs px-3" disabled={isBulkUpdating}>
                                    Zakat
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-48 rounded-xl shadow-dropdown border-primary/10">
                                <DropdownMenuItem onClick={() => handleBulkZakatChange(true)} className="font-normal">Mark Eligible</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleBulkZakatChange(false)} className="font-normal">Mark Ineligible</DropdownMenuItem>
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

        <Card className="rounded-[16px] border border-primary/10 bg-white overflow-hidden shadow-none transition-all">
            <ScrollArea className="w-full">
                <div className={cn("bg-[hsl(var(--table-header-bg))] border-b border-primary/10 text-[11px] font-bold text-[hsl(var(--table-header-fg))] tracking-tight", gridClass)}>
                    <div className="flex justify-center">
                        <Checkbox 
                            checked={!!(beneficiaries && beneficiaries.length > 0 && selectedIds.length === beneficiaries.length)}
                            onCheckedChange={toggleSelectAll}
                            className="border-primary/40 data-[state=checked]:bg-primary"
                        />
                    </div>
                    <div></div>
                    <div>Sr. No.</div>
                    <div>Name</div>
                    <div>Phone</div>
                    <div className="text-center">Verification Status</div>
                    <div className="text-center">Disbursement Status</div>
                    <div className="text-center">Zakat</div>
                    <div className="text-right">Allocation Amount (₹)</div>
                    <div className="text-right">Zakat Allocation (₹)</div>
                    <div>Referred By</div>
                    <div className="text-right pr-4">Actions</div>
                </div>

                <div className="w-full max-h-[70vh]">
                    {Object.entries(beneficiariesByCategory).map(([catId, list]) => {
                        const cat = availableCategories.find(c => c.id === catId);
                        let categoryName = cat?.name || 'Uncategorized';
                        if (isRation && cat) {
                            if (cat.minMembers === 1 && cat.maxMembers === 1) categoryName = `Member (1)`;
                            else if (cat.minMembers !== undefined && cat.maxMembers !== undefined) categoryName = `Members (${cat.minMembers}-${cat.maxMembers})`;
                        }
                        const currentPage = currentPages[catId] || 1;
                        const paginatedList = list.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
                        const isExpanded = !!openGroups[catId];
                        if (list.length === 0) return null;

                        return (
                            <Collapsible key={catId} open={isExpanded} onOpenChange={() => toggleGroup(catId)} className="w-full border-b border-primary/5">
                                <CollapsibleTrigger className="w-full bg-primary/[0.02] px-4 py-3 text-[12px] font-bold text-primary flex items-center gap-2 border-b border-primary/10 hover:bg-primary/[0.04] transition-colors">
                                    <ChevronDown className={cn("h-4 w-4 transition-transform text-primary", !isExpanded && "-rotate-90")} />
                                    {categoryName} ({list.length} Members)
                                </CollapsibleTrigger>
                                <CollapsibleContent className="w-full">
                                    <div className={cn("bg-primary/[0.05] border-b border-primary/10 flex items-center gap-4 px-4 py-2 text-[10px] font-bold text-primary tracking-tight")}>
                                        <Checkbox 
                                            checked={list.length > 0 && list.every(b => selectedIds.includes(b.id))}
                                            onCheckedChange={(checked) => toggleSelectAllForCategory(catId, !!checked)}
                                            className="border-primary/40 data-[state=checked]:bg-primary"
                                        />
                                        <span>Select All In {categoryName}</span>
                                    </div>
                                    <Accordion type="single" collapsible className="w-full">
                                        {paginatedList.map((b, idx) => (
                                            <AccordionItem key={b.id} value={b.id} className="border-b border-primary/5 last:border-0 hover:bg-[hsl(var(--table-row-hover))] transition-colors">
                                                <div className={gridClass}>
                                                    <div className="flex justify-center">
                                                        <Checkbox 
                                                            checked={selectedIds.includes(b.id)}
                                                            onCheckedChange={() => toggleSelect(b.id)}
                                                            className="border-primary/40 data-[state=checked]:bg-primary"
                                                        />
                                                    </div>
                                                    <div className="flex justify-center">
                                                        <AccordionTrigger className="p-0 hover:no-underline [&>svg]:hidden">
                                                            <div className="flex items-center justify-center w-8 h-8 rounded-md hover:bg-primary/10 transition-colors">
                                                                <ChevronDown className="h-4 w-4 text-primary shrink-0 transition-transform duration-200 group-data-[state=open]:rotate-180" />
                                                            </div>
                                                        </AccordionTrigger>
                                                    </div>
                                                    <div className="font-mono text-xs opacity-60">{(currentPage - 1) * itemsPerPage + idx + 1}</div>
                                                    <div className="font-bold text-sm text-primary truncate">{b.name}</div>
                                                    <div className="font-mono text-xs opacity-60">{b.phone || 'No Phone'}</div>
                                                    <div className="text-center">
                                                        <Badge variant={b.verificationStatus === 'Verified' ? 'eligible' : 'outline'} className="text-[10px] font-bold">
                                                            {b.verificationStatus || 'Pending'}
                                                        </Badge>
                                                    </div>
                                                    <div className="text-center">
                                                        <Badge 
                                                            variant={b.status === 'Given' ? 'given' : b.status === 'Verified' ? 'eligible' : 'outline'} 
                                                            className="text-[10px] font-bold"
                                                        >
                                                            {b.status || 'Pending'}
                                                        </Badge>
                                                    </div>
                                                    <div className="text-center"><Badge variant={b.isEligibleForZakat ? 'eligible' : 'outline'} className="text-[10px] font-bold">{b.isEligibleForZakat ? 'Eligible' : 'No'}</Badge></div>
                                                    <div className="text-right font-mono text-sm font-bold text-primary">₹{(b.kitAmount || 0).toLocaleString('en-IN')}</div>
                                                    <div className="text-right font-mono text-sm font-bold text-primary">₹{(b.zakatAllocation || 0).toLocaleString('en-IN')}</div>
                                                    <div className="text-xs font-normal text-primary/70 truncate">{b.referralBy || 'N/A'}</div>
                                                    <div className="text-right pr-4">
                                                        <div className="flex items-center justify-end gap-1">
                                                            <DropdownMenu>
                                                                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 text-primary transition-transform active:scale-90"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                                                <DropdownMenuContent align="end" className="rounded-[12px] border-primary/10 shadow-dropdown border-primary/10">
                                                                    <DropdownMenuItem onClick={() => router.push(`/beneficiaries/${b.id}?redirect=${pathname}`)} className="text-primary font-normal"><Eye className="mr-2 h-4 w-4 opacity-60" /> View Details</DropdownMenuItem>
                                                                    {canUpdate && <DropdownMenuItem onClick={() => { setEditingBeneficiary(b); setIsFormOpen(true); }} className="text-primary font-normal"><Edit className="mr-2 h-4 w-4 opacity-60" /> Edit Profile</DropdownMenuItem>}
                                                                    
                                                                    <DropdownMenuSeparator className="bg-primary/5" />
                                                                    
                                                                    {canUpdate && (
                                                                        <DropdownMenuSub>
                                                                            <DropdownMenuSubTrigger className="font-normal text-primary"><ChevronsUpDown className="mr-2 h-4 w-4 opacity-60" /> Change Verification</DropdownMenuSubTrigger>
                                                                            <DropdownMenuPortal><DropdownMenuSubContent className="rounded-[12px] shadow-dropdown border-primary/10">
                                                                                <DropdownMenuRadioGroup value={b.verificationStatus || 'Pending'} onValueChange={(s) => handleVerificationChange(b, s)}>
                                                                                    <DropdownMenuRadioItem value="Pending" className="font-normal">Pending</DropdownMenuRadioItem>
                                                                                    <DropdownMenuRadioItem value="Verified" className="font-normal text-primary">Verified</DropdownMenuRadioItem>
                                                                                    <DropdownMenuRadioItem value="Hold" className="font-normal">Hold</DropdownMenuRadioItem>
                                                                                    <DropdownMenuRadioItem value="Need More Details" className="font-normal">Need Details</DropdownMenuRadioItem>
                                                                                </DropdownMenuRadioGroup>
                                                                            </DropdownMenuSubContent></DropdownMenuPortal>
                                                                        </DropdownMenuSub>
                                                                    )}

                                                                    {canUpdate && (
                                                                        <DropdownMenuSub>
                                                                            <DropdownMenuSubTrigger className="font-normal text-primary"><ClipboardCheck className="mr-2 h-4 w-4 opacity-60" /> Change Disbursement</DropdownMenuSubTrigger>
                                                                            <DropdownMenuPortal><DropdownMenuSubContent className="rounded-[12px] shadow-dropdown border-primary/10">
                                                                                <DropdownMenuRadioGroup value={b.status} onValueChange={(s) => handleStatusChange(b, s)}>
                                                                                    <DropdownMenuRadioItem value="Pending" className="font-normal">Pending</DropdownMenuRadioItem>
                                                                                    <DropdownMenuRadioItem value="Verified" className="font-normal text-primary">Verified (Secured)</DropdownMenuRadioItem>
                                                                                    <DropdownMenuRadioItem value="Given" className="font-normal text-primary">Given (Completed)</DropdownMenuRadioItem>
                                                                                </DropdownMenuRadioGroup>
                                                                            </DropdownMenuSubContent></DropdownMenuPortal>
                                                                        </DropdownMenuSub>
                                                                    )}

                                                                    {canUpdate && (
                                                                        <DropdownMenuItem onClick={() => handleZakatToggle(b)} className="text-primary font-normal">
                                                                            {b.isEligibleForZakat ? <XCircle className="mr-2 h-4 w-4 text-destructive" /> : <Coins className="mr-2 h-4 w-4 text-primary" />}
                                                                            {b.isEligibleForZakat ? 'Mark Ineligible' : 'Mark Zakat Eligible'}
                                                                        </DropdownMenuItem>
                                                                    )}
                                                                    
                                                                    {canUpdate && (
                                                                        <>
                                                                            <DropdownMenuSeparator className="bg-primary/5" />
                                                                            <DropdownMenuItem onClick={() => handleRemoveFromInitiative(b.id)} className="text-destructive font-normal">
                                                                                <Trash2 className="mr-2 h-4 w-4" /> Remove From Campaign
                                                                            </DropdownMenuItem>
                                                                        </>
                                                                    )}
                                                                </DropdownMenuContent>
                                                            </DropdownMenu>
                                                        </div>
                                                    </div>
                                                </div>
                                                <AccordionContent className="bg-primary/[0.01] border-t border-primary/10 px-6 py-4 animate-fade-in-up">
                                                    <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-x-6 gap-y-3 text-primary font-normal">
                                                        <div className="space-y-1 col-span-2">
                                                            <p className="text-[10px] font-bold opacity-60 tracking-tight capitalize">Address</p>
                                                            <p className="text-sm font-normal leading-tight">{b.address || 'N/A'}</p>
                                                        </div>
                                                        <div className="space-y-1">
                                                            <p className="text-[10px] font-bold opacity-60 tracking-tight capitalize">Age</p>
                                                            <p className="text-sm font-normal">{b.age || 'N/A'}</p>
                                                        </div>
                                                        <div className="space-y-1">
                                                            <p className="text-[10px] font-bold opacity-60 tracking-tight capitalize">Occupation</p>
                                                            <p className="text-sm font-normal">{b.occupation || 'N/A'}</p>
                                                        </div>
                                                        <div className="space-y-1">
                                                            <p className="text-[10px] font-bold opacity-60 tracking-tight capitalize">Family Details</p>
                                                            <p className="text-sm font-normal">T: {b.members || 0}, E: {b.earningMembers || 0}, M: {b.male || 0}, F: {b.female || 0}</p>
                                                        </div>
                                                        <div className="space-y-1">
                                                            <p className="text-[10px] font-bold opacity-60 tracking-tight capitalize">Id Artifact</p>
                                                            <p className="text-sm font-normal">{b.idProofType || 'Aadhaar'} - {b.idNumber || 'N/A'}</p>
                                                        </div>
                                                        <div className="space-y-1">
                                                            <p className="text-[10px] font-bold opacity-60 tracking-tight capitalize">Added Date</p>
                                                            <p className="text-sm font-normal">{b.addedDate || 'N/A'}</p>
                                                        </div>
                                                        <div className="space-y-1">
                                                            <p className="text-[10px] font-bold opacity-60 tracking-tight capitalize">Zakat Allocation</p>
                                                            <p className="text-sm font-bold font-mono">₹{(b.zakatAllocation || 0).toLocaleString('en-IN')}</p>
                                                        </div>
                                                        <div className="space-y-1 col-span-2">
                                                            <p className="text-[10px] font-bold opacity-60 tracking-tight capitalize">Internal Notes</p>
                                                            <p className="text-sm font-normal italic opacity-80 line-clamp-2">{b.notes || (b.isEligibleForZakat ? `Eligible For Zakat. Amount: ${b.zakatAllocation}` : 'N/A')}</p>
                                                        </div>
                                                    </div>
                                                </AccordionContent>
                                            </AccordionItem>
                                        ))}
                                    </Accordion>
                                </CollapsibleContent>
                            </Collapsible>
                        );
                    })}
                </div>
                <ScrollBar orientation="horizontal" />
                <ScrollBar orientation="vertical" />
            </ScrollArea>
        </Card>

        <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
            <DialogContent className="max-w-2xl h-[90vh] overflow-hidden rounded-[16px] border-primary/10 p-0 flex flex-col">
                <DialogHeader className="px-6 py-4 bg-primary/5 border-b border-primary/10 shrink-0"><DialogTitle className="text-xl font-bold text-primary tracking-tight">Modify Beneficiary Profile</DialogTitle></DialogHeader>
                <div className="flex-1 min-h-0 flex flex-col relative overflow-hidden">
                    <BeneficiaryForm 
                        beneficiary={editingBeneficiary}
                        onSubmit={handleFormSubmit} 
                        onCancel={() => { setIsFormOpen(false); setEditingBeneficiary(null); }} 
                        itemCategories={campaign?.itemCategories || []} 
                    />
                </div>
            </DialogContent>
        </Dialog>

        <BeneficiarySearchDialog open={isSearchOpen} onOpenChange={setIsSearchOpen} onSelectBeneficiary={(b) => handleFormSubmit(b as any, b.id)} currentLeadId={campaignId} initiativeType="campaign" />
        <BeneficiaryImportDialog open={isImportOpen} onOpenChange={setIsImportOpen} onImport={handleImport} />
    </main>
  );
}

export default function BeneficiariesPage() {
    return (
        <Suspense fallback={<BrandedLoader message="Initializing Beneficiary Registry..." />}>
            <BeneficiaryListContent />
        </Suspense>
    );
}
