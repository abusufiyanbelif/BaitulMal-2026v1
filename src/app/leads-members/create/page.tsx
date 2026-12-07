'use client';
import { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useFirestore, errorEmitter, FirestorePermissionError, useCollection, useStorage, useAuth, useMemoFirebase, useDoc, doc } from '@/firebase';
import { useSession } from '@/hooks/use-session';
import { collection, serverTimestamp, setDoc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import Image from 'next/image';
import Resizer from 'react-image-file-resizer';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, Loader2, ShieldAlert, ShieldCheck, UploadCloud, Trash2, RotateCcw, Save } from 'lucide-react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import type { Campaign, Lead, DonationCategory } from '@/lib/types';
import { donationCategories, leadPurposesConfig, leadSeriousnessLevels, educationDegrees, educationYears, educationSemesters, priorityLevels } from '@/lib/modules';
import { generateNextUseCaseIdClient, checkCaseIdConflictClient } from '@/lib/use-case-id';
import { getStorageFolderPath, buildInitiativeBackgroundNames, buildScopedDocumentNames } from '@/lib/storage-path';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { FileUploader } from '@/components/file-uploader';
import { BrandedLoader } from '@/components/branded-loader';
import { notifyLeadAction } from '@/app/messages/actions';
import { getDefaultImage, buildRegistryGalleryOptions } from '@/lib/default-images';
import { cn, getImageSrc } from '@/lib/utils';
import { Check, Sparkles } from 'lucide-react';

const leadSchema = z.object({
  name: z.string().min(3, 'Lead Name Must Be At Least 3 Characters.'),
  caseId: z.string().optional(),
  description: z.string().optional(),
  purpose: z.enum(['Relief', 'General', 'Education', 'Medical', 'Other']),
  purposeDetails: z.string().optional(),
  category: z.string().optional(),
  categoryDetails: z.string().optional(),
  status: z.enum(['Upcoming', 'Active', 'Completed']),
  priority: z.enum(priorityLevels),
  authenticityStatus: z.enum(['Pending Verification', 'Verified', 'Rejected', 'On Hold', 'Need More Details']),
  publicVisibility: z.enum(['Hold', 'Ready to Publish', 'Published']),
  startDate: z.string().min(1, 'Start Date Is Required.'),
  endDate: z.string().min(1, 'End Date Is Required.'),
  requiredAmount: z.coerce.number().min(0).optional(),
  targetAmount: z.coerce.number().min(0).optional(),
  allowedDonationTypes: z.array(z.string()).default([...donationCategories]),
  degree: z.string().optional(),
  year: z.string().optional(),
  semester: z.string().optional(),
  diseaseIdentified: z.string().optional(),
  diseaseStage: z.string().optional(),
  seriousness: z.enum(leadSeriousnessLevels).optional().or(z.literal('')),
  imageFile: z.any().optional(),
}).refine(data => new Date(data.startDate) <= new Date(data.endDate), {
    message: "End Date Cannot Be Before The Start Date.",
    path: ["endDate"],
}).refine(data => {
    const selectedPurpose = leadPurposesConfig.find(p => p.id === data.purpose);
    if (selectedPurpose && selectedPurpose.categories.length > 0) {
      return !!data.category;
    }
    return true;
}, {
    message: 'Category Is Required For This Purpose.',
    path: ['category'],
});

type LeadFormValues = z.infer<typeof leadSchema>;

