
'use client';

import { useEffect, useState, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Image from 'next/image';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Beneficiary, ItemCategory, RationItem } from '@/lib/types';
import { Loader2, Edit, Trash2, FileIcon, Replace, ScanLine, Save, X, Landmark } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Form,
  FormControl,
  FormDescription,
  FormItem,
  FormLabel,
  FormMessage,
  FormField,
} from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import Resizer from 'react-image-file-resizer';
import { useFirestore, useMemoFirebase, useDoc, doc, storageRef, uploadBytes, getDownloadURL } from '@/firebase';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { VerificationRequestDialog } from './verification-request-dialog';
import { useSession } from '@/hooks/use-session';
import { prepareScanPayload, readApiErrorMessage, normalizeIsoDate } from '@/lib/client-scan-helper';

const numericOptional = z.preprocess(
  (val) => (val === "" || val === null || val === undefined ? undefined : val),
  z.coerce.number().optional()
);

const formSchema = z.object({
  name: z.string().min(2, { message: 'Name Must Be At Least 2 Characters.' }),
  address: z.string().optional(),
  phone: z.string().optional(),
  age: numericOptional,
  occupation: z.string().optional(),
  members: numericOptional,
  earningMembers: numericOptional,
  male: numericOptional,
  female: numericOptional,
  gender: z.string().optional(),
  dob: z.string().optional(),
  panNumber: z.string().optional(),
  idProofType: z.string().optional(),
  idNumber: z.string().optional(),
  idProofFile: z.any().optional(),
  idProofDeleted: z.boolean().optional(),
  aadhaarNumber: z.string().optional(),
  aadhaarName: z.string().optional(),
  aadhaarDob: z.string().optional(),
  aadhaarGender: z.string().optional(),
  aadhaarAddress: z.string().optional(),
  aadhaarProofFile: z.any().optional(),
  referralBy: z.string().optional(),
  kitAmount: z.coerce.number().optional(),
  status: z.enum(['Given', 'Pending', 'Hold', 'Need More Details', 'Verified']).default('Pending'),
  notes: z.string().optional(),
  isEligibleForZakat: z.boolean().default(false),
  zakatAllocation: numericOptional,
  bankDetails: z.array(z.object({
    bankName: z.string(),
    accountNumber: z.string(),
    ifscCode: z.string(),
  })).optional(),
  upiIds: z.array(z.string()).optional(),
});

export type BeneficiaryFormData = z.infer<typeof formSchema>;

interface BeneficiaryFormProps {
  beneficiary?: Beneficiary | null;
  onSubmit: (data: BeneficiaryFormData, masterIdOrEvent?: string | React.BaseSyntheticEvent) => void;
  onCancel: () => void;
  itemCategories: ItemCategory[];
  kitAmountLabel?: string;
  defaultKitAmount?: number;
  isReadOnly?: boolean;
  isSubmitting?: boolean;
  isLoading?: boolean;
  hideZakatInfo?: boolean;
  hideZakatAllocation?: boolean;
  isSessionLoading?: boolean;
  hideKitAmount?: boolean;
}

