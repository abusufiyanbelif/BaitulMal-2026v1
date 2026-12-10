'use client';

import { z } from 'zod';
import { useForm, useFieldArray, useWatch, type Control, type UseFormRegister, type UseFormSetValue, type UseFormGetValues } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState, useMemo, useCallback } from 'react';
import Image from 'next/image';
import Resizer from 'react-image-file-resizer';
import {
  Form,
  FormControl,
  FormDescription,
  FormItem,
  FormLabel,
  FormMessage,
  FormField,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Donation, DonationCategory, Campaign, Lead, TransactionDetail as TransactionDetailType, DonationLink, Donor } from '@/lib/types';
import { donationCategories } from '@/lib/modules';
import { 
    Loader2, 
    ScanLine, 
    Replace, 
    Trash2, 
    Plus, 
    IndianRupee, 
    ZoomIn, 
    ZoomOut, 
    RotateCw, 
    RefreshCw, 
    ImageIcon, 
    Save, 
    X, 
    Search, 
    ShieldCheck, 
    CheckCircle2, 
    AlertCircle,
    AlertTriangle,
    Calendar,
    FileText
} from 'lucide-react';
import { prepareScanPayload, readApiErrorMessage, normalizeIsoDate } from '@/lib/client-scan-helper';
import { useToast } from '@/hooks/use-toast';
import { Separator } from '@/components/ui/separator';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { useSession } from '@/hooks/use-session';
import { usePaymentSettings } from '@/hooks/use-payment-settings';
import { usePaymentGateways } from '@/hooks/use-payment-gateways';
import { useAuth, useFirestore, useMemoFirebase, useDoc, doc, collection, getDocs, query, where, limit, getDoc, updateDoc, arrayUnion } from '@/firebase';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn, isCompletedInitiativeStatus } from '@/lib/utils';
import { createDonorAction } from '@/app/donors/actions';
import { DonorSearchDialog } from './donor-search-dialog';
import { VerificationRequestDialog } from './verification-request-dialog';

const linkSplitSchema = z.array(z.object({
    linkId: z.string(),
    amount: z.coerce.number().min(0, { message: "Allocation Amount Cannot Be Negative." }),
})).optional();

const formSchema = z.object({
  donorName: z.string().min(2, { message: "Name Must Be At Least 2 Characters." }),
  donorPhone: z.string().optional().or(z.literal('')),
  donorId: z.string().optional(),
  receiverName: z.string().optional(),
  receiverUpiId: z.string().optional(),
  receiverBankDetails: z.string().optional(),
  referral: z.string().optional(),
  amount: z.coerce.number(),
  typeSplit: z.array(z.object({
    category: z.enum(donationCategories),
    amount: z.coerce.number().min(0, { message: 'Amount Cannot Be Negative.' }),
    forFundraising: z.boolean().default(false),
  })).min(1, { message: 'At Least One Category Is Required.'}),
  donationType: z.enum(['Cash', 'Online Payment', 'Check', 'Other']),
  frequency: z.enum(['One-Time', 'Monthly']).default('One-Time'),
  onlineProvider: z.enum(['Google Pay', 'PhonePe', 'Paytm', 'Amazon Pay', 'WhatsApp Pay', 'Bank Transfer', 'Other']).optional(),
  donationDate: z.string().min(1, { message: "Date Is Required."}),
  contributionFromDate: z.string().optional(),
  contributionToDate: z.string().optional(),
  status: z.enum(['Verified', 'Pending', 'Canceled', 'Rejected']),
  comments: z.string().optional(),
  suggestions: z.string().optional(),
  isTypeSplit: z.boolean().default(false),
  transactions: z.array(z.object({
      id: z.string(),
      amount: z.coerce.number().min(0, "Amount Can't Be Negative."),
      transactionId: z.string().optional(),
      date: z.string().optional(),
      upiId: z.string().optional(),
      screenshotUrl: z.string().optional(),
      screenshotIsPublic: z.boolean().optional(),
      screenshotFile: z.any().optional(),
  })).min(1, "At Least One Transaction Is Required."),
  isSplit: z.boolean().default(false),
  linkSplit: linkSplitSchema,
});

export type DonationFormData = z.infer<typeof formSchema>;

interface DonationFormProps {
  donation?: Donation | null;
  onSubmit: (data: DonationFormData) => void;
  onCancel: () => void;
  campaigns?: Campaign[];
  leads?: Lead[];
  defaultLinkId?: string;
  isReadOnly?: boolean;
}