export default function CreateLeadPage() {
  const router = useRouter();
  const firestore = useFirestore();
  const storage = useStorage();
  const auth = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [loadingMessage, setLoadingMessage] = useState('');
  
  const { userProfile, isLoading: isProfileLoading } = useSession();

  const configRef = useMemoFirebase(() => (firestore) ? doc(firestore, 'settings', 'lead_config') : null, [firestore]);
  const { data: configSettings } = useDoc<any>(configRef);
  const mandatoryFields = useMemo(() => configSettings?.mandatoryFields || {}, [configSettings]);
  
  const [isDuplicateAlertOpen, setIsDuplicateAlertOpen] = useState(false);
  const [isApprovalDialogOpen, setIsApprovalDialogOpen] = useState(false);
  const [pendingCreateData, setPendingCreateData] = useState<LeadFormValues | null>(null);
  const [leadDataToCreate, setLeadDataToCreate] = useState<LeadFormValues | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [documentsToUpload, setDocumentsToUpload] = useState<File[]>([]);
  const [isCaseIdManuallyEdited, setIsCaseIdManuallyEdited] = useState(false);

  const leadsCollectionRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'leads');
  }, [firestore]);
  const campaignsCollectionRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'campaigns');
  }, [firestore]);
  const { data: leads, isLoading: areLeadsLoading } = useCollection<Lead>(leadsCollectionRef);
  const { data: allCampaigns } = useCollection<Campaign>(campaignsCollectionRef);

  const canCreate = userProfile?.role === 'Admin' || !!userProfile?.permissions?.['leads-members']?.create;

  const form = useForm<LeadFormValues>({
    resolver: zodResolver(leadSchema),
    defaultValues: {
      name: '',
      caseId: '',
      description: '',
      purpose: 'Relief',
      category: '',
      status: 'Upcoming',
      priority: 'Medium',
      authenticityStatus: 'Pending Verification',
      publicVisibility: 'Hold',
      startDate: new Date().toISOString().split('T')[0],
      endDate: new Date(new Date().setDate(new Date().getDate() + 30)).toISOString().split('T')[0],
      requiredAmount: 0,
      targetAmount: 0,
      allowedDonationTypes: [...donationCategories],
    },
  });

  const startDate = form.watch('startDate');
  useEffect(() => {
    let active = true;
    if (firestore && startDate && !isCaseIdManuallyEdited) {
      generateNextUseCaseIdClient(firestore, startDate, 'leads').then((nextId: string) => {
        if (active && !isCaseIdManuallyEdited) {
          form.setValue('caseId', nextId);
        }
      });
    }
    return () => { active = false; };
  }, [firestore, startDate, isCaseIdManuallyEdited, form]);
  
  const [selectedDefaultImageUrl, setSelectedDefaultImageUrl] = useState<string | null>(null);
  const [hasManualBackgroundPick, setHasManualBackgroundPick] = useState(false);

  const purpose = form.watch('purpose');
  const availableCategories = useMemo(() => {
    const selectedPurpose = leadPurposesConfig.find(p => p.id === purpose);
    return (selectedPurpose as any)?.categories || [];
  }, [purpose]);
  
  useEffect(() => {
    form.setValue('category', '');
  }, [purpose, form]);

  const category = form.watch('category');
  const suggestedLeadImageUrl = useMemo(() => getDefaultImage(purpose, category), [purpose, category]);

  useEffect(() => {
    if (!hasManualBackgroundPick) {
      setSelectedDefaultImageUrl(suggestedLeadImageUrl);
    }
  }, [suggestedLeadImageUrl, hasManualBackgroundPick]);

  const galleryOptions = useMemo(
    () => buildRegistryGalleryOptions(suggestedLeadImageUrl, allCampaigns, leads),
    [suggestedLeadImageUrl, allCampaigns, leads]
  );
  
  const handleImageFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      form.setValue('imageFile', event.target.files);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveImage = () => {
    form.setValue('imageFile', null);
    setImagePreview(null);
  };

  const handleCreateLead = async (data: LeadFormValues) => {
    const missingFields: string[] = [];
    Object.entries(mandatoryFields).forEach(([field, isMandatory]) => {
        if (isMandatory && !data[field as keyof LeadFormValues]) {
            missingFields.push(field);
        }
    });

    if (missingFields.length > 0) {
        toast({
            title: "Required Fields Missing",
            description: `Please Complete The Following: ${missingFields.join(', ')}`,
            variant: "destructive",
        });
        return;
    }

    if (!firestore || !canCreate || !userProfile || !storage) return;
    setIsLoading(true);
    setProgress(5);
    setLoadingMessage('Initializing Lead Creation...');

    const { imageFile, ...rawLeadCoreData } = data;
    let resolvedCaseId = (rawLeadCoreData.caseId || '').trim();
    if (!resolvedCaseId) {
        resolvedCaseId = await generateNextUseCaseIdClient(firestore, data.startDate, 'leads');
    } else {
        const conflict = await checkCaseIdConflictClient(firestore, resolvedCaseId);
        if (conflict.exists) {
            if (!isCaseIdManuallyEdited) {
                resolvedCaseId = await generateNextUseCaseIdClient(firestore, data.startDate, 'leads');
            } else {
                toast({
                    title: 'Duplicate Case ID',
                    description: `Case ID "${resolvedCaseId}" is already assigned to ${conflict.conflictType === 'campaign' ? 'Campaign' : 'Lead'} "${conflict.conflictName}".`,
                    variant: 'destructive',
                });
                setIsLoading(false);
                return;
            }
        }
    }
    const leadCoreData = { ...rawLeadCoreData, caseId: resolvedCaseId };
    
    const hasImageToUpload = imageFile && imageFile.length > 0;
    if ((hasImageToUpload || documentsToUpload.length > 0) && !auth?.currentUser) {
        toast({ title: 'Authentication Error', description: 'User Not Authenticated Yet. Please Wait.', variant: 'destructive' });
        setIsLoading(false);
        return;
    }
    
    const newLeadRef = doc(collection(firestore, 'leads'));
    const newLeadId = newLeadRef.id;

    const storageFolder = getStorageFolderPath('leads', resolvedCaseId, newLeadId);
    let imageUrl = '';
    let imageUrlFilename = '';
    
    if (hasImageToUpload) {
        setProgress(15);
        setLoadingMessage('Optimizing Header Image...');
        try {
            const file = imageFile[0];
            const resizedBlob = await new Promise<Blob>((resolve) => {
                Resizer.imageFileResizer(file, 1280, 400, 'PNG', 85, 0, (blob: any) => resolve(blob as Blob), 'blob');
            });
            
            setProgress(35);
            setLoadingMessage('Uploading Background Evidence...');
            const dateStr = new Date().toISOString().split('T')[0];
            const bgNames = buildInitiativeBackgroundNames('lead', resolvedCaseId, newLeadId, data.name, dateStr);
            const filePath = `${storageFolder}/${bgNames.storageFileName}`;
            const fileRef = storageRef(storage, filePath);
            await uploadBytes(fileRef, resizedBlob);
            imageUrl = await getDownloadURL(fileRef);
            imageUrlFilename = bgNames.dbFilename;
        } catch (uploadError: any) {
            console.error("Image Upload Failed:", uploadError);
            toast({ title: 'Image Upload Failed', description: 'Lead was not created.', variant: 'destructive'});
            setIsLoading(false);
            return;
        }
    }
    
    setProgress(55);
    setLoadingMessage('Synchronizing Lead Documents...');
    const documentUploadPromises = documentsToUpload.map(async (file, idx) => {
        const docNames = buildScopedDocumentNames(file.name, resolvedCaseId, newLeadId, Date.now() + idx);
        const fileRef = storageRef(storage, `${storageFolder}/documents/${docNames.storageFileName}`);
        await uploadBytes(fileRef, file);
        const url = await getDownloadURL(fileRef);
        const perDocProgress = 25 / Math.max(1, documentsToUpload.length);
        setProgress(prev => Math.min(prev + perDocProgress, 80));
        return { name: docNames.dbDocumentName, url: url, uploadedAt: new Date().toISOString(), isPublic: false };
    });
    const documents = await Promise.all(documentUploadPromises);

    setProgress(85);
    setLoadingMessage('Finalizing Database Sync...');
    const newLeadData: Partial<Lead> = {
      ...(leadCoreData as any),
      requiredAmount: data.requiredAmount || 0,
      targetAmount: data.targetAmount || 0,
      description: data.description || '',
      purposeDetails: data.purposeDetails || '',
      category: data.category || '',
      categoryDetails: data.categoryDetails || '',
      createdAt: serverTimestamp(),
      createdById: userProfile.id,
      createdByName: userProfile.name,
      priceDate: new Date().toISOString().split('T')[0],
      shopName: '',
      shopContact: '',
      shopAddress: '',
      itemCategories: [{ id: 'general', name: 'General', items: [] }],
      seriousness: (data.seriousness as any) || null,
      degree: data.degree || '',
      year: data.year || '',
      semester: data.semester || '',
      diseaseIdentified: data.diseaseIdentified || '',
      diseaseStage: data.diseaseStage || '',
      allowedDonationTypes: data.allowedDonationTypes as DonationCategory[],
    };
    
    if (imageUrl) {
        newLeadData.imageUrl = imageUrl;
        newLeadData.imageUrlFilename = imageUrlFilename;
    } else if (selectedDefaultImageUrl) {
        newLeadData.imageUrl = selectedDefaultImageUrl;
        newLeadData.imageUrlFilename = 'registry_default.png';
    }

    if (documents && documents.length > 0) {
        newLeadData.documents = documents;
    }

    setDoc(newLeadRef, newLeadData)
      .then(async () => {
        setProgress(100);
        setLoadingMessage('Lead Appeal Registered.');
        toast({ title: 'Success', description: 'Lead Created Successfully.', variant: 'success' });
        
        // Notify Admins about new lead with rich template
        try {
            await notifyLeadAction(newLeadId, 'lead_created');
        } catch (e) {
            console.error('Lead notification failed:', e);
        }

        router.push(`/leads-members`);
      })
      .catch((serverError: any) => {
        const permissionError = new FirestorePermissionError({
            path: 'leads',
            operation: 'create',
            requestResourceData: { ...newLeadData, createdAt: '[SERVER_TIMESTAMP]' },
        });
        errorEmitter.emit('permission-error', permissionError);
      })
      .finally(() => {
        setIsLoading(false);
        setLeadDataToCreate(null);
        setIsDuplicateAlertOpen(false);
      });
    };

  const onSubmit = (data: LeadFormValues) => {
    if (leads && leads.some(c => c.name.trim().toLowerCase() === data.name.trim().toLowerCase())) {
        setLeadDataToCreate(data);
        setIsDuplicateAlertOpen(true);
    } else {
        setPendingCreateData(data);
        setIsApprovalDialogOpen(true);
    }
  };

  if (isProfileLoading || areLeadsLoading) {
    return <BrandedLoader message="Initializing Creation Hub..." />;
  }

  if (!canCreate) {
    return (
        <main className="container mx-auto p-4 md:p-8 text-primary">
            <div className="mb-4"><Button variant="outline" asChild className="font-bold border-primary/20 text-primary"><Link href="/leads-members"><ArrowLeft className="mr-2 h-4 w-4" /> Back To Leads</Link></Button></div>
            <Alert variant="destructive"><ShieldAlert className="h-4 w-4" /><AlertTitle className="font-bold">Access Denied</AlertTitle><AlertDescription className="font-normal text-primary/70">Missing Permissions To Create A New Support Appeal.</AlertDescription></Alert>
        </main>
    )
  }

  const renderLabel = (label: string, fieldName: string) => {
    return (
      <FormLabel className="font-bold text-primary">
        {label} {(mandatoryFields as any)[fieldName] ? '*' : ''}
      </FormLabel>
    );
  };

  return (
    <main className="container mx-auto p-4 md:p-8">
      {isLoading && <BrandedLoader message={loadingMessage} progress={progress} />}
      <div className="mb-4">
        <Button variant="outline" asChild className="font-bold border-primary/20 text-primary transition-transform active:scale-95">
          <Link href="/leads-members">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back To Leads
          </Link>
        </Button>
      </div>
      <Card className="max-w-2xl mx-auto animate-fade-in-zoom border-primary/10 bg-white">
        <CardHeader className="bg-primary/5 border-b">
          <CardTitle className="font-bold text-primary tracking-tight">Create New Lead Appeal</CardTitle>
          <CardDescription className="font-normal text-primary/70">Capture Details For Individual Support Vetting.</CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 font-normal text-primary">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-1">
                  <FormField control={form.control} name="caseId" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-bold text-primary">Case ID (DDMMYYYYXX)</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="e.g. 1202202601"
                          {...field}
                          onChange={(e) => {
                            setIsCaseIdManuallyEdited(true);
                            field.onChange(e);
                          }}
                          className="font-mono font-bold text-primary"
                        />
                      </FormControl>
                      <FormDescription className="text-[10px] font-normal text-primary/60">
                        Auto-sequential by Start Date (global across Campaigns & Leads). DB ID stays auto-generated.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}/>
                </div>
                <div className="sm:col-span-2">
                  <FormField control={form.control} name="name" render={({ field }) => (
                    <FormItem>{renderLabel('Lead Name', 'name')}<FormControl><Input placeholder="e.g. Surgery Assistance For Patient A" {...field} className="font-normal" /></FormControl><FormMessage /></FormItem>
                  )}/>
                </div>
              </div>
              <FormField control={form.control} name="description" render={({ field }) => (
                <FormItem>{renderLabel('Detailed Description', 'description')}<FormControl><Textarea placeholder="Background And Specific Needs..." {...field} rows={4} className="font-normal" /></FormControl><FormMessage /></FormItem>
              )}/>
              <FormField control={form.control} name="imageFile" render={({ field }) => (
                <FormItem>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                        <FormLabel className="font-bold text-primary">Appeal Header Background</FormLabel>
                        <label
                            htmlFor="imageFile"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-primary/20 bg-primary/5 hover:bg-primary/10 text-primary text-xs font-bold cursor-pointer transition-colors touch-manipulation"
                        >
                            <UploadCloud className="h-3.5 w-3.5" />
                            Upload Custom Image
                        </label>
                    </div>
                    <label htmlFor="imageFile" className="relative flex flex-col items-center justify-center w-full h-48 border-2 border-dashed border-primary/20 rounded-xl cursor-pointer bg-card hover:bg-secondary transition-all overflow-hidden group">
                        <input type="file" id="imageFile" className="hidden" accept="image/png, image/jpeg, image/webp" onChange={handleImageFileChange} />
                        {imagePreview || selectedDefaultImageUrl ? (
                            <>
                                <Image src={imagePreview || getImageSrc(selectedDefaultImageUrl!)} alt="Preview" fill sizes="100vw" className="object-cover rounded-xl transition-transform duration-700 group-hover:scale-105" />
                                <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent group-hover:from-black/65 transition-colors" />
                                {imagePreview ? (
                                    <Button type="button" variant="destructive" size="icon" className="absolute top-2 right-2 h-7 w-7 shadow-lg z-10" onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleRemoveImage(); }}>
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                ) : (
                                    <div className="absolute top-2 right-2 px-3 py-1 bg-primary text-white text-[9px] font-black uppercase tracking-widest rounded-full shadow-lg z-10 flex items-center gap-1">
                                        <Sparkles className="h-3 w-3" /> Registry Suggestion
                                    </div>
                                )}
                                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/70 backdrop-blur-md border border-white/25 text-white text-[11px] font-bold shadow-lg whitespace-nowrap pointer-events-none">
                                    <UploadCloud className="h-3.5 w-3.5" />
                                    Click To Upload Custom Background
                                </div>
                            </>
                        ) : (
                             <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                <UploadCloud className="w-8 h-8 mb-2 text-muted-foreground" />
                                <p className="mb-2 text-sm text-center text-muted-foreground font-normal">
                                    <span className="font-bold text-primary">Click To Upload</span> Or Drag And Drop
                                </p>
                                <p className="text-[10px] text-muted-foreground font-normal tracking-tighter">PNG, JPG, WEBP Recommended</p>
                            </div>
                        )}
                    </label>
                    
                    {/* Suggested Assets Selector */}
                    <div className="pt-4 space-y-2">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-primary/40">Suggested Registry & Gallery Backgrounds ({galleryOptions.length})</Label>
                        <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2 max-h-48 overflow-y-auto pr-1">
                            {galleryOptions.map(asset => (
                                <button
                                    key={asset.url}
                                    type="button"
                                    title={asset.label}
                                    onClick={() => {
                                        handleRemoveImage();
                                        setHasManualBackgroundPick(true);
                                        setSelectedDefaultImageUrl(asset.url);
                                    }}
                                    className={cn(
                                        "relative w-full aspect-[3/2] rounded-lg overflow-hidden border-2 transition-all bg-secondary/40",
                                        selectedDefaultImageUrl === asset.url ? "border-primary ring-2 ring-primary/20 scale-95" : "border-transparent opacity-70 hover:opacity-100"
                                    )}
                                >
                                    <Image src={getImageSrc(asset.url)} alt={asset.label} fill sizes="120px" className="object-cover" />
                                    {selectedDefaultImageUrl === asset.url && (
                                        <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
                                            <Check className="h-6 w-6 text-white" />
                                        </div>
                                    )}
                                </button>
                            ))}
                        </div>
                    </div>
                    <FormMessage />
                </FormItem>
              )}/>
                 <FormItem>
                    <FormLabel className="font-bold text-primary">Lead Documents & Proof</FormLabel>
                    <FormControl>
                        <FileUploader
                            onFilesChange={setDocumentsToUpload}
                            multiple={true}
                            acceptedFileTypes="image/png, image/jpeg, image/webp, application/pdf"
                        />
                    </FormControl>
                    <FormDescription className="text-xs font-normal opacity-70 italic">Upload Medical Reports, Marksheets, Or Verification Documents.</FormDescription>
                </FormItem>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField control={form.control} name="purpose" render={({ field }) => (
                    <FormItem>
                        {renderLabel('Purpose', 'purpose')}
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl><SelectTrigger className="font-normal"><SelectValue placeholder="Select Purpose" /></SelectTrigger></FormControl>
                            <SelectContent className="rounded-[12px] shadow-dropdown border-primary/10">
                                {leadPurposesConfig.map(p => <SelectItem key={p.id} value={p.id} className="font-normal">{p.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                        <FormMessage />
                    </FormItem>
                )}/>
                {availableCategories.length > 0 && (
                  <FormField control={form.control} name="category" render={({ field }) => (
                      <FormItem>
                          {renderLabel('Category', 'category')}
                          <Select onValueChange={field.onChange} value={field.value}>
                              <FormControl><SelectTrigger className="font-normal"><SelectValue placeholder="Select Category" /></SelectTrigger></FormControl>
                              <SelectContent className="rounded-[12px] shadow-dropdown border-primary/10">
                                  {availableCategories.map((cat: string) => <SelectItem key={cat} value={cat} className="font-normal">{cat}</SelectItem>)}
                              </SelectContent>
                          </Select>
                          <FormMessage />
                      </FormItem>
                  )}/>
                )}
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField control={form.control} name="priority" render={({ field }) => (
                    <FormItem>
                        {renderLabel('Priority Level', 'priority')}
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl><SelectTrigger className="font-normal"><SelectValue placeholder="Select Priority" /></SelectTrigger></FormControl>
                            <SelectContent className="rounded-[12px] shadow-dropdown border-primary/10">
                                {priorityLevels.map(p => <SelectItem key={p} value={p} className="font-normal">{p}</SelectItem>)}
                            </SelectContent>
                        </Select>
                        <FormMessage />
                    </FormItem>
                )}/>
              </div>

              {purpose === 'Other' && (
                <FormField control={form.control} name="purposeDetails" render={({ field }) => (
                  <FormItem>{renderLabel('Specific Purpose Details', 'purposeDetails')}<FormControl><Input {...field} className="font-normal" /></FormControl><FormMessage /></FormItem>
                )}/>
              )}

              {purpose === 'Education' && (
                <div className="space-y-4 rounded-xl border p-4 bg-primary/5 animate-fade-in-zoom border-primary/10">
                  <h3 className="text-sm font-bold tracking-tight text-primary">Academic Qualifications</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <FormField control={form.control} name="degree" render={({ field }) => (
                        <FormItem>
                            {renderLabel('Degree/Class', 'degree')}
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <FormControl><SelectTrigger className="font-normal h-8"><SelectValue placeholder="Degree..."/></SelectTrigger></FormControl>
                                <SelectContent className="rounded-[12px] shadow-dropdown border-primary/10">
                                    {educationDegrees.map(d=><SelectItem key={d} value={d} className="font-normal">{d}</SelectItem>)}
                                </SelectContent>
                            </Select>
                            <FormMessage />
                        </FormItem>
                    )}/>
                    <FormField control={form.control} name="year" render={({ field }) => (
                        <FormItem>
                            {renderLabel('Academic Year', 'year')}
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <FormControl><SelectTrigger className="font-normal h-8"><SelectValue placeholder="Year..."/></SelectTrigger></FormControl>
                                <SelectContent className="rounded-[12px] shadow-dropdown border-primary/10">
                                    {educationYears.map(y=><SelectItem key={y} value={y} className="font-normal">{y}</SelectItem>)}
                                </SelectContent>
                            </Select>
                            <FormMessage />
                        </FormItem>
                    )}/>
                    <FormField control={form.control} name="semester" render={({ field }) => (
                        <FormItem>
                            {renderLabel('Semester', 'semester')}
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <FormControl><SelectTrigger className="font-normal h-8"><SelectValue placeholder="Semester..."/></SelectTrigger></FormControl>
                                <SelectContent className="rounded-[12px] shadow-dropdown border-primary/10">
                                    {educationSemesters.map(s=><SelectItem key={s} value={s} className="font-normal">{s}</SelectItem>)}
                                </SelectContent>
                            </Select>
                            <FormMessage />
                        </FormItem>
                    )}/>
                  </div>
                </div>
              )}

              {purpose === 'Medical' && (
                <div className="space-y-4 rounded-xl border p-4 bg-primary/5 animate-fade-in-zoom border-primary/10">
                  <h3 className="text-sm font-bold tracking-tight text-primary">Medical Assessment</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <FormField control={form.control} name="diseaseIdentified" render={({ field }) => (
                        <FormItem>{renderLabel('Disease Identified', 'diseaseIdentified')}<FormControl><Input placeholder="e.g. Cataract" {...field} className="h-8 font-normal" /></FormControl><FormMessage /></FormItem>
                    )}/>
                    <FormField control={form.control} name="diseaseStage" render={({ field }) => (
                        <FormItem>{renderLabel('Stage/Condition', 'diseaseStage')}<FormControl><Input placeholder="e.g. Initial" {...field} className="h-8 font-normal" /></FormControl><FormMessage /></FormItem>
                    )}/>
                    <FormField control={form.control} name="seriousness" render={({ field }) => (
                        <FormItem>
                            {renderLabel('Urgency Level', 'seriousness')}
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <FormControl><SelectTrigger className="font-normal h-8"><SelectValue placeholder="Select Level..."/></SelectTrigger></FormControl>
                                <SelectContent className="rounded-[12px] shadow-dropdown border-primary/10">
                                    {leadSeriousnessLevels.map(level => <SelectItem key={level} value={level} className="font-normal">{level}</SelectItem>)}
                                </SelectContent>
                            </Select>
                            <FormMessage />
                        </FormItem>
                    )}/>
                  </div>
                </div>
              )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField control={form.control} name="requiredAmount" render={({ field }) => (<FormItem>{renderLabel('Required Amount (₹)', 'requiredAmount')}<FormControl><Input type="number" placeholder="e.g. 125000" {...field} className="font-normal" /></FormControl><FormMessage /></FormItem>)}/>
                    <FormField control={form.control} name="targetAmount" render={({ field }) => (<FormItem>{renderLabel('Fundraising Goal (₹)', 'targetAmount')}<FormControl><Input type="number" placeholder="e.g. 100000" {...field} className="font-normal" /></FormControl><FormMessage /></FormItem>)}/>
                </div>

                <div className="space-y-4">
                    <div>
                        <FormLabel className="text-base font-bold text-primary">Qualified Donation Types</FormLabel>
                        <FormDescription className="font-normal text-xs opacity-70">Select Which Fund Types Count Toward The Target Goal Metrics.</FormDescription>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 p-4 border rounded-xl bg-primary/5 border-primary/10">
                        <div className="flex items-center space-x-2">
                            <Checkbox 
                                id="select-all-types-lead" 
                                checked={form.watch('allowedDonationTypes')?.length === donationCategories.length} 
                                onCheckedChange={(checked) => { 
                                    form.setValue('allowedDonationTypes', checked ? [...donationCategories] : [], { shouldDirty: true, shouldValidate: true }); 
                                }} 
                            />
                            <Label htmlFor="select-all-types-lead" className="font-bold text-[10px] cursor-pointer tracking-tight">Any</Label>
                        </div>
                        {donationCategories.map((type) => (
                            <div key={type} className="flex flex-row items-center space-x-3 space-y-0">
                                <Checkbox 
                                    id={`type-lead-${type}`}
                                    checked={form.watch('allowedDonationTypes')?.includes(type)} 
                                    onCheckedChange={(checked) => { 
                                        const current = form.getValues('allowedDonationTypes') || [];
                                        const updated = checked 
                                            ? [...current, type] 
                                            : current.filter((value) => value !== type);
                                        form.setValue('allowedDonationTypes', updated, { shouldDirty: true, shouldValidate: true });
                                    }} 
                                />
                                <Label htmlFor={`type-lead-${type}`} className="font-bold text-[10px] cursor-pointer tracking-tight opacity-80">{type}</Label>
                            </div>
                        ))}
                    </div>
                </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField control={form.control} name="startDate" render={({ field }) => (<FormItem>{renderLabel('Start Date', 'startDate')}<FormControl><Input type="date" {...field} className="font-normal text-primary"/></FormControl><FormMessage /></FormItem>)}/>
                  <FormField control={form.control} name="endDate" render={({ field }) => (<FormItem>{renderLabel('End Date', 'endDate')}<FormControl><Input type="date" {...field} className="font-normal text-primary"/></FormControl><FormMessage /></FormItem>)}/>
              </div>
               <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField control={form.control} name="status" render={({ field }) => (
                      <FormItem>
                          {renderLabel('Status', 'status')}
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                              <FormControl><SelectTrigger className="font-normal"><SelectValue placeholder="Select Status" /></SelectTrigger></FormControl>
                              <SelectContent className="rounded-[12px] shadow-dropdown border-primary/10">
                                  <SelectItem value="Upcoming" className="font-normal">Upcoming</SelectItem>
                                  <SelectItem value="Active" className="font-normal">Active</SelectItem>
                                  <SelectItem value="Completed" className="font-normal">Completed</SelectItem>
                              </SelectContent>
                          </Select>
                          <FormMessage />
                      </FormItem>
                  )}/>
                  <FormField control={form.control} name="authenticityStatus" render={({ field }) => (
                      <FormItem>
                          {renderLabel('Verification Level', 'authenticityStatus')}
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                              <FormControl><SelectTrigger className="font-normal"><SelectValue placeholder="Select Authenticity" /></SelectTrigger></FormControl>
                              <SelectContent className="rounded-[12px] shadow-dropdown border-primary/10">
                                  <SelectItem value="Pending Verification" className="font-normal">Pending</SelectItem>
                                  <SelectItem value="Verified" className="font-normal text-primary">Verified</SelectItem>
                                  <SelectItem value="On Hold" className="font-normal">On Hold</SelectItem>
                                  <SelectItem value="Rejected" className="font-normal text-destructive">Rejected</SelectItem>
                                  <SelectItem value="Need More Details" className="font-normal">Need Details</SelectItem>
                              </SelectContent>
                          </Select>
                          <FormMessage />
                      </FormItem>
                  )}/>
              </div>
              <FormField control={form.control} name="publicVisibility" render={({ field }) => (
                  <FormItem>
                      {renderLabel('Public Visibility', 'publicVisibility')}
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl><SelectTrigger className="font-normal"><SelectValue placeholder="Select Visibility" /></SelectTrigger></FormControl>
                          <SelectContent className="rounded-[12px] shadow-dropdown border-primary/10">
                              <SelectItem value="Hold" className="font-normal">Hold (Private)</SelectItem>
                              <SelectItem value="Ready to Publish" className="font-normal">Ready To Publish</SelectItem>
                              <SelectItem value="Published" className="font-normal">Published</SelectItem>
                          </SelectContent>
                      </Select>
                      <FormMessage />
                  </FormItem>
              )}/>
              <div className="flex flex-col sm:flex-row justify-end gap-3 pt-6 border-t mt-6 bg-background/80 backdrop-blur-sm sticky bottom-0 p-4 z-50 shrink-0">
                  <Button type="button" variant="outline" onClick={() => router.push('/leads-members')} disabled={isLoading} className="w-full sm:w-auto font-bold border-primary/20 text-primary transition-transform active:scale-95">Discard</Button>
                  <Button type="button" variant="secondary" onClick={() => { form.reset(); setDocumentsToUpload([]); }} disabled={isLoading} className="w-full sm:w-auto font-bold transition-transform active:scale-95"><RotateCcw className="mr-2 h-4 w-4"/> Reset Form</Button>
                  <Button type="submit" disabled={isLoading} className="w-full sm:w-auto font-bold bg-primary text-white hover:bg-primary/90 shadow-md transition-transform active:scale-95 px-8">
                      {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                      Register Lead Appeal
                  </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
      
       <AlertDialog open={isDuplicateAlertOpen} onOpenChange={setIsDuplicateAlertOpen}>
        <AlertDialogContent className="rounded-[16px] border-primary/10 shadow-dropdown">
            <AlertDialogHeader>
                <AlertDialogTitle className="font-bold text-primary">Duplicate Lead Entry Detected</AlertDialogTitle>
                <AlertDialogDescription className="font-normal text-primary/70">
                    An Appeal With This Name Already Exists In The Organizational Records. Are You Certain You Want To Create A Duplicate Record?
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setLeadDataToCreate(null)} className="font-bold border-primary/20 text-primary">Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => { if (leadDataToCreate) { setIsDuplicateAlertOpen(false); setPendingCreateData(leadDataToCreate); setIsApprovalDialogOpen(true); } }} className="font-bold bg-primary text-white hover:bg-primary/90">
                    Confirm Creation
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isApprovalDialogOpen} onOpenChange={setIsApprovalDialogOpen}>
        <AlertDialogContent className="rounded-[20px] border-primary/10 shadow-2xl max-w-md">
            <AlertDialogHeader className="space-y-3">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-amber-50 rounded-full border border-amber-200 text-amber-700">
                        <ShieldCheck className="h-6 w-6" />
                    </div>
                    <AlertDialogTitle className="font-bold text-primary tracking-tight text-lg">Lead Appeal Vetting & Approval</AlertDialogTitle>
                </div>
                <AlertDialogDescription className="font-normal text-primary/80 space-y-3 text-sm leading-relaxed">
                    <p>
                        In accordance with organizational governance, newly registered lead appeals must undergo initial vetting before public dissemination.
                    </p>
                    <div className="bg-primary/5 p-4 rounded-xl border border-primary/10 space-y-2 text-xs text-primary font-medium">
                        <div className="flex justify-between items-center">
                            <span>Initial Verification Level:</span> 
                            <span className="font-bold text-amber-600 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200/60">Pending Verification</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span>Initial Public Visibility:</span> 
                            <span className="font-bold text-muted-foreground bg-secondary/30 px-2.5 py-1 rounded-full">Hold (Private)</span>
                        </div>
                    </div>
                    <p className="text-xs text-muted-foreground italic">
                        Upon submission, this appeal will be queued in the pending verification hub for review by authorized officers or administrators.
                    </p>
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="pt-4 border-t border-primary/5">
                <AlertDialogCancel onClick={() => setPendingCreateData(null)} className="font-bold border-primary/20 text-primary">Cancel</AlertDialogCancel>
                <AlertDialogAction 
                    onClick={() => { 
                        if (pendingCreateData) { 
                            const vettedData = {
                                ...pendingCreateData,
                                authenticityStatus: 'Pending Verification' as const,
                                publicVisibility: 'Hold' as const,
                                status: 'Upcoming' as const
                            };
                            setIsApprovalDialogOpen(false);
                            handleCreateLead(vettedData); 
                        } 
                    }} 
                    className="font-bold bg-primary text-white hover:bg-primary/90 shadow-md active:scale-95"
                >
                    Agree & Register Appeal
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