export function BeneficiaryForm({ 
    beneficiary, 
    onSubmit, 
    onCancel, 
    itemCategories, 
    kitAmountLabel: kitAmountLabelProp,
    defaultKitAmount,
    isReadOnly = false, 
    isSubmitting = false, 
    isLoading = false, 
    hideZakatInfo = false,
    hideZakatAllocation = false,
    isSessionLoading = false,
    hideKitAmount = false,
}: BeneficiaryFormProps) {
    const isEditing = !!beneficiary?.id;
    const { toast } = useToast();
    const firestore = useFirestore();

    const configRef = useMemoFirebase(() => (firestore) ? doc(firestore, 'settings', 'beneficiary_config') : null, [firestore]);
    const { data: configSettings } = useDoc<any>(configRef);
    const mandatoryFields = useMemo(() => configSettings?.mandatoryFields || {}, [configSettings]);

    const { userProfile } = useSession();
    const [isVerificationDialogOpen, setIsVerificationDialogOpen] = useState(false);
    const [pendingFormData, setPendingFormData] = useState<BeneficiaryFormData | null>(null);

    const isMasterForm = hideKitAmount;
    const kitAmountLabel = kitAmountLabelProp || 'Required Amount (₹)';

    const form = useForm<BeneficiaryFormData>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            name: beneficiary?.name || '',
            address: beneficiary?.address || '',
            phone: beneficiary?.phone ? beneficiary.phone.replace(/\D/g, '').slice(-10) : '',
            age: beneficiary?.age || undefined,
            occupation: beneficiary?.occupation || '',
            members: beneficiary?.members || 1,
            earningMembers: beneficiary?.earningMembers || 0,
            male: beneficiary?.male || 0,
            female: beneficiary?.female || 0,
            gender: beneficiary?.gender || '',
            dob: beneficiary?.dob || '',
            panNumber: beneficiary?.panNumber || '',
            idProofType: beneficiary?.idProofType || '',
            idNumber: beneficiary?.idNumber || '',
            aadhaarNumber: beneficiary?.aadhaarNumber || '',
            aadhaarName: beneficiary?.aadhaarName || '',
            aadhaarDob: beneficiary?.aadhaarDob || '',
            aadhaarGender: beneficiary?.aadhaarGender || '',
            aadhaarAddress: beneficiary?.aadhaarAddress || '',
            referralBy: beneficiary?.referralBy || '',
            kitAmount: beneficiary?.kitAmount ?? defaultKitAmount ?? 0,
            status: beneficiary?.status || 'Pending',
            notes: beneficiary?.notes || '',
            isEligibleForZakat: beneficiary?.isEligibleForZakat || false,
            zakatAllocation: beneficiary?.zakatAllocation || 0,
            bankDetails: beneficiary?.bankDetails || [{ bankName: '', accountNumber: '', ifscCode: '' }],
            upiIds: beneficiary?.upiIds || [''],
            idProofDeleted: false,
        },
    });

    const { control, handleSubmit, watch, setValue, getValues, register, formState: { isDirty }, reset } = form;
    
    useEffect(() => {
        if (beneficiary) {
            reset({
                name: beneficiary.name || '',
                address: beneficiary.address || '',
                phone: beneficiary.phone ? beneficiary.phone.replace(/\D/g, '').slice(-10) : '',
                age: beneficiary.age || undefined,
                occupation: beneficiary.occupation || '',
                members: beneficiary.members || 1,
                earningMembers: beneficiary.earningMembers || 0,
                male: beneficiary.male || 0,
                female: beneficiary.female || 0,
                gender: beneficiary.gender || '',
                dob: beneficiary.dob || '',
                panNumber: beneficiary.panNumber || '',
                idProofType: beneficiary.idProofType || '',
                idNumber: beneficiary.idNumber || '',
                aadhaarNumber: beneficiary.aadhaarNumber || '',
                aadhaarName: beneficiary.aadhaarName || '',
                aadhaarDob: beneficiary.aadhaarDob || '',
                aadhaarGender: beneficiary.aadhaarGender || '',
                aadhaarAddress: beneficiary.aadhaarAddress || '',
                referralBy: beneficiary.referralBy || '',
                kitAmount: beneficiary.kitAmount ?? defaultKitAmount ?? 0,
                status: beneficiary.status || 'Pending',
                notes: beneficiary.notes || '',
                isEligibleForZakat: beneficiary.isEligibleForZakat || false,
                zakatAllocation: beneficiary.zakatAllocation || 0,
                bankDetails: beneficiary.bankDetails || [{ bankName: '', accountNumber: '', ifscCode: '' }],
                upiIds: beneficiary.upiIds || [''],
                idProofDeleted: false,
            });
        }
    }, [beneficiary, reset, defaultKitAmount]);

    const [isScanning, setIsScanning] = useState(false);
    const idProofFile = watch('idProofFile');
    const [preview, setPreview] = useState<string | null>(beneficiary?.idProofUrl || null);
    const membersValue = watch('members');
    const isEligibleForZakat = watch('isEligibleForZakat');

    useEffect(() => {
        if (!isEligibleForZakat && getValues('zakatAllocation') !== 0) {
            setValue('zakatAllocation', 0, { shouldDirty: true });
        }
    }, [isEligibleForZakat, setValue, getValues]);

    useEffect(() => {
        if (isReadOnly) return;
        const calculateTotal = (items: RationItem[]) => items.reduce((sum, item) => sum + (Number(item.price) || 0), 0);
        const isRationStyle = itemCategories.some(cat => cat.minMembers !== undefined && cat.maxMembers !== undefined);
        if (isRationStyle && itemCategories.length > 0) {
            const members = membersValue || 0;
            const matchingCategories = itemCategories.filter(cat => cat.name !== 'Item Price List' && members >= (cat.minMembers ?? 0) && members <= (cat.maxMembers ?? 999));
            let appliedCategory: ItemCategory | undefined = undefined;
            if (matchingCategories.length > 1) {
                matchingCategories.sort((a, b) => {
                    const rangeA = (a.maxMembers ?? 999) - (a.minMembers ?? 0);
                    const rangeB = (b.maxMembers ?? 999) - (b.minMembers ?? 0);
                    if(rangeA !== rangeB) return rangeA - rangeB;
                    return (b.minMembers ?? 0) - (a.minMembers ?? 0);
                });
                appliedCategory = matchingCategories[0];
            } else if (matchingCategories.length === 1) {
                appliedCategory = matchingCategories[0];
            }
            if (appliedCategory) setValue('kitAmount', calculateTotal(appliedCategory.items), { shouldValidate: true, shouldDirty: true });
        } else if (itemCategories.length > 0) {
            const requirementList = itemCategories.find(cat => cat.name !== 'Item Price List') || itemCategories[0];
            if (requirementList) setValue('kitAmount', calculateTotal(requirementList.items), { shouldValidate: true, shouldDirty: true });
        }
    }, [membersValue, itemCategories, setValue, isReadOnly]);

    useEffect(() => {
        const fileList = idProofFile as FileList | undefined;
        if (fileList && fileList.length > 0) {
            const file = fileList[0];
            const reader = new FileReader();
            reader.onloadend = () => setPreview(reader.result as string);
            reader.readAsDataURL(file);
            setValue('idProofDeleted', false);
        } else if (!watch('idProofDeleted')) setPreview(beneficiary?.idProofUrl || null);
        else setPreview(null);
    }, [idProofFile, beneficiary?.idProofUrl, watch, setValue]);

    const [isScanningAadhaar, setIsScanningAadhaar] = useState(false);
    const aadhaarProofFile = watch('aadhaarProofFile');
    const [aadhaarPreview, setAadhaarPreview] = useState<string | null>(beneficiary?.aadhaarProofUrl || null);

    useEffect(() => {
        const fileList = aadhaarProofFile as FileList | undefined;
        if (fileList && fileList.length > 0) {
            const file = fileList[0];
            const reader = new FileReader();
            reader.onloadend = () => setAadhaarPreview(reader.result as string);
            reader.readAsDataURL(file);
        } else {
            setAadhaarPreview(beneficiary?.aadhaarProofUrl || null);
        }
    }, [aadhaarProofFile, beneficiary?.aadhaarProofUrl]);

    const handleScanAadhaarCard = async () => {
        const fileList = getValues('aadhaarProofFile') as FileList | undefined;
        const source: File | string | undefined = (fileList && fileList.length > 0) ? fileList[0] : (aadhaarPreview || undefined);

        if (!source) {
            toast({ title: "No File", description: "Please Upload An Aadhaar Card Image Or PDF To Proceed.", variant: "destructive" });
            return;
        }

        setIsScanningAadhaar(true);
        toast({ title: "Analyzing Aadhaar..." });
        try {
            const dataUri = await prepareScanPayload(source);
            const apiResponse = await fetch('/api/scan-aadhaar', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ photoDataUri: dataUri })
            });
            if (!apiResponse.ok) {
                throw new Error(await readApiErrorMessage(apiResponse, 'Could not analyze Aadhaar document.'));
            }
            const response = await apiResponse.json();
            if (response) {
                if (response.aadhaarNumber) setValue('aadhaarNumber', response.aadhaarNumber, { shouldDirty: true, shouldValidate: true });
                if (response.aadhaarName) setValue('aadhaarName', response.aadhaarName, { shouldDirty: true, shouldValidate: true });
                if (response.aadhaarDob) setValue('aadhaarDob', normalizeIsoDate(response.aadhaarDob) || response.aadhaarDob, { shouldDirty: true, shouldValidate: true });
                if (response.aadhaarGender) setValue('aadhaarGender', response.aadhaarGender, { shouldDirty: true, shouldValidate: true });
                if (response.aadhaarAddress) setValue('aadhaarAddress', response.aadhaarAddress, { shouldDirty: true, shouldValidate: true });
                if (response.aadhaarName && !getValues('name')) setValue('name', response.aadhaarName, { shouldDirty: true, shouldValidate: true });
                if (response.aadhaarNumber && !getValues('idNumber')) {
                    setValue('idNumber', response.aadhaarNumber, { shouldDirty: true, shouldValidate: true });
                    if (!getValues('idProofType')) setValue('idProofType', 'Aadhaar', { shouldDirty: true, shouldValidate: true });
                }
                if (response.aadhaarAddress && !getValues('address')) setValue('address', response.aadhaarAddress, { shouldDirty: true, shouldValidate: true });
                toast({ title: "Aadhaar Extracted Successfully", variant: "success" });
            }
        } catch (error: any) {
            toast({ title: "Scan Failed", description: error.message || "Could Not Analyze Aadhaar.", variant: "destructive" });
        } finally {
            setIsScanningAadhaar(false);
        }
    };
    const handleDeleteProof = () => {
        setValue('idProofFile', null);
        setValue('idProofDeleted', true);
        setPreview(null);
        toast({ title: 'Image Marked For Deletion' });
    };

    const handleScanIdProof = async () => {
        const fileList = getValues('idProofFile') as FileList | undefined;
        const source: File | string | undefined = (fileList && fileList.length > 0) ? fileList[0] : (preview || undefined);

        if (!source) {
            toast({ title: "No File", description: "Please Upload An ID Proof Document (Image / PDF) To Scan.", variant: "destructive" });
            return;
        }
        setIsScanning(true);
        toast({ title: "Scanning ID Document..." });
        try {
            const dataUri = await prepareScanPayload(source);
            const apiResponse = await fetch('/api/scan-id', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ photoDataUri: dataUri })
            });
            if (!apiResponse.ok) {
                throw new Error(await readApiErrorMessage(apiResponse, 'Could not scan ID document.'));
            }
            const response = await apiResponse.json();
            if (response) {
                if (response.name) setValue('name', response.name, { shouldDirty: true, shouldValidate: true });
                if (response.aadhaarNumber) setValue('idNumber', response.aadhaarNumber, { shouldDirty: true, shouldValidate: true });
                if (response.address) setValue('address', response.address, { shouldDirty: true, shouldValidate: true });
                setValue('idProofType', response.idType || getValues('idProofType') || 'Aadhaar', { shouldDirty: true, shouldValidate: true });
                if (response.aadhaarNumber && !getValues('aadhaarNumber')) setValue('aadhaarNumber', response.aadhaarNumber, { shouldDirty: true, shouldValidate: true });
                if (response.name && !getValues('aadhaarName')) setValue('aadhaarName', response.name, { shouldDirty: true, shouldValidate: true });
                if (response.dob && !getValues('aadhaarDob')) setValue('aadhaarDob', normalizeIsoDate(response.dob) || response.dob, { shouldDirty: true, shouldValidate: true });
                if (response.gender && !getValues('aadhaarGender')) setValue('aadhaarGender', response.gender, { shouldDirty: true, shouldValidate: true });
                if (response.address && !getValues('aadhaarAddress')) setValue('aadhaarAddress', response.address, { shouldDirty: true, shouldValidate: true });
                toast({ title: "Autofill Successful", variant: "success" });
            }
        } catch (error: any) {
            toast({ title: "Scan Failed", description: error.message || "Could Not Read ID Document.", variant: "destructive" });
        } finally {
            setIsScanning(false);
        }
    };

    const onFormSubmit = (data: BeneficiaryFormData) => {
        const missingFields: string[] = [];
        Object.entries(mandatoryFields).forEach(([field, isMandatory]) => {
            if (isMandatory && !data[field as keyof BeneficiaryFormData] && field !== 'idProofFile') missingFields.push(field);
        });
        if (missingFields.length > 0) {
             toast({ title: "Incomplete Form", description: `Please Fill Required Fields: ${missingFields.join(', ')}`, variant: "destructive" });
             return;
         }
 
         const isApprovalRequired = configSettings?.verificationMode 
             ? (configSettings.verificationMode !== 'Disabled' && configSettings.verificationMode !== 'disabled')
             : !!configSettings?.isVerificationRequired;

         if (isEditing && isApprovalRequired && userProfile) {
             setPendingFormData(data);
             setIsVerificationDialogOpen(true);
             return;
         }
 
         onSubmit(data);
     };

    const formIsDisabled = isReadOnly || isSubmitting || isLoading;
    const renderLabel = (label: string, fieldName: string) => <FormLabel className="font-bold text-[10px] text-muted-foreground tracking-tight capitalize">{label} {mandatoryFields[fieldName] ? '*' : ''}</FormLabel>;
  
    return (
        <Form {...form}>
            <form onSubmit={handleSubmit(onFormSubmit)} className="flex flex-col h-full overflow-hidden bg-white">
                <div className="flex-1 min-h-0 relative flex flex-col">
                    <ScrollArea className="flex-1 w-full">
                        <div className="px-6 py-4 space-y-6 text-primary font-normal pb-24">
                            <div className="space-y-4">
                                <h3 className="text-lg font-bold text-primary tracking-tight">Personal Information</h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <FormField control={control} name="name" render={({ field }) => (<FormItem>{renderLabel('Full Name', 'name')}<FormControl><Input placeholder="e.g. Saleem Khan" {...field} value={field.value || ''} disabled={formIsDisabled} className="font-normal" /></FormControl><FormMessage /></FormItem>)}/>
                                    <FormField control={control} name="age" render={({ field }) => (<FormItem>{renderLabel('Age', 'age')}<FormControl><Input type="number" placeholder="e.g. 35" {...field} value={field.value ?? ''} disabled={formIsDisabled} className="font-normal" /></FormControl><FormMessage /></FormItem>)}/>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <FormField control={control} name="phone" render={({ field }) => (
                                        <FormItem>
                                            {renderLabel('Phone Number', 'phone')}
                                            <div className="flex gap-2">
                                                <div className="w-24 shrink-0">
                                                    <Select 
                                                        defaultValue="+91" 
                                                        disabled={formIsDisabled}
                                                    >
                                                        <SelectTrigger className="h-10 rounded-xl border-primary/10 bg-background font-medium">
                                                            <SelectValue placeholder="+91" />
                                                        </SelectTrigger>
                                                        <SelectContent className="rounded-xl shadow-dropdown border-primary/10">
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
                                                        placeholder="10-Digit Mobile" 
                                                        {...field} 
                                                        maxLength={10}
                                                        onChange={(e) => {
                                                            const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                                                            field.onChange(val);
                                                        }}
                                                        disabled={formIsDisabled} 
                                                        className="h-10 text-xs font-normal rounded-xl border-primary/10 bg-background" 
                                                    />
                                                </FormControl>
                                                {field.value && field.value.length === 10 && (
                                                    <Button 
                                                        type="button" 
                                                        variant="outline" 
                                                        size="icon" 
                                                        className="shrink-0 border-green-200 text-green-600 hover:bg-green-50"
                                                        onClick={() => {
                                                            window.open(`https://wa.me/91${field.value}`, '_blank');
                                                        }}
                                                    >
                                                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                                                            <path d="M13.601 2.326A7.854 7.854 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.06 3.973L0 16l4.204-1.102a7.923 7.923 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93A7.898 7.898 0 0 0 13.6 2.326zM7.994 14.521a6.573 6.573 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.56 6.56 0 0 1 4.66 1.931 6.557 6.557 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592zm3.615-4.934c-.197-.099-1.17-.578-1.353-.646-.182-.065-.315-.099-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.103-1.372-.114-.198-.011-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.099-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34-.114-.007-.247-.007-.38-.007a.729.729 0 0 0-.529.247c-.182.198-.691.677-.691 1.654 0 .977.71 1.916.81 2.049.098.133 1.394 2.132 3.383 2.992.47.205.84.326 1.129.418.475.152.904.129 1.246.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.182-.133-.38-.232z"/>
                                                        </svg>
                                                    </Button>
                                                )}
                                            </div>
                                            <FormMessage />
                                        </FormItem>
                                    )}/>
                                    <FormField control={control} name="occupation" render={({ field }) => (<FormItem>{renderLabel('Occupation', 'occupation')}<FormControl><Input placeholder="e.g. Daily Wage Laborer" {...field} value={field.value || ''} disabled={formIsDisabled} className="font-normal" /></FormControl></FormItem>)}/>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <FormField control={control} name="gender" render={({ field }) => (
                                        <FormItem>
                                            {renderLabel('Gender', 'gender')}
                                            <Select onValueChange={field.onChange} value={field.value || ''} disabled={formIsDisabled}>
                                                <FormControl><SelectTrigger className="font-normal h-11"><SelectValue placeholder="Gender"/></SelectTrigger></FormControl>
                                                <SelectContent className="rounded-xl shadow-dropdown">
                                                    <SelectItem value="Male">Male</SelectItem>
                                                    <SelectItem value="Female">Female</SelectItem>
                                                    <SelectItem value="Other">Other</SelectItem>
                                                </SelectContent>
                                            </Select>
                                            <FormMessage />
                                        </FormItem>
                                    )}/>
                                    <FormField control={control} name="dob" render={({ field }) => (
                                        <FormItem>
                                            {renderLabel('Date of Birth', 'dob')}
                                            <FormControl><Input type="date" {...field} value={field.value || ''} disabled={formIsDisabled} className="font-normal h-11" /></FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}/>
                                    <FormField control={control} name="panNumber" render={({ field }) => (
                                        <FormItem>
                                            {renderLabel('PAN Number', 'panNumber')}
                                            <FormControl><Input placeholder="ABCDE1234F" {...field} value={field.value || ''} disabled={formIsDisabled} className="font-mono font-normal uppercase h-11" /></FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}/>
                                </div>
                                <FormField control={control} name="address" render={({ field }) => (<FormItem>{renderLabel('Address', 'address')}<FormControl><Input placeholder="Full Residential Address" {...field} value={field.value || ''} disabled={formIsDisabled} className="font-normal" /></FormControl><FormMessage /></FormItem>)}/>
                            </div>
                            <Separator />
                            <div className="space-y-4">
                                <h3 className="text-lg font-bold text-primary tracking-tight">Family Details</h3>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                                    <FormField control={control} name="members" render={({ field }) => (<FormItem>{renderLabel('Total Members', 'members')}<FormControl><Input type="number" {...field} value={field.value ?? ''} disabled={formIsDisabled} className="font-normal" /></FormControl></FormItem>)} />
                                    <FormField control={control} name="earningMembers" render={({ field }) => (<FormItem>{renderLabel('Earning Members', 'earningMembers')}<FormControl><Input type="number" {...field} value={field.value ?? ''} disabled={formIsDisabled} className="font-normal" /></FormControl></FormItem>)} />
                                    <FormField control={control} name="male" render={({ field }) => (<FormItem>{renderLabel('Male Members', 'male')}<FormControl><Input type="number" {...field} value={field.value ?? ''} disabled={formIsDisabled} className="font-normal" /></FormControl></FormItem>)} />
                                    <FormField control={control} name="female" render={({ field }) => (<FormItem>{renderLabel('Female Members', 'female')}<FormControl><Input type="number" {...field} value={field.value ?? ''} disabled={formIsDisabled} className="font-normal" /></FormControl></FormItem>)} />
                                </div>
                            </div>
                            <Separator />
                            <div className="space-y-4">
                                <h3 className="text-lg font-bold text-primary tracking-tight">Identification & Financials</h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <FormField control={control} name="idProofType" render={({ field }) => (<FormItem>{renderLabel('Id Proof Type', 'idProofType')}<FormControl><Input placeholder="Aadhaar, PAN, etc." {...field} value={field.value || ''} disabled={formIsDisabled} className="font-normal" /></FormControl></FormItem>)}/>
                                    <FormField control={control} name="idNumber" render={({ field }) => (<FormItem>{renderLabel('Id Number', 'idNumber')}<FormControl><Input placeholder="e.g. XXXX XXXX 1234" {...field} value={field.value || ''} disabled={formIsDisabled} className="font-normal" /></FormControl></FormItem>)}/>
                                </div>
                                <div className="space-y-2">
                                    {!isReadOnly && (
                                        <FormField control={control} name="idProofFile" render={() => (<FormItem>{renderLabel('Id Proof Document', 'idProofFile')}<FormControl><Input id="beneficiary-id-proof" type="file" accept="image/png, image/jpeg, image/webp, application/pdf" {...register('idProofFile')} disabled={formIsDisabled} className="font-normal" /></FormControl></FormItem>)}/>
                                    )}
                                    {preview && (
                                        <div className="relative group w-full h-48 mt-2 rounded-xl border bg-white shadow-inner overflow-hidden">
                                            {preview.startsWith('data:application/pdf') || preview.toLowerCase().includes('.pdf') || idProofFile?.[0]?.type === 'application/pdf' || idProofFile?.[0]?.name?.toLowerCase().endsWith('.pdf') ? (<div className="flex flex-col items-center justify-center h-full text-muted-foreground p-4 text-center"><FileIcon className="w-12 h-12 mb-2" /><p className="text-sm font-bold">{idProofFile?.[0]?.name || 'PDF Document Uploaded'}</p></div>) : (<Image src={preview} alt="Preview" fill sizes="100vw" className="object-contain" />)}
                                            {!isReadOnly && <div className="absolute inset-0 bg-black/60 flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity"><Button type="button" size="icon" variant="outline" className="text-white border-white hover:bg-white/20" onClick={() => document.getElementById('beneficiary-id-proof')?.click()}><Replace className="h-5 w-5"/></Button><Button type="button" size="icon" variant="destructive" onClick={handleDeleteProof}><Trash2 className="h-5 w-5"/></Button></div>}
                                        </div>
                                    )}
                                    {(preview || idProofFile?.length > 0) && !isReadOnly && (<Button type="button" className="w-full mt-2 font-bold shadow-md transition-transform active:scale-95" onClick={handleScanIdProof} disabled={isScanning || formIsDisabled}>{isScanning ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ScanLine className="mr-2 h-4 w-4" />} Scan & Autofill Details (Image / PDF)</Button>)}
                                </div>

                                <div className="space-y-4 rounded-xl border border-primary/5 p-4 bg-muted/10 animate-fade-in-up">
                                    <h4 className="text-sm font-bold text-primary capitalize tracking-widest flex items-center gap-2">
                                        <ScanLine className="h-4 w-4" /> Aadhaar Document Verification
                                    </h4>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <FormField control={control} name="aadhaarNumber" render={({ field }) => (<FormItem>{renderLabel('Aadhaar Number', 'aadhaarNumber')}<FormControl><Input placeholder="12 Digit Number" {...field} value={field.value || ''} disabled={formIsDisabled} className="font-mono" /></FormControl></FormItem>)}/>
                                        <FormField control={control} name="aadhaarName" render={({ field }) => (<FormItem>{renderLabel('Name on Aadhaar', 'aadhaarName')}<FormControl><Input placeholder="Full Name" {...field} value={field.value || ''} disabled={formIsDisabled} className="font-normal" /></FormControl></FormItem>)}/>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <FormField control={control} name="aadhaarDob" render={({ field }) => (<FormItem>{renderLabel('Date of Birth', 'aadhaarDob')}<FormControl><Input placeholder="YYYY-MM-DD" {...field} value={field.value || ''} disabled={formIsDisabled} className="font-normal" /></FormControl></FormItem>)}/>
                                        <FormField control={control} name="aadhaarGender" render={({ field }) => (<FormItem>{renderLabel('Gender', 'aadhaarGender')}<FormControl><Input placeholder="Male / Female" {...field} value={field.value || ''} disabled={formIsDisabled} className="font-normal" /></FormControl></FormItem>)}/>
                                    </div>
                                    <FormField control={control} name="aadhaarAddress" render={({ field }) => (<FormItem>{renderLabel('Address on Aadhaar', 'aadhaarAddress')}<FormControl><Input placeholder="Full Address" {...field} value={field.value || ''} disabled={formIsDisabled} className="font-normal" /></FormControl></FormItem>)}/>

                                    <div className="space-y-2">
                                        {!isReadOnly && (
                                            <FormField control={control} name="aadhaarProofFile" render={() => (<FormItem>{renderLabel('Aadhaar Proof Document', 'aadhaarProofFile')}<FormControl><Input id="beneficiary-aadhaar-proof" type="file" accept="image/png, image/jpeg, image/webp, application/pdf" {...register('aadhaarProofFile')} disabled={formIsDisabled} className="font-normal" /></FormControl></FormItem>)}/>
                                        )}
                                        {aadhaarPreview && (
                                            <div className="relative group w-full h-48 mt-2 rounded-xl border bg-white shadow-inner overflow-hidden">
                                                {aadhaarPreview.startsWith('data:application/pdf') || aadhaarPreview.toLowerCase().includes('.pdf') || aadhaarProofFile?.[0]?.type === 'application/pdf' || aadhaarProofFile?.[0]?.name?.toLowerCase().endsWith('.pdf') ? (
                                                    <div className="flex flex-col items-center justify-center h-full text-muted-foreground p-4 text-center">
                                                        <FileIcon className="w-12 h-12 mb-2" />
                                                        <p className="text-sm font-bold">{aadhaarProofFile?.[0]?.name || 'PDF Aadhaar Uploaded'}</p>
                                                    </div>
                                                ) : (
                                                    <Image src={aadhaarPreview} alt="Aadhaar Preview" fill sizes="100vw" className="object-contain" />
                                                )}
                                                {!isReadOnly && (
                                                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <Button type="button" size="icon" variant="outline" className="text-white border-white hover:bg-white/20" onClick={() => document.getElementById('beneficiary-aadhaar-proof')?.click()}><Replace className="h-5 w-5"/></Button>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                        {(aadhaarPreview || (aadhaarProofFile?.length > 0)) && !isReadOnly && (
                                            <Button type="button" className="w-full mt-2 font-bold shadow-md transition-transform active:scale-95" onClick={handleScanAadhaarCard} disabled={isScanningAadhaar || formIsDisabled}>
                                                {isScanningAadhaar ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ScanLine className="mr-2 h-4 w-4" />} Scan Aadhaar & Autofill
                                            </Button>
                                        )}
                                    </div>
                                </div>
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-sm font-bold text-primary capitalize tracking-widest flex items-center gap-2">
                                            <Landmark className="h-4 w-4" /> Settlement & Bank Accounts
                                        </h4>
                                        {!formIsDisabled && (
                                            <Button type="button" variant="outline" size="sm" onClick={() => setValue('bankDetails', [...(watch('bankDetails') || []), { bankName: '', accountNumber: '', ifscCode: '' }])} className="h-8 text-[10px] font-bold uppercase rounded-xl border-primary/10">
                                                Add Account
                                            </Button>
                                        )}
                                    </div>
                                    <div className="space-y-4">
                                        {(watch('bankDetails') || []).map((_, idx) => (
                                            <div key={idx} className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl border border-primary/5 bg-slate-50/50 relative group">
                                                <FormField control={control} name={`bankDetails.${idx}.bankName`} render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">Bank Name</FormLabel>
                                                        <FormControl><Input {...field} placeholder="e.g. HDFC Bank" disabled={formIsDisabled} className="h-10 text-xs font-normal rounded-xl border-primary/10 bg-background" /></FormControl>
                                                    </FormItem>
                                                )}/>
                                                <FormField control={control} name={`bankDetails.${idx}.accountNumber`} render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">Account Number</FormLabel>
                                                        <FormControl><Input {...field} placeholder="Account No" disabled={formIsDisabled} className="h-10 text-xs font-normal rounded-xl border-primary/10 bg-background" /></FormControl>
                                                    </FormItem>
                                                )}/>
                                                <FormField control={control} name={`bankDetails.${idx}.ifscCode`} render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">IFSC Code</FormLabel>
                                                        <FormControl><Input {...field} placeholder="IFSC" disabled={formIsDisabled} className="h-10 text-xs font-normal rounded-xl border-primary/10 bg-background font-mono" /></FormControl>
                                                    </FormItem>
                                                )}/>
                                                {(watch('bankDetails') || []).length > 1 && !formIsDisabled && (
                                                    <Button type="button" variant="ghost" size="icon" onClick={() => setValue('bankDetails', (watch('bankDetails') || []).filter((_, i) => i !== idx))} className="absolute -top-2 -right-2 h-8 w-8 rounded-full bg-card shadow-sm border border-destructive/20 text-destructive opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <X className="h-4 w-4" />
                                                    </Button>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-sm font-bold text-primary capitalize tracking-widest flex items-center gap-2">
                                            <ScanLine className="h-4 w-4" /> UPI Identities
                                        </h4>
                                        {!formIsDisabled && (
                                            <Button type="button" variant="outline" size="sm" onClick={() => setValue('upiIds', [...(watch('upiIds') || []), ''])} className="h-8 text-[10px] font-bold uppercase rounded-xl border-primary/10">
                                                Add UPI
                                            </Button>
                                        )}
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {(watch('upiIds') || []).map((_, idx) => (
                                            <FormField key={idx} control={control} name={`upiIds.${idx}`} render={({ field }) => (
                                                <FormItem className="relative group">
                                                    <FormControl>
                                                        <div className="flex gap-2">
                                                            <Input {...field} placeholder="handle@upi" disabled={formIsDisabled} className="h-11 text-xs font-normal rounded-xl border-primary/10 bg-background font-mono" />
                                                            {(watch('upiIds') || []).length > 1 && !formIsDisabled && (
                                                                <Button type="button" variant="ghost" size="icon" onClick={() => setValue('upiIds', (watch('upiIds') || []).filter((_, i) => i !== idx))} className="h-11 w-11 rounded-xl text-red-500 opacity-0 group-hover:opacity-100 transition-opacity">
                                                                    <X className="h-4 w-4" />
                                                                </Button>
                                                            )}
                                                        </div>
                                                    </FormControl>
                                                </FormItem>
                                            )}/>
                                        ))}
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <FormField control={control} name="referralBy" render={({ field }) => (<FormItem>{renderLabel('Referred By', 'referralBy')}<FormControl><Input placeholder="e.g. Local Volunteer" {...field} value={field.value ?? ''} disabled={formIsDisabled} className="font-normal" /></FormControl><FormMessage/></FormItem>)}/>
                                    {!hideKitAmount && (<FormField control={control} name="kitAmount" render={({ field }) => (<FormItem>{renderLabel(kitAmountLabel, 'kitAmount')}<FormControl><Input type="number" placeholder="0.00" {...field} value={field.value ?? ''} disabled={formIsDisabled} className="bg-muted/30 font-normal" /></FormControl><FormMessage /></FormItem>)}/>)}
                                    <FormField control={control} name="status" render={({ field }) => (
                                        <FormItem>
                                            {renderLabel(isMasterForm ? 'Verification Status' : 'Disbursement Status', 'status')}
                                            <Select onValueChange={field.onChange} value={field.value ?? ''} disabled={formIsDisabled}>
                                                <FormControl><SelectTrigger className="font-normal"><SelectValue/></SelectTrigger></FormControl>
                                                <SelectContent className="rounded-[12px] shadow-dropdown border-primary/10">
                                                    <SelectItem value="Pending" className="font-normal">Pending</SelectItem>
                                                    {!isMasterForm && <SelectItem value="Given" className="font-normal">Given (Completed)</SelectItem>}
                                                    <SelectItem value="Verified" className="font-normal text-primary">Verified</SelectItem>
                                                    <SelectItem value="Hold" className="font-normal">Hold</SelectItem>
                                                    <SelectItem value="Need More Details" className="font-normal">Need Details</SelectItem>
                                                </SelectContent>
                                            </Select>
                                            <FormMessage />
                                        </FormItem>
                                    )}/>
                                </div>
                            </div>
                            {!hideZakatInfo && (
                                <>
                                    <Separator />
                                    <div className="space-y-4">
                                        <h3 className="text-lg font-bold text-primary tracking-tight">Zakat Information</h3>
                                        <div className="flex flex-row items-center justify-between rounded-lg border p-3 bg-muted/5">
                                            <div className="space-y-0.5"><Label htmlFor="isEligibleForZakat" className="text-base font-bold">Eligible For Zakat</Label><p className="text-xs text-muted-foreground font-normal">Can Recipient Receive Zakat Funds?</p></div>
                                            <FormField control={control} name="isEligibleForZakat" render={({ field }) => (<FormItem><FormControl><Checkbox checked={field.value === true} onCheckedChange={(val) => field.onChange(val === true)} disabled={formIsDisabled} /></FormControl></FormItem>)}/>
                                        </div>
                                        {watch('isEligibleForZakat') && !hideZakatAllocation && (
                                            <div className="animate-fade-in-zoom">
                                                <FormField control={control} name="zakatAllocation" render={({ field }) => (<FormItem>{renderLabel('Zakat Allocation (₹)', 'zakatAllocation')}<FormControl><Input type="number" placeholder="Reserved From Zakat" {...field} value={field.value ?? ''} disabled={formIsDisabled} className="font-normal" /></FormControl><FormDescription className="font-normal text-[10px] opacity-70 italic tracking-tighter">Amount Disbursed From Zakat Collections.</FormDescription></FormItem>)}/>
                                            </div>
                                        )}
                                    </div>
                                </>
                            )}
                            <Separator />
                            <div className="space-y-4 pb-10">
                                <h3 className="text-lg font-bold text-primary tracking-tight">Organization Notes</h3>
                                <FormField control={control} name="notes" render={({ field }) => (<FormItem>{renderLabel('Internal Notes', 'notes')}<FormControl><Textarea placeholder="Vetting Details, Background Checks, Etc." {...field} value={field.value || ''} disabled={formIsDisabled} className="font-normal" /></FormControl></FormItem>)}/>
                            </div>
                        </div>
                        <ScrollBar orientation="vertical" />
                        <ScrollBar orientation="horizontal" />
                    </ScrollArea>
                </div>
                {!isReadOnly && (
                    <div className="flex flex-col sm:flex-row justify-end gap-2 pt-6 border-t mt-auto bg-background/80 backdrop-blur-sm p-4 z-50 shrink-0">
                        <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting} className="w-full sm:w-auto font-bold border-primary/20 text-primary transition-transform active:scale-95">Discard</Button>
                        <Button type="submit" disabled={isSubmitting || (isEditing && !isDirty)} className="w-full sm:w-auto font-bold shadow-md transition-transform active:scale-95 px-8">
                            {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                            {isSubmitting ? 'Securing...' : 'Save Beneficiary Record'}
                        </Button>
                    </div>
                )}
            </form>

            {userProfile && pendingFormData && (
                <VerificationRequestDialog
                    isOpen={isVerificationDialogOpen}
                    onOpenChange={setIsVerificationDialogOpen}
                    user={{ id: userProfile.id, name: userProfile.name }}
                    isOptional={configSettings?.verificationMode === 'Optional' || configSettings?.verificationMode === 'optional'}
                    onBypass={() => {
                        setIsVerificationDialogOpen(false);
                        onSubmit(pendingFormData);
                    }}
                    onSuccess={() => {
                        onCancel(); 
                    }}
                    payload={{
                        module: 'beneficiaries',
                        targetId: beneficiary?.id || '',
                        targetCollection: 'beneficiaries',
                        description: `Update beneficiary profile for ${pendingFormData.name}`,
                        originalValue: beneficiary || {},
                        newValue: pendingFormData,
                        revalidatePath: '/beneficiaries'
                    }}
                />
            )}
        </Form>
    );
}