const TransactionItem = ({ control, index, remove, register, setValue, getValues, canRemove, isReadOnly, mandatoryFields, onScanMatch }: { control: Control<DonationFormData>, index: number, remove: (index: number) => void, register: UseFormRegister<DonationFormData>, setValue: UseFormSetValue<DonationFormData>, getValues: UseFormGetValues<DonationFormData>, canRemove: boolean, isReadOnly: boolean, mandatoryFields: any, onScanMatch?: (scannedData: { senderName?: string; upiId?: string }) => void }) => {
    const { toast } = useToast();
    const [preview, setPreview] = useState<string | null>(null);
    const [isViewerOpen, setIsViewerOpen] = useState(false);
    const [isScanning, setIsScanning] = useState(false);
    const [zoom, setZoom] = useState(1);
    const [rotation, setRotation] = useState(0);

    const fileList = useWatch({ control, name: `transactions.${index}.screenshotFile` });
    const existingUrl = useWatch({ control, name: `transactions.${index}.screenshotUrl` });

    useEffect(() => {
        if (fileList && fileList.length > 0) {
            const file = fileList[0];
            const reader = new FileReader();
            reader.onloadend = () => { setPreview(reader.result as string); };
            reader.readAsDataURL(file);
        } else if (existingUrl) {
            setPreview(existingUrl);
        } else {
            setPreview(null);
        }
    }, [fileList, existingUrl]);
    
    const handleRemoveImage = () => {
        setValue(`transactions.${index}.screenshotFile`, null, { shouldDirty: true });
        setValue(`transactions.${index}.screenshotUrl`, '', { shouldDirty: true });
        setPreview(null);
        setIsViewerOpen(false);
    };
    
    const handleScanScreenshot = async () => {
        const fileList = getValues(`transactions.${index}.screenshotFile`);
        const existingUrl = getValues(`transactions.${index}.screenshotUrl`);
        const source: File | string | undefined = (fileList && fileList.length > 0) ? fileList[0] : existingUrl;

        if (!source) {
            toast({ title: 'No Evidence', description: 'Please upload a payment receipt (image or PDF) first.', variant: 'destructive' });
            return;
        }

        setIsScanning(true);
        try {
            const dataUri = await prepareScanPayload(source);

            const apiResponse = await fetch('/api/scan-payment', { 
                method: 'POST', 
                headers: { 'Content-Type': 'application/json' }, 
                body: JSON.stringify({ photoDataUri: dataUri }) 
            });
            
            if (!apiResponse.ok) {
                throw new Error(await readApiErrorMessage(apiResponse, 'AI payment scan request failed.'));
            }
            const response = await apiResponse.json();
            
            if (response.amount !== undefined && response.amount !== null && Number(response.amount) > 0) {
                setValue(`transactions.${index}.amount`, response.amount, { shouldDirty: true, shouldValidate: true });
            }
            if (response.transactionId) setValue(`transactions.${index}.transactionId`, response.transactionId, { shouldDirty: true, shouldValidate: true });
            if (response.date) {
                const normalizedDate = normalizeIsoDate(response.date) || response.date;
                setValue(`transactions.${index}.date`, normalizedDate, { shouldDirty: true, shouldValidate: true });
            }
            if (response.upiId) setValue(`transactions.${index}.upiId`, response.upiId, { shouldDirty: true, shouldValidate: true });
            if (response.receiverName && !getValues('receiverName')) setValue('receiverName', response.receiverName, { shouldDirty: true, shouldValidate: true });
            if (response.receiverUpiId && !getValues('receiverUpiId')) setValue('receiverUpiId', response.receiverUpiId, { shouldDirty: true, shouldValidate: true });
            if (response.receiverBankDetails && !getValues('receiverBankDetails')) setValue('receiverBankDetails', response.receiverBankDetails, { shouldDirty: true, shouldValidate: true });
            if (response.onlineProvider) {
                setValue('donationType', 'Online Payment', { shouldDirty: true, shouldValidate: true });
                setValue('onlineProvider', response.onlineProvider, { shouldDirty: true, shouldValidate: true });
            }
            
            if (onScanMatch) {
                onScanMatch({
                    senderName: response.senderName,
                    upiId: response.upiId
                });
            }
            toast({ title: 'Scan Successful', description: 'Transaction Details Extracted.', variant: "success"});
        } catch (error: any) {
            toast({ title: 'Scan Failed', description: error.message || 'Error occurred while scanning.', variant: 'destructive'});
        } finally { 
            setIsScanning(false); 
        }
    };

    return (
        <div className="space-y-4 rounded-xl border border-primary/10 bg-primary/[0.02] p-4 relative shadow-sm">
            {!isReadOnly && (
                <Button type="button" variant="ghost" size="icon" className="absolute top-1 right-1 h-7 w-7 text-destructive hover:bg-destructive/10" onClick={() => remove(index)} disabled={!canRemove}>
                    <Trash2 className="h-4 w-4" />
                </Button>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField control={control} name={`transactions.${index}.amount`} render={({ field }) => (
                    <FormItem><FormLabel className="font-bold text-xs text-muted-foreground tracking-tight capitalize">Amount (₹) *</FormLabel><FormControl><Input type="number" placeholder="0.00" {...field} disabled={isReadOnly} className="font-bold font-mono" /></FormControl><FormMessage /></FormItem>
                )}/>
                <FormField control={control} name={`transactions.${index}.date`} render={({ field }) => (
                    <FormItem><FormLabel className="font-bold text-xs text-muted-foreground tracking-tight capitalize">Transaction Date</FormLabel><FormControl><Input type="date" {...field} disabled={isReadOnly} className="font-bold" /></FormControl><FormMessage /></FormItem>
                )}/>
            </div>
             <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                 <FormField control={control} name={`transactions.${index}.transactionId`} render={({ field }) => (
                    <FormItem>
                        <FormLabel className="font-bold text-xs text-muted-foreground tracking-tight capitalize">Reference ID (UPI / UTR)</FormLabel>
                        <FormControl><Input placeholder="Unique ID" {...field} disabled={isReadOnly} className="font-normal" /></FormControl>
                        <FormMessage />
                    </FormItem>
                )}/>
                 <FormField control={control} name={`transactions.${index}.upiId`} render={({ field }) => (
                    <FormItem><FormLabel className="font-bold text-xs text-muted-foreground tracking-tight capitalize">Sender UPI Handle</FormLabel><FormControl><Input placeholder="e.g. name@upi" {...field} disabled={isReadOnly} className="font-normal" /></FormControl><FormMessage /></FormItem>
                )}/>
            </div>
            <div className="space-y-2">
                {!isReadOnly && (
                    <FormField control={control} name={`transactions.${index}.screenshotFile`} render={() => (
                        <FormItem><FormLabel className="font-bold text-xs text-muted-foreground tracking-tight capitalize">Upload Evidence (Image / PDF) {mandatoryFields.screenshot ? '*' : ''}</FormLabel><FormControl><Input id={`tx-screenshot-upload-${index}`} type="file" accept="image/*,application/pdf" {...register(`transactions.${index}.screenshotFile`)} className="font-normal" /></FormControl><FormMessage /></FormItem>
                    )}/>
                )}
                {preview && (() => {
                    const isPdfPreview = preview.startsWith('data:application/pdf') || preview.toLowerCase().includes('.pdf') || Boolean(fileList && fileList.length > 0 && (fileList[0].type === 'application/pdf' || fileList[0].name.toLowerCase().endsWith('.pdf')));
                    const resolvedPreviewUrl = preview.startsWith('http') ? `/api/image-proxy?url=${encodeURIComponent(preview)}` : preview;
                    return (
                    <div className="relative group w-full h-32 rounded-xl border border-primary/10 bg-white shadow-inner overflow-hidden">
                        {isPdfPreview ? (
                            <div className="w-full h-full flex flex-col items-center justify-center bg-slate-50 gap-1.5 text-primary p-3">
                                <FileText className="h-8 w-8" />
                                <span className="text-xs font-bold tracking-tight truncate max-w-full">
                                    {fileList?.[0]?.name || 'PDF Receipt Attached'}
                                </span>
                            </div>
                        ) : (
                            <Image src={resolvedPreviewUrl} alt="Screenshot" fill sizes="(max-width: 768px) 100vw, 300px" className="object-contain" />
                        )}
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                            <Dialog open={isViewerOpen} onOpenChange={setIsViewerOpen}>
                                <DialogTrigger asChild>
                                    <Button type="button" size="icon" variant="outline" className="h-8 w-8 text-white border-white hover:bg-white/20 transition-transform active:scale-95"><ZoomIn className="h-4 w-4" /></Button>
                                </DialogTrigger>
                                <DialogContent className="max-w-4xl max-h-[95vh] flex flex-col p-0 overflow-hidden rounded-[16px] border-primary/10">
                                    <DialogHeader className="px-6 py-4 bg-primary/5 border-b"><DialogTitle className="font-bold text-primary tracking-tight text-sm">Evidence Viewer</DialogTitle></DialogHeader>
                                    <ScrollArea className="flex-1 bg-secondary/20 p-4">
                                        {isPdfPreview ? (
                                            <iframe src={resolvedPreviewUrl} title="PDF Receipt Viewer" className="w-full min-h-[65vh] rounded-lg border bg-white" />
                                        ) : (
                                            <div className="relative min-h-[60vh] w-full flex items-center justify-center">
                                                <Image src={resolvedPreviewUrl} alt="Saboot" fill sizes="100vw" className="object-contain transition-transform origin-center" style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }} unoptimized />
                                            </div>
                                        )}
                                        <ScrollBar orientation="vertical" /><ScrollBar orientation="horizontal" />
                                    </ScrollArea>
                                    <DialogFooter className="sm:justify-center p-4 bg-white border-t flex-wrap gap-2">
                                        {!isPdfPreview && (
                                            <>
                                                <Button variant="outline" size="sm" onClick={() => setZoom(z => Math.min(z * 1.2, 5))} className="font-bold text-primary border-primary/20"><ZoomIn className="mr-2 h-4 w-4"/> Zoom In</Button>
                                                <Button variant="outline" size="sm" onClick={() => setZoom(z => Math.max(z / 1.2, 0.5))} className="font-bold text-primary border-primary/20"><ZoomOut className="mr-2 h-4 w-4"/> Zoom Out</Button>
                                                <Button variant="outline" size="sm" onClick={() => setRotation(r => r + 90)} className="font-bold text-primary border-primary/20"><RotateCw className="mr-2 h-4 w-4"/> Rotate</Button>
                                                <Button variant="outline" size="sm" onClick={() => { setZoom(1); setRotation(0); }} className="font-bold text-primary border-primary/20"><RefreshCw className="mr-2 h-4 w-4"/> Reset</Button>
                                            </>
                                        )}
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                            {!isReadOnly && (
                                <>
                                    <Button type="button" size="icon" variant="outline" onClick={() => document.getElementById(`tx-screenshot-upload-${index}`)?.click()} className="h-8 w-8 text-white border-white hover:bg-white/20 transition-transform active:scale-95"><Replace className="h-4 w-4" /></Button>
                                    <Button type="button" size="icon" variant="destructive" onClick={handleRemoveImage} className="h-8 w-8 transition-transform active:scale-95"><Trash2 className="h-4 w-4" /></Button>
                                </>
                            )}
                        </div>
                    </div>
                    );
                })()}
                 {!isReadOnly && ((fileList && fileList.length > 0) || existingUrl) && (
                    <Button type="button" onClick={handleScanScreenshot} disabled={isScanning} className="w-full mt-2 font-bold bg-primary/10 text-primary hover:bg-primary/20 transition-all active:scale-95 shadow-sm">
                        {isScanning ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ScanLine className="mr-2 h-4 w-4" />}
                        Scan Attachment (Image / PDF) With AI
                    </Button>
                )}
            </div>
        </div>
    )
}

export function DonationForm({ donation, onSubmit, onCancel, campaigns = [], leads = [], defaultLinkId, isReadOnly = false }: DonationFormProps) {
  const { userProfile } = useSession();
  const { paymentSettings } = usePaymentSettings();
  const { isMasterEnabled, canDonorUseGateway } = usePaymentGateways();

  const isStaff = userProfile?.role === 'Super Admin' || userProfile?.role === 'Admin' || userProfile?.role === 'User' || userProfile?.role === 'Staff' || userProfile?.role === 'Member';
  const isDonorUser = !!userProfile && !isStaff;
  const isDonorSelfRecordAllowed = isDonorUser ? (paymentSettings?.isDonorSelfRecordPaymentEnabled !== false) : true;
  const isSubmissionAllowed = isStaff || (isDonorUser ? isDonorSelfRecordAllowed : true);

  const auth = useAuth();
  const { toast } = useToast();
  const firestore = useFirestore();
  const [isSubmitting, setIsSubmitting] = useState(false);
   const [isDonorSearchOpen, setIsDonorSearchOpen] = useState(false);
   const [isVerifying, setIsVerifying] = useState(false);
   const [isVerificationDialogOpen, setIsVerificationDialogOpen] = useState(false);
   const [pendingFormData, setPendingFormData] = useState<DonationFormData | null>(null);

  const configRef = useMemoFirebase(() => (firestore) ? doc(firestore, 'settings', 'donation_config') : null, [firestore]);
  const { data: configSettings } = useDoc<any>(configRef);

  const effectiveVerificationMode = useMemo(() => {
    const rawMode = configSettings?.verificationMode || (configSettings?.isVerificationRequired ? 'Mandatory' : 'Disabled');
    // Per user request: Verified donations make approval optional (bypassable)
    if (rawMode !== 'Disabled' && rawMode !== 'disabled' && donation?.status === 'Verified') {
        return 'Optional';
    }
    return rawMode;
  }, [configSettings, donation?.status]);
  const mandatoryFields = useMemo(() => configSettings?.mandatoryFields || {}, [configSettings]);
  
  const form = useForm<DonationFormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      donorName: donation?.donorName || '',
      donorPhone: donation?.donorPhone || '',
      donorId: donation?.donorId || '',
      receiverName: donation?.receiverName || '',
      receiverUpiId: (donation as any)?.receiverUpiId || '',
      receiverBankDetails: (donation as any)?.receiverBankDetails || '',
      referral: donation?.referral || '',
      amount: donation?.amount || 0,
      donationType: donation?.donationType || 'Online Payment',
      frequency: donation?.frequency || 'One-Time',
      onlineProvider: (donation as any)?.onlineProvider || 'Google Pay',
      donationDate: donation?.donationDate || new Date().toISOString().split('T')[0],
      contributionFromDate: donation?.contributionFromDate || '',
      contributionToDate: donation?.contributionToDate || '',
      status: donation?.status || 'Pending',
      comments: donation?.comments || '',
      suggestions: donation?.suggestions || '',
      isTypeSplit: (donation?.typeSplit?.length ?? 0) > 1,
      typeSplit: donation?.typeSplit && donation.typeSplit.length > 0 ? donation.typeSplit.map(ts => ({...ts, forFundraising: ts.forFundraising ?? false})) : [{ category: 'Sadaqah', amount: donation?.amount || 0, forFundraising: false }],
      transactions: donation?.transactions && donation.transactions.length > 0 ? donation.transactions.map(tx => ({...tx, amount: Number(tx.amount), date: tx.date || (donation?.donationDate || new Date().toISOString().split('T')[0]) })) : [{ id: `tx_${Date.now()}`, amount: donation?.amount || 0, transactionId: (donation as any)?.transactionId, date: donation?.donationDate || new Date().toISOString().split('T')[0] }],
      isSplit: (donation?.linkSplit?.length ?? 0) > 1,
      linkSplit: donation?.linkSplit && donation.linkSplit.length > 0
        ? donation.linkSplit.map(l => ({
            linkId: (!l || l.linkType === 'general' || l.linkId === 'unallocated' || l.linkId === 'unlinked' || !l.linkId)
              ? 'unlinked'
              : `${l.linkType}_${String(l.linkId).replace(/^(campaign|lead)_/, '')}`,
            amount: l.amount
          }))
        : (defaultLinkId ? [{ linkId: defaultLinkId, amount: donation?.amount || 0 }] : [{ linkId: 'unlinked', amount: donation?.amount || 0 }]),
    },
  });

  const { control, watch, setValue, getValues, register, handleSubmit, formState: { isDirty } } = form;
  const { fields: transactionFields, append: appendTransaction, remove: removeTransaction } = useFieldArray({ control, name: "transactions" });
  const { fields: typeSplitFields, append: appendTypeSplit, remove: removeTypeSplit, replace: replaceTypeSplit } = useFieldArray({ control, name: "typeSplit" });
  const { fields: linkSplitFields, append: appendLinkSplit, remove: removeLinkSplit, replace: replaceLinkSplit } = useFieldArray({ control, name: "linkSplit" });

  const [closedInitiativeConfirm, setClosedInitiativeConfirm] = useState<{
    item: { id: string; name: string; status: string; type: 'campaign' | 'lead' };
    onConfirm: () => void;
  } | null>(null);

  const handleInitiativeSelect = (val: string, onChange: (val: string) => void) => {
    if (val === 'unlinked') {
      onChange(val);
      return;
    }
    const [type, id] = val.split('_');
    const targetItem = type === 'campaign' ? campaigns.find(c => c.id === id) : leads.find(l => l.id === id);
    if (targetItem && isCompletedInitiativeStatus(targetItem.status)) {
      setClosedInitiativeConfirm({
        item: { id: targetItem.id, name: targetItem.name, status: targetItem.status || 'Closed', type: type as 'campaign' | 'lead' },
        onConfirm: () => {
          onChange(val);
          setClosedInitiativeConfirm(null);
        }
      });
    } else {
      onChange(val);
    }
  };

  const watchedTransactions = useWatch({ control, name: 'transactions' });
  const isTypeSplit = watch('isTypeSplit');
  const isLinkSplit = watch('isSplit');
  const donorId = watch('donorId');
  const donorPhone = watch('donorPhone');
  const donorName = watch('donorName');
  const watchedDonationType = watch('donationType');

  useEffect(() => {
    const total = watchedTransactions.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
    setValue('amount', total, { shouldValidate: true, shouldDirty: true });
  }, [watchedTransactions, setValue]);

  const totalAmount = watch('amount');

  useEffect(() => {
    if (!isTypeSplit) {
      const currentSplits = getValues('typeSplit');
      const firstCategory = currentSplits.length > 0 ? currentSplits[0].category : 'Sadaqah';
      replaceTypeSplit([{ category: firstCategory, amount: totalAmount, forFundraising: false }]);
    }
  }, [isTypeSplit, totalAmount, replaceTypeSplit, getValues]);
  
  useEffect(() => {
    if (!isLinkSplit) {
      const currentLinks = getValues('linkSplit') || [];
      const firstLink = currentLinks.length > 0 ? currentLinks[0].linkId : (defaultLinkId || 'unlinked');
      replaceLinkSplit([{ linkId: firstLink, amount: totalAmount }]);
    }
  }, [isLinkSplit, totalAmount, replaceLinkSplit, getValues, defaultLinkId]);

  const filteredCampaigns = useMemo(() => {
    return campaigns.filter(c => {
      const isAlreadyLinked = donation?.linkSplit?.some(link => link.linkId === c.id && link.linkType === 'campaign');
      const isDefaultContext = defaultLinkId === `campaign_${c.id}`;
      return isAlreadyLinked || isDefaultContext || c.publicVisibility === 'Published' || isCompletedInitiativeStatus(c.status);
    });
  }, [campaigns, donation, defaultLinkId]);

  const filteredLeads = useMemo(() => {
    return leads.filter(l => {
      const isAlreadyLinked = donation?.linkSplit?.some(link => link.linkId === l.id && link.linkType === 'lead');
      const isDefaultContext = defaultLinkId === `lead_${l.id}`;
      return isAlreadyLinked || isDefaultContext || l.publicVisibility === 'Published' || isCompletedInitiativeStatus(l.status);
    });
  }, [leads, donation, defaultLinkId]);

  const onFormSubmit = async (data: DonationFormData) => {
    if (!isSubmissionAllowed) {
        toast({ title: "Permission Denied", description: "Donation entry self-recording is currently disabled for donor accounts. Please contact our team.", variant: "destructive" });
        return;
    }

    const missingFields: string[] = [];
    Object.entries(mandatoryFields).forEach(([field, isMandatory]) => {
        if (isMandatory) {
            if (field === 'screenshot') {
                const hasScreenshot = data.transactions.some(tx => tx.screenshotUrl || (tx.screenshotFile && tx.screenshotFile.length > 0));
                if (!hasScreenshot) missingFields.push('Transaction Screenshot');
            } else if (!data[field as keyof DonationFormData]) {
                missingFields.push(field);
            }
        }
    });

    if (missingFields.length > 0) {
        toast({ title: "Form Incomplete", description: `Please Fill Required Fields: ${missingFields.join(', ')}`, variant: "destructive" });
        return;
    }

    if (!userProfile) return;

    // Verification Check for Edits
    const isApprovalRequired = effectiveVerificationMode !== 'Disabled' && effectiveVerificationMode !== 'disabled';

    if (donation && isApprovalRequired) {
        setPendingFormData(data);
        setIsVerificationDialogOpen(true);
        return;
    }

    setIsSubmitting(true);
    try {
        if (data.donorId) {
            // Sync multiple UPIs & Phone
            if (data.donorPhone) {
                await syncDonorIdentities(data.donorId, { phone: data.donorPhone });
            }
            for (const tx of data.transactions) {
                if (tx.upiId) {
                    await syncDonorIdentities(data.donorId, { upiId: tx.upiId });
                }
            }
        }
        await onSubmit(data);
    } finally {
        setIsSubmitting(false);
    }
  };

  const handleSelectDonorProfile = (donor: Donor) => {
    setValue('donorName', donor.name, { shouldDirty: true, shouldValidate: true });
    setValue('donorPhone', donor.phone, { shouldDirty: true, shouldValidate: true });
    setValue('donorId', donor.id, { shouldDirty: true });
    toast({ title: 'Identity Verified', variant: 'success' });
  };

  const syncDonorIdentities = async (id: string, details: { phone?: string; upiId?: string }) => {
    if (!firestore || !id) return;
    try {
        const donorRef = doc(firestore, 'donors', id);
        const donorSnap = await getDoc(donorRef);
        if (donorSnap.exists()) {
            const donorData = donorSnap.data() as Donor;
            const updates: any = {};
            
            if (details.upiId) {
                const lowerUpi = details.upiId.toLowerCase().trim();
                const existingUpis = donorData.upiIds || [];
                if (!existingUpis.map(u => u.toLowerCase().trim()).includes(lowerUpi)) {
                    updates.upiIds = arrayUnion(details.upiId);
                }
            }
            
            if (details.phone) {
                const cleanPhone = details.phone.replace(/\D/g, '');
                if (cleanPhone.length >= 10) {
                    const existingPhones = donorData.phones || (donorData.phone ? [donorData.phone] : []);
                    if (!existingPhones.map(p => p.replace(/\D/g, '')).includes(cleanPhone)) {
                        updates.phones = arrayUnion(details.phone);
                    }
                }
            }

            if (Object.keys(updates).length > 0) {
                await updateDoc(donorRef, updates);
                toast({ title: 'Profile Extended', description: 'Updated multiple profile records with new verified handles.', variant: 'info' });
            }
        }
    } catch (e) {
        console.error("Failed to sync donor identities:", e);
    }
  };

  const handleScanMatch = async (scannedData: { senderName?: string; upiId?: string }) => {
    if (!firestore) return;
    setIsVerifying(true);
    try {
        const querySnapshot = await getDocs(query(collection(firestore, 'donors')));
        const donors: Donor[] = [];
        querySnapshot.forEach((doc) => {
            donors.push({ id: doc.id, ...doc.data() } as Donor);
        });

        const matches: Donor[] = [];
        const lowerSenderName = scannedData.senderName?.toLowerCase().trim() || '';
        const lowerUpiId = scannedData.upiId?.toLowerCase().trim() || '';
        
        donors.forEach(d => {
            let isMatch = false;
            if (lowerUpiId && d.upiIds?.some(u => u.toLowerCase().trim() === lowerUpiId)) {
                isMatch = true;
            } else if (lowerSenderName && (d.name || '').toLowerCase().includes(lowerSenderName)) {
                isMatch = true;
            }
            if (isMatch) matches.push(d);
        });

        if (matches.length === 1) {
            const matchedDonor = matches[0];
            setValue('donorId', matchedDonor.id, { shouldDirty: true });
            setValue('donorName', matchedDonor.name, { shouldDirty: true, shouldValidate: true });
            setValue('donorPhone', matchedDonor.phone, { shouldDirty: true, shouldValidate: true });
            toast({ title: 'Donor Auto-Linked', description: `Matched to profile: ${matchedDonor.name}`, variant: 'success' });
            
            await syncDonorIdentities(matchedDonor.id, { upiId: scannedData.upiId });
            
        } else if (matches.length > 1) {
            toast({ title: 'Multiple Profiles Found', description: 'Showing matches for selection.', variant: 'info' });
            if (scannedData.senderName) {
                setValue('donorName', scannedData.senderName, { shouldDirty: true });
            }
            setIsDonorSearchOpen(true);
        } else {
            if (scannedData.senderName && !getValues('donorName')) {
                setValue('donorName', scannedData.senderName, { shouldDirty: true, shouldValidate: true });
            }
            toast({ title: 'No Automatic Match', description: 'No exact donor profile matching the scan details found.', variant: 'info' });
        }
    } catch (err) {
        console.error("Auto matching error:", err);
    } finally {
        setIsVerifying(false);
    }
  };

  const verifyDonorByPhone = useCallback(async () => {
    if (!firestore || !donorPhone || donorPhone.length < 10) return;
    setIsVerifying(true);
    try {
        const q = query(collection(firestore, 'donors'), where('phone', '==', donorPhone), limit(1));
        const snap = await getDocs(q);
        if (!snap.empty) {
            const donor = { id: snap.docs[0].id, ...snap.docs[0].data() } as Donor;
            handleSelectDonorProfile(donor);
        } else {
            toast({ title: 'New Donor Profile', description: 'No Existing Record Found. A New Profile Will Be Created.', variant: 'info' });
        }
    } finally {
        setIsVerifying(false);
    }
  }, [firestore, donorPhone, handleSelectDonorProfile, toast]);

  const handleRegisterDonorProfile = async () => {
    if (!userProfile) return;
    setIsSubmitting(true);
    
    const currentUpis = watchedTransactions.map(tx => tx.upiId).filter(Boolean) as string[];
    
    const res = await createDonorAction({
        name: donorName,
        phone: donorPhone || '',
        status: 'Active',
        upiIds: Array.from(new Set(currentUpis)),
        notes: `Profile Established From Donation Registry.`
    }, { id: userProfile.id, name: userProfile.name });

    if (res.success && res.id) {
        setValue('donorId', res.id, { shouldDirty: true });
        toast({ title: 'Profile Created', description: 'Organization Identity Secured.', variant: 'success' });
    } else {
        toast({ title: 'Creation Failed', description: res.message, variant: 'destructive' });
    }
    setIsSubmitting(false);
  };

  const renderLabel = (label: string, fieldName: string) => (
    <FormLabel className="font-bold text-[10px] text-muted-foreground tracking-tight capitalize">
        {label} {mandatoryFields[fieldName] ? '*' : ''}
    </FormLabel>
  );
  
  return (
    <Form {...form}>
      <form onSubmit={handleSubmit(onFormSubmit)} className="flex flex-col h-full overflow-hidden bg-white">
        <div className="flex-1 min-h-0 relative flex flex-col">
            <ScrollArea className="flex-1 w-full">
                <div className="px-6 py-4 space-y-6 text-primary font-normal pb-24">
                    {!isSubmissionAllowed && (
                        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-3 text-amber-900 shadow-sm">
                            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
                            <div className="text-xs">
                                <p className="font-bold">Self-Recording Disabled</p>
                                <p className="text-amber-700">Manual donation entry self-recording is currently disabled for donor accounts. Please contact the team to log your contribution.</p>
                            </div>
                        </div>
                    )}

                    <FormField control={control} name="amount" render={({ field }) => (
                        <FormItem><FormLabel className="font-bold text-primary tracking-tight capitalize">Total Donation Amount (₹) *</FormLabel><FormControl><Input type="number" {...field} readOnly className="bg-primary/5 font-bold font-mono text-xl text-primary" /></FormControl><FormDescription className="font-normal text-[10px] opacity-70 italic">Calculated Sum Of All Transactions Below.</FormDescription><FormMessage /></FormItem>
                    )}/>

                    <div className="space-y-4 rounded-xl border border-primary/10 p-4 bg-white shadow-sm">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-primary tracking-tight">Transaction Details</h3>
                            {!isReadOnly && (
                                <div className="flex gap-2">
                                    <Button type="button" variant="outline" size="sm" onClick={() => setIsDonorSearchOpen(true)} className="h-8 font-bold border-primary/20 text-primary active:scale-95 transition-transform">
                                        <Search className="mr-2 h-3.5 w-3.5"/> Find Donor Profile
                                    </Button>
                                </div>
                            )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <FormField control={control} name="donationType" render={({ field }) => (
                                <FormItem>
                                    {renderLabel('Payment Method', 'donationType')}
                                    <Select onValueChange={field.onChange} value={field.value || ''} disabled={isReadOnly || !isSubmissionAllowed}>
                                        <FormControl>
                                            <SelectTrigger className="font-bold">
                                                <SelectValue placeholder="Select Method" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent className="rounded-[12px] shadow-dropdown border-primary/10">
                                            <SelectItem value="Online Payment" disabled={!isMasterEnabled || (isDonorUser && !canDonorUseGateway)} className="font-normal">
                                                Online (Digital) {!isMasterEnabled ? '(Gateway Inactive)' : (isDonorUser && !canDonorUseGateway) ? '(Disabled for Donors)' : ''}
                                            </SelectItem>
                                            <SelectItem value="Cash" disabled={isDonorUser && !isDonorSelfRecordAllowed} className="font-normal">
                                                Cash (Physical) {isDonorUser && !isDonorSelfRecordAllowed ? '(Disabled for Donors)' : ''}
                                            </SelectItem>
                                            <SelectItem value="Check" disabled={isDonorUser && !isDonorSelfRecordAllowed} className="font-normal">Check</SelectItem>
                                            <SelectItem value="Other" disabled={isDonorUser && !isDonorSelfRecordAllowed} className="font-normal">Other</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                            )}/>
                            <FormField control={control} name="frequency" render={({ field }) => (
                                <FormItem>
                                    {renderLabel('Donation Frequency', 'frequency')}
                                    <Select onValueChange={field.onChange} value={field.value || 'One-Time'} disabled={isReadOnly || !isSubmissionAllowed}>
                                        <FormControl>
                                            <SelectTrigger className="font-bold">
                                                <SelectValue placeholder="Select Frequency" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent className="rounded-[12px] shadow-dropdown border-primary/10">
                                            <SelectItem value="One-Time" className="font-bold">One-Time Contribution</SelectItem>
                                            <SelectItem value="Monthly" className="font-bold text-primary">Monthly Subscription</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                            )}/>
                        </div>
                        {watchedDonationType === 'Online Payment' && (
                            <FormField control={control} name="onlineProvider" render={({ field }) => (
                                <FormItem>{renderLabel('Online Gateway/App', 'onlineProvider')}<Select onValueChange={field.onChange} value={field.value || ''} disabled={isReadOnly}><FormControl><SelectTrigger className="font-bold"><SelectValue placeholder="Select Gateway/App" /></SelectTrigger></FormControl><SelectContent className="rounded-[12px] shadow-dropdown border-primary/10"><SelectItem value="Google Pay" className="font-normal">Google Pay (GPay)</SelectItem><SelectItem value="PhonePe" className="font-normal">PhonePe</SelectItem><SelectItem value="Paytm" className="font-normal">Paytm</SelectItem><SelectItem value="Amazon Pay" className="font-normal">Amazon Pay</SelectItem><SelectItem value="WhatsApp Pay" className="font-normal">WhatsApp Pay</SelectItem><SelectItem value="Bank Transfer" className="font-normal">Direct Bank Transfer</SelectItem><SelectItem value="Other" className="font-normal">Other UPI / Digital Wallet</SelectItem></SelectContent></Select><FormMessage /></FormItem>
                            )}/>
                        )}
                        <div className="space-y-4">
                            {transactionFields.map((field, index) => (
                                <TransactionItem key={field.id} control={control} index={index} register={register} setValue={setValue} getValues={getValues} remove={removeTransaction} canRemove={transactionFields.length > 1} isReadOnly={isReadOnly} mandatoryFields={mandatoryFields} onScanMatch={handleScanMatch} />
                            ))}
                        </div>
                        {!isReadOnly && (
                            <Button type="button" variant="outline" size="sm" onClick={() => appendTransaction({ id: `tx_${Date.now()}`, amount: 0, transactionId: '', date: new Date().toISOString().split('T')[0], upiId: '' })} className="font-bold text-primary border-primary/20 transition-transform active:scale-95 shadow-none w-full"><Plus className="mr-2 h-4 w-4"/> Add Another Transaction</Button>
                        )}
                    </div>
                    
                    <Separator className="bg-primary/10" />
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                        <FormField control={control} name="donorName" render={({ field }) => (
                            <FormItem>
                                <div className="flex items-center justify-between">
                                    {renderLabel('Donor Name', 'donorName')}
                                    {donorId ? (
                                        <Badge variant="eligible" className="h-4 text-[8px] font-black capitalize"><ShieldCheck className="h-2.5 w-2.5 mr-1"/> Verified Profile</Badge>
                                    ) : !isReadOnly && donorName.length > 2 && (
                                        <Button type="button" variant="link" onClick={handleRegisterDonorProfile} className="h-4 text-[8px] font-black capitalize p-0 text-primary underline">Register Profile</Button>
                                    )}
                                </div>
                                <FormControl><Input placeholder="Full Name" {...field} disabled={isReadOnly} className="font-bold text-primary"/></FormControl>
                                <FormMessage />
                            </FormItem>
                        )}/>
                        <FormField control={control} name="donorPhone" render={({ field }) => (
                            <FormItem>
                                {renderLabel('Phone Number', 'donorPhone')}
                                <div className="flex gap-2">
                                    <div className="w-24 shrink-0">
                                        <Select 
                                            defaultValue="+91" 
                                            value={field.value?.startsWith('+') ? field.value.slice(0, 3) : '+91'}
                                            onValueChange={(val) => {
                                                const currentNumber = field.value?.replace(/^\+\d{2}/, '') || '';
                                                field.onChange(val + currentNumber);
                                            }}
                                            disabled={isReadOnly}
                                        >
                                            <SelectTrigger className="font-bold">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent className="rounded-xl shadow-dropdown">
                                                <SelectItem value="+91">🇮🇳 +91</SelectItem>
                                                <SelectItem value="+1">🇺🇸 +1</SelectItem>
                                                <SelectItem value="+44">🇬🇧 +44</SelectItem>
                                                <SelectItem value="+971">🇦🇪 +971</SelectItem>
                                                <SelectItem value="+966">🇸🇦 +966</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <FormControl>
                                        <Input 
                                            placeholder="Number" 
                                            {...field} 
                                            value={field.value?.startsWith('+') ? field.value.slice(3) : field.value || ''} 
                                            onChange={(e) => {
                                                const prefix = field.value?.startsWith('+') ? field.value.slice(0, 3) : '+91';
                                                const val = e.target.value.replace(/\D/g, '');
                                                field.onChange(prefix + val);
                                            }}
                                            disabled={isReadOnly} 
                                            className="font-mono text-primary flex-1" 
                                        />
                                    </FormControl>
                                    {!isReadOnly && !donorId && (donorPhone?.length || 0) >= 10 && (
                                        <Button type="button" variant="secondary" size="sm" onClick={verifyDonorByPhone} disabled={isVerifying} className="h-10 font-bold px-3">
                                            {isVerifying ? <Loader2 className="h-4 w-4 animate-spin"/> : <CheckCircle2 className="h-4 w-4"/>}
                                        </Button>
                                    )}
                                </div>
                                <FormMessage />
                            </FormItem>
                        )}/>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                        <FormField control={control} name="receiverName" render={({ field }) => (
                            <FormItem>{renderLabel('Receiver (Member Name)', 'receiverName')}<FormControl><Input placeholder="Organization Member" {...field} disabled={isReadOnly} className="font-normal text-primary"/></FormControl><FormMessage /></FormItem>
                        )}/>
                        <FormField control={control} name="receiverUpiId" render={({ field }) => (
                            <FormItem>{renderLabel('Receiver UPI ID', 'receiverUpiId')}<FormControl><Input placeholder="receiver@upi" {...field} disabled={isReadOnly} className="font-mono text-primary"/></FormControl><FormMessage /></FormItem>
                        )}/>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                        <FormField control={control} name="receiverBankDetails" render={({ field }) => (
                            <FormItem>{renderLabel('Receiver Bank Details', 'receiverBankDetails')}<FormControl><Input placeholder="Account #, IFSC Code" {...field} disabled={isReadOnly} className="font-normal text-primary"/></FormControl><FormMessage /></FormItem>
                        )}/>
                        <FormField control={control} name="referral" render={({ field }) => (
                            <FormItem>{renderLabel('Referral Source', 'referral')}<FormControl><Input placeholder="Who Referred The Donor" {...field} disabled={isReadOnly} className="font-normal text-primary"/></FormControl><FormMessage /></FormItem>
                        )}/>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                        <FormField control={control} name="donationDate" render={({ field }) => (
                            <FormItem>{renderLabel('Donation Date', 'donationDate')}<FormControl><Input type="date" {...field} disabled={isReadOnly} className="font-bold text-primary"/></FormControl><FormMessage /></FormItem>
                        )}/>
                        <FormField control={control} name="status" render={({ field }) => (
                            <FormItem>{renderLabel('Verification Status', 'status')}<Select onValueChange={field.onChange} defaultValue={field.value} disabled={isReadOnly}><FormControl><SelectTrigger className="font-bold"><SelectValue/></SelectTrigger></FormControl><SelectContent className="rounded-[12px] shadow-dropdown border-primary/10"><SelectItem value="Pending" className="font-normal">Pending Review</SelectItem><SelectItem value="Verified" className="font-normal text-primary">Verified (Secured)</SelectItem><SelectItem value="Canceled" className="font-normal text-destructive">Canceled</SelectItem><SelectItem value="Rejected" className="font-normal text-destructive">Rejected</SelectItem></SelectContent></Select><FormMessage /></FormItem>
                        )}/>
                    </div>
                    
                    <div className="space-y-4 rounded-xl border border-primary/10 p-4 bg-white shadow-sm">
                        <FormField control={control} name="isTypeSplit" render={({ field }) => (
                            <FormItem className="flex flex-row items-center space-x-2 space-y-0"><FormControl><Checkbox checked={field.value === true} onCheckedChange={(val) => field.onChange(val === true)} disabled={isReadOnly}/></FormControl><FormLabel className="font-bold text-primary cursor-pointer tracking-tight">Split By Designation (Category)</FormLabel></FormItem>
                        )}/>
                    {isTypeSplit ? (
                        <div className="space-y-4 animate-fade-in-up">
                            <div className="border border-primary/5 rounded-xl overflow-hidden bg-primary/[0.01]">
                                <ScrollArea className="w-full">
                                    <div className="min-w-[600px]">
                                        <Table>
                                            <TableHeader className="bg-primary/5"><TableRow><TableHead className="font-bold text-primary text-xs tracking-tight capitalize">Category Designation</TableHead><TableHead className="font-bold text-primary text-xs tracking-tight capitalize">Amount (₹)</TableHead><TableHead className="text-right font-bold text-primary text-xs tracking-tight pr-4 capitalize">Action</TableHead></TableRow></TableHeader>
                                            <TableBody>
                                                {typeSplitFields.map((field, index) => (
                                                    <TableRow key={field.id} className="hover:bg-primary/[0.02] border-b border-primary/5">
                                                        <TableCell><FormField control={control} name={`typeSplit.${index}.category`} render={({ field }) => (<Select onValueChange={field.onChange} defaultValue={field.value} disabled={isReadOnly}><FormControl><SelectTrigger className="font-bold border-none bg-transparent shadow-none h-8"><SelectValue/></SelectTrigger></FormControl><SelectContent className="rounded-[12px] shadow-dropdown">{donationCategories.map(cat => <SelectItem key={cat} value={cat} className="font-normal">{cat}</SelectItem>)}</SelectContent></Select>)}/>{watch(`typeSplit.${index}.category`) === 'Zakat' && <FormField control={control} name={`typeSplit.${index}.forFundraising`} render={({ field: checkboxField }) => (<div className="flex items-center space-x-2 px-2 mt-1"><Checkbox checked={checkboxField.value === true} onCheckedChange={(val) => checkboxField.onChange(val === true)} disabled={isReadOnly}/><Label className="text-xs font-bold text-muted-foreground tracking-tight capitalize">Include In Fundraising Goal</Label></div>)}/>}</TableCell>
                                                        <TableCell><FormField control={control} name={`typeSplit.${index}.amount`} render={({ field }) => (<FormControl><Input type="number" placeholder="0.00" {...field} disabled={isReadOnly} className="border-none bg-transparent shadow-none font-bold font-mono h-8 text-primary"/></FormControl>)}/></TableCell>
                                                        <TableCell className="text-right pr-4">{!isReadOnly && <Button type="button" variant="ghost" size="icon" onClick={() => removeTypeSplit(index)} disabled={typeSplitFields.length <= 1} className="h-8 w-8 text-destructive transition-transform hover:scale-110"><Trash2 className="h-4 w-4"/></Button>}</TableCell>
                                                    </TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                    </div>
                                    <ScrollBar orientation="horizontal" className="h-1.5" />
                                </ScrollArea>
                            </div>
                            {!isReadOnly && <Button type="button" variant="outline" size="sm" onClick={() => appendTypeSplit({ category: 'Sadaqah', amount: 0, forFundraising: false })} className="font-bold text-primary border-primary/20 transition-transform active:scale-95 shadow-none w-full"><Plus className="mr-2 h-4 w-4"/> Add Another Designation</Button>}
                        </div>
                    ) : (
                        <div className="pl-6 space-y-4">
                            <FormField control={control} name={`typeSplit.0.category`} render={({ field }) => (
                                <FormItem>{renderLabel('Fund Designation', 'typeSplit.0.category')}<Select onValueChange={field.onChange} defaultValue={field.value} disabled={isReadOnly}><FormControl><SelectTrigger className="font-bold"><SelectValue/></SelectTrigger></FormControl><SelectContent className="rounded-[12px] shadow-dropdown border-primary/10">{donationCategories.map(cat => <SelectItem key={cat} value={cat} className="font-normal">{cat}</SelectItem>)}</SelectContent></Select><FormMessage /></FormItem>
                            )}/>
                            {watch(`typeSplit.0.category`) === 'Zakat' && (
                                <FormField control={control} name={`typeSplit.0.forFundraising`} render={({ field: checkboxField }) => (
                                    <div className="flex items-center space-x-2 animate-fade-in-zoom">
                                        <Checkbox id="goal-contribution-single" checked={checkboxField.value === true} onCheckedChange={(val) => checkboxField.onChange(val === true)} disabled={isReadOnly}/>
                                        <Label htmlFor="goal-contribution-single" className="text-xs font-bold text-primary tracking-tight cursor-pointer">Include This Zakat In Fundraising Goal Progress</Label>
                                    </div>
                                )}/>
                            )}
                        </div>
                    )}
                    </div>
                    
                    {watch(`typeSplit.0.category`) === 'Monthly Contribution' && (
                    <div className="space-y-4 rounded-xl border border-primary/10 p-4 bg-white shadow-sm animate-fade-in-zoom">
                        <h3 className="text-sm font-bold text-primary tracking-tight">Subscription Cycle</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                        <FormField control={control} name="contributionFromDate" render={({ field }) => (
                            <FormItem>{renderLabel('From Date', 'contributionFromDate')}<FormControl><Input type="date" {...field} disabled={isReadOnly} className="font-bold text-primary"/></FormControl></FormItem>
                        )}/>
                        <FormField control={control} name="contributionToDate" render={({ field }) => (
                            <FormItem>{renderLabel('To Date', 'contributionToDate')}<FormControl><Input type="date" {...field} disabled={isReadOnly} className="font-bold text-primary"/></FormControl></FormItem>
                        )}/>
                        </div>
                    </div>
                    )}

                    <div className="space-y-4 rounded-xl border border-primary/10 p-4 bg-white shadow-sm">
                        <FormField control={control} name="isSplit" render={({ field }) => (
                            <FormItem className="flex flex-row items-center space-x-2 space-y-0"><FormControl><Checkbox checked={field.value === true} onCheckedChange={(val) => field.onChange(val === true)} disabled={isReadOnly}/></FormControl><FormLabel className="font-bold text-primary cursor-pointer tracking-tight">Split Contribution Across Multiple Initiatives</FormLabel></FormItem>
                        )}/>
                    {isLinkSplit ? (
                        <div className="space-y-4 animate-fade-in-up">
                            <div className="border border-primary/5 rounded-xl overflow-hidden bg-primary/[0.01]">
                                <ScrollArea className="w-full">
                                    <div className="min-w-[600px]">
                                        <Table>
                                            <TableHeader className="bg-primary/5"><TableRow><TableHead className="font-bold text-primary text-xs tracking-tight capitalize">Initiative Target</TableHead><TableHead className="font-bold text-primary text-xs tracking-tight capitalize">Amount (₹)</TableHead><TableHead className="text-right font-bold text-primary text-xs tracking-tight pr-4 capitalize">Action</TableHead></TableRow></TableHeader>
                                            <TableBody>
                                                {linkSplitFields.map((field, index) => (
                                                    <TableRow key={field.id} className="hover:bg-primary/[0.02] border-b border-primary/5">
                                                        <TableCell><FormField control={control} name={`linkSplit.${index}.linkId`} render={({ field }) => (<Select onValueChange={(val) => handleInitiativeSelect(val, field.onChange)} value={field.value} defaultValue={field.value} disabled={isReadOnly}><FormControl><SelectTrigger className="font-bold border-none bg-transparent shadow-none min-w-[200px] h-8"><SelectValue placeholder="Select target..."/></SelectTrigger></FormControl><SelectContent className="rounded-[12px] shadow-dropdown border-primary/10"><SelectItem value="unlinked" className="font-normal italic">-- Unallocated / General Fund --</SelectItem><SelectGroup><SelectLabel className="font-black text-primary/40 text-xs tracking-widest px-2 capitalize">Campaigns</SelectLabel>{filteredCampaigns.map(c => <SelectItem key={c.id} value={`campaign_${c.id}`} className="font-normal">{c.name}{c.caseId ? ` (Case ID: ${c.caseId})` : ''}{isCompletedInitiativeStatus(c.status) ? ` [${c.status}]` : ''}</SelectItem>)}</SelectGroup><SelectGroup><Separator className="my-1 opacity-10"/><SelectLabel className="font-black text-primary/40 text-xs tracking-widest px-2 capitalize">Appeals</SelectLabel>{filteredLeads.map(l => <SelectItem key={l.id} value={`lead_${l.id}`} className="font-normal">{l.name}{l.caseId ? ` (Case ID: ${l.caseId})` : ''}{isCompletedInitiativeStatus(l.status) ? ` [${l.status}]` : ''}</SelectItem>)}</SelectGroup></SelectContent></Select>)}/></TableCell>
                                                        <TableCell><FormField control={control} name={`linkSplit.${index}.amount`} render={({ field }) => (<FormControl><Input type="number" placeholder="0.00" {...field} disabled={isReadOnly} className="border-none bg-transparent shadow-none font-bold font-mono h-8 text-primary"/></FormControl>)}/></TableCell>
                                                        <TableCell className="text-right pr-4">{!isReadOnly && <Button type="button" variant="ghost" size="icon" onClick={() => removeLinkSplit(index)} disabled={linkSplitFields.length <= 1} className="h-8 w-8 text-destructive transition-transform hover:scale-110"><Trash2 className="h-4 w-4"/></Button>}</TableCell>
                                                    </TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                    </div>
                                    <ScrollBar orientation="horizontal" className="h-1.5" />
                                </ScrollArea>
                            </div>
                            {!isReadOnly && <Button type="button" variant="outline" size="sm" onClick={() => appendLinkSplit({ linkId: 'unlinked', amount: 0 })} className="font-bold text-primary border-primary/20 transition-transform active:scale-95 shadow-none w-full"><Plus className="mr-2 h-4 w-4"/> Allocate To Another Project</Button>}
                        </div>
                    ) : (
                        <FormField control={control} name={`linkSplit.0.linkId`} render={({ field }) => (
                            <FormItem className="pl-6">{renderLabel('Allocate Funds To', 'linkSplit.0.linkId')}<Select onValueChange={(val) => handleInitiativeSelect(val, field.onChange)} value={field.value} defaultValue={field.value} disabled={isReadOnly}><FormControl><SelectTrigger className="font-bold text-primary"><SelectValue placeholder="Unallocated / General Fund"/></SelectTrigger></FormControl><SelectContent className="rounded-[12px] shadow-dropdown border-primary/10"><SelectItem value="unlinked" className="font-normal italic">-- Unallocated / Organization Fund --</SelectItem><SelectGroup><SelectLabel className="font-black text-primary/40 text-xs tracking-widest px-2 capitalize">Campaigns</SelectLabel>{filteredCampaigns.map(c => <SelectItem key={c.id} value={`campaign_${c.id}`} className="font-normal">{c.name}{c.caseId ? ` (Case ID: ${c.caseId})` : ''}{isCompletedInitiativeStatus(c.status) ? ` [${c.status}]` : ''}</SelectItem>)}</SelectGroup><SelectGroup><Separator className="my-1 opacity-10"/><SelectLabel className="font-black text-primary/40 text-xs tracking-widest px-2 capitalize">Appeals</SelectLabel>{filteredLeads.map(l => <SelectItem key={l.id} value={`lead_${l.id}`} className="font-normal">{l.name}{l.caseId ? ` (Case ID: ${l.caseId})` : ''}{isCompletedInitiativeStatus(l.status) ? ` [${l.status}]` : ''}</SelectItem>)}</SelectGroup></SelectContent></Select></FormItem>
                        )}/>
                    )}
                    </div>

                    <div className="space-y-6">
                        <FormField control={control} name="comments" render={({ field }) => (
                            <FormItem>{renderLabel('Donor Remarks', 'comments')}<FormControl><Textarea placeholder="Any Specific Instructions From The Donor..." {...field} disabled={isReadOnly} className="font-normal text-primary" /></FormControl></FormItem>
                        )}/>
                        <FormField control={control} name="suggestions" render={({ field }) => (
                            <FormItem>{renderLabel('Team Insights', 'suggestions')}<FormControl><Textarea placeholder="Verification Notes Or Recommendations..." {...field} disabled={isReadOnly} className="font-normal text-primary" /></FormControl></FormItem>
                        )}/>
                    </div>
                </div>
                <ScrollBar orientation="vertical" />
                <ScrollBar orientation="horizontal" />
            </ScrollArea>
        </div>

        {!isReadOnly && (
            <div className="flex flex-col sm:flex-row justify-end gap-3 pt-6 sticky bottom-0 bg-background/95 backdrop-blur-sm p-4 border-t z-50 shrink-0">
                <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting} className="w-full sm:w-auto font-bold text-primary border-primary/20 transition-transform active:scale-95">Discard</Button>
                <Button type="submit" disabled={isSubmitting || (!!donation && !isDirty) || !isSubmissionAllowed} className="w-full sm:w-auto font-bold px-10 transition-transform active:scale-95 shadow-md">
                    {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                    {isSubmitting ? 'Securing Registry...' : 'Finalize Record'}
                </Button>
            </div>
        )}
      </form>
      <DonorSearchDialog 
        open={isDonorSearchOpen} 
        onOpenChange={setIsDonorSearchOpen} 
        onSelectDonor={handleSelectDonorProfile} 
        currentFormData={{
            name: donorName,
            phone: donorPhone,
            upiIds: watchedTransactions.map(t => t.upiId).filter(Boolean) as string[]
        }}
      />
      {userProfile && pendingFormData && (
        <VerificationRequestDialog
            isOpen={isVerificationDialogOpen}
            onOpenChange={setIsVerificationDialogOpen}
            isOptional={effectiveVerificationMode.toLowerCase() === 'optional'}
            minApprovals={configSettings?.minApprovalsRequired || 1}
            authorizedVerifiers={configSettings?.authorizedVerifiers}
            onBypass={async () => {

                setIsSubmitting(true);
                try {
                    await onSubmit(pendingFormData);
                } finally {
                    setIsSubmitting(false);
                }
            }}
            user={{ id: userProfile.id, name: userProfile.name }}
            onSuccess={() => {
                onCancel();
            }}
            payload={{
                module: 'donations',
                targetId: donation?.id || '',
                targetCollection: 'donations',
                description: `Update donation record for ${pendingFormData.donorName} (₹${pendingFormData.amount})`,
                originalValue: donation || {},
                newValue: pendingFormData,
                revalidatePath: '/donations'
            }}
        />
      )}
      <Dialog open={!!closedInitiativeConfirm} onOpenChange={(open) => { if (!open) setClosedInitiativeConfirm(null); }}>
        <DialogContent className="max-w-md rounded-[16px] border-primary/10 shadow-2xl p-0 overflow-hidden">
          <DialogHeader className="bg-amber-50 p-6 border-b border-amber-100">
            <DialogTitle className="text-lg font-bold text-amber-900 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" /> Confirm Closed Initiative Linking
            </DialogTitle>
            <DialogDescription className="text-xs text-amber-800/80 mt-1 font-medium">
              This initiative is currently marked as <span className="font-bold text-amber-900">[{closedInitiativeConfirm?.item.status}]</span>.
            </DialogDescription>
          </DialogHeader>
          <div className="p-6 text-sm font-medium text-primary/80 space-y-3 bg-white">
            <p>
              Do you still want to apply and link this donation to <strong className="text-primary">{closedInitiativeConfirm?.item.name}</strong>?
            </p>
            <p className="text-xs text-muted-foreground bg-amber-50/50 p-3 rounded-lg border border-amber-100">
              Note: Linking will add this donation to the collected financial records for this closed {closedInitiativeConfirm?.item.type}.
            </p>
          </div>
          <DialogFooter className="p-4 bg-gray-50 border-t flex justify-end gap-2">
            <Button variant="outline" onClick={() => setClosedInitiativeConfirm(null)} className="font-bold border-primary/20">
              Cancel
            </Button>
            <Button onClick={() => closedInitiativeConfirm?.onConfirm()} className="font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-md">
              Yes, Link Donation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Form>
  );
}
