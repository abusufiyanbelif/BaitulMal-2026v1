'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import Image from 'next/image';
import { 
    useFirestore, 
    useDoc, 
    errorEmitter, 
    FirestorePermissionError, 
    useCollection, 
    useMemoFirebase, 
    useStorage, 
    useAuth, 
    collection, 
    doc,
    type DocumentReference,
    updateDoc,
    serverTimestamp,
    storageRef,
    uploadBytes,
    getDownloadURL
} from '@/firebase';
import { useSession } from '@/hooks/use-session';
import { useBranding } from '@/hooks/use-branding';
import { usePaymentSettings } from '@/hooks/use-payment-settings';
import type { Campaign, Beneficiary, Donation, CampaignDocument, DonationCategory, Lead } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { 
    ArrowLeft, 
    Edit, 
    Save, 
    Share2, 
    Download, 
    UploadCloud, 
    Trash2, 
    File, 
    Target,
    Users,
    Gift,
    Hourglass,
    TrendingUp,
    PieChart as PieChartIcon,
    ZoomIn,
    ZoomOut, 
    RotateCw, 
    RefreshCw, 
    ImageIcon,
    Utensils,
    LifeBuoy,
    HandHelping,
    ShieldCheck,
    ChevronRight,
    Calendar,
    Clock,
    History,
    Sparkles,
    Check
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
    DropdownMenu, 
    DropdownMenuContent, 
    DropdownMenuItem, 
    DropdownMenuTrigger 
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useDownloadAs } from '@/hooks/use-download-as';
import { Label } from '@/components/ui/label';
import { cn, getNestedValue } from '@/lib/utils';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { ShareDialog } from '@/components/share-dialog';
import { donationCategories, priorityLevels } from '@/lib/modules';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { FileUploader } from '@/components/file-uploader';
import { Switch } from '@/components/ui/switch';
import { BrandedLoader } from '@/components/branded-loader';
import Resizer from 'react-image-file-resizer';
import Link from 'next/link';
import { Skeleton } from '@/components/ui/skeleton';
import { Checkbox } from '@/components/ui/checkbox';
import {
  RadialBarChart,
  RadialBar,
  PolarAngleAxis,
  PieChart,
  Pie,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer
} from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent
} from '@/components/ui/chart';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import type { ChartConfig } from '@/components/ui/chart';
import { recalculateCampaignGoalAction } from '../../actions';
import { syncInitiativeTotalsByIdAction } from '@/app/donations/actions';
import { updateSingleUseCaseIdAction } from '@/app/settings/data-health/actions';
import { getStorageFolderPath, buildInitiativeBackgroundNames, buildScopedDocumentNames } from '@/lib/storage-path';
import { PendingUpdateWarning } from '@/components/pending-update-warning';
import { VerificationRequestDialog } from '@/components/verification-request-dialog';
import { checkPendingVerificationAction, cleanupPendingVerificationsAction } from '@/app/verifications/actions';
import { recordAuditLogAction } from '@/app/audit/actions';
import { generateChanges, getImageSrc, serializeForAction, isDonationLinkedToInitiative, getDonationLinkForInitiative } from '@/lib/utils';
import { notifyCampaignAction } from '@/app/messages/actions';
import { AuditHistory } from '@/components/audit-history';
import { getDefaultImage, defaultRegistryAssets } from '@/lib/default-images';
import { PurposePlaceholder } from '@/components/purpose-placeholder';
import type { PendingVerification } from '@/lib/types';

const donationCategoryChartConfig = {
    Fitra: { label: "Fitra", color: "hsl(var(--chart-3))" },
    Zakat: { label: "Zakat", color: "hsl(var(--chart-1))" },
    Sadaqah: { label: "Sadaqah", color: "hsl(var(--chart-2))" },
    Fidiya: { label: "Fidiya", color: "hsl(var(--chart-7))" },
    Lillah: { label: "Lillah", color: "hsl(var(--chart-4))" },
    Interest: { label: "Interest", color: "hsl(var(--chart-5))" },
    Loan: { label: "Loan", color: "hsl(var(--chart-6))" },
    'Monthly Contribution': { label: "Monthly Contribution", color: "hsl(var(--chart-8))" },
} satisfies ChartConfig;

const donationPaymentTypeChartConfig = {
    Cash: { label: "Cash", color: "hsl(var(--chart-1))" },
    'Online Payment': { label: "Online Payment", color: "hsl(var(--chart-2))" },
    Check: { label: "Check", color: "hsl(var(--chart-5))" },
    Other: { label: "Other", color: "hsl(var(--chart-4))" },
} satisfies ChartConfig;

export default function CampaignSummaryPage() {
    const params = useParams();
    const pathname = usePathname();
    const router = useRouter();
    const campaignId = params?.campaignId as string;
    const firestore = useFirestore();
    const storage = useStorage();
    const auth = useAuth();
    const { toast } = useToast();
    const { userProfile, isLoading: isProfileLoading } = useSession();
    const { brandingSettings, isLoading: isBrandingLoading } = useBranding();
    const { paymentSettings, isLoading: isPaymentLoading } = usePaymentSettings();
    const { download } = useDownloadAs();

    const canReadSummary = userProfile?.role === 'Admin' || !!getNestedValue(userProfile, 'permissions.campaigns.summary.read', false);
    const canReadRation = userProfile?.role === 'Admin' || !!getNestedValue(userProfile, 'permissions.campaigns.ration.read', false);
    const canReadBeneficiaries = userProfile?.role === 'Admin' || !!getNestedValue(userProfile, 'permissions.campaigns.beneficiaries.read', false);
    const canReadDonations = userProfile?.role === 'Admin' || !!getNestedValue(userProfile, 'permissions.campaigns.donations.read', false);
    const canUpdateSummary = userProfile?.role === 'Admin' || !!getNestedValue(userProfile, 'permissions.campaigns.update', false) || !!getNestedValue(userProfile, 'permissions.campaigns.summary.update', false);



    const [editMode, setEditMode] = useState(false);
    const [editableCampaign, setEditableCampaign] = useState<Partial<Campaign>>({});
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [isImageDeleted, setIsImageDeleted] = useState(false);
    const [isClient, setIsClient] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isRecalculating, setIsRecalculating] = useState(false);

    const [newDocuments, setNewDocuments] = useState<File[]>([]);
    const [existingDocuments, setExistingDocuments] = useState<CampaignDocument[]>([]);
    const [shopPhonePrefix, setShopPhonePrefix] = useState('+91');
    
    const [isShareDialogOpen, setIsShareDialogOpen] = useState(false);
    const [shareDialogData, setShareDialogData] = useState({ title: '', text: '', url: '' });

    const [isImageViewerOpen, setIsImageViewerOpen] = useState(false);
    const [imageToView, setImageToView] = useState<{url: string, name: string} | null>(null);
    const [zoom, setZoom] = useState(1);
    const [rotation, setRotation] = useState(0);

    const [isVerificationDialogOpen, setIsVerificationDialogOpen] = useState(false);
    const [pendingSaveData, setPendingSaveData] = useState<any>(null);
    const [existingPendingRequest, setExistingPendingRequest] = useState<PendingVerification | null>(null);
    const [selectedDefaultImageUrl, setSelectedDefaultImageUrl] = useState<string | null>(null);

    const [isEditCaseIdOpen, setIsEditCaseIdOpen] = useState(false);
    const [newCaseIdInput, setNewCaseIdInput] = useState('');
    const [isUpdatingCaseId, setIsUpdatingCaseId] = useState(false);

    const handleOpenEditCaseId = () => {
        setNewCaseIdInput(campaign?.caseId || '');
        setIsEditCaseIdOpen(true);
    };

    const handleSaveCaseId = async () => {
        if (!newCaseIdInput || !userProfile || !campaignId) return;
        setIsUpdatingCaseId(true);
        try {
            const result = await updateSingleUseCaseIdAction(
                'campaigns',
                campaignId,
                campaign?.caseId,
                newCaseIdInput,
                { id: userProfile.id, name: userProfile.name }
            );
            if (result.success) {
                toast({ title: 'Case ID Updated', description: result.message, variant: 'success' });
                setIsEditCaseIdOpen(false);
                forceRefetchCampaign();
            } else {
                toast({ title: 'Update Failed', description: result.message, variant: 'destructive' });
            }
        } finally {
            setIsUpdatingCaseId(false);
        }
    };

    const summaryRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!campaignId) return;
        checkPendingVerificationAction(campaignId).then(setExistingPendingRequest);
    }, [campaignId, editMode]);

    const campaignDocRef = useMemoFirebase(() => (firestore && campaignId) ? doc(firestore, 'campaigns', campaignId) as DocumentReference<Campaign> : null, [firestore, campaignId]);
    const beneficiariesCollectionRef = useMemoFirebase(() => (firestore && campaignId) ? collection(firestore, `campaigns/${campaignId}/beneficiaries`) : null, [firestore, campaignId]);
    const allDonationsCollectionRef = useMemoFirebase(() => (firestore) ? collection(firestore, 'donations') : null, [firestore]);
    const allCampaignsRef = useMemoFirebase(() => firestore ? collection(firestore, 'campaigns') : null, [firestore]);
    const allLeadsRef = useMemoFirebase(() => firestore ? collection(firestore, 'leads') : null, [firestore]);

    const { data: campaign, isLoading: isCampaignLoading, forceRefetch: forceRefetchCampaign } = useDoc<Campaign>(campaignDocRef);
    const { data: beneficiaries, isLoading: areBeneficiariesLoading } = useCollection<Beneficiary>(beneficiariesCollectionRef);
    const { data: allDonations, isLoading: areDonationsLoading } = useCollection<Donation>(allDonationsCollectionRef);
    const { data: globalCampaigns } = useCollection<Campaign>(allCampaignsRef);
    const { data: globalLeads } = useCollection<Lead>(allLeadsRef);

    const galleryImages = useMemo(() => {
        const urls = new Set<string>();
        defaultRegistryAssets.forEach(a => urls.add(a.url));
        if (globalCampaigns) globalCampaigns.forEach(c => { if (c.imageUrl && !c.imageUrl.startsWith('data:')) urls.add(c.imageUrl); });
        if (globalLeads) globalLeads.forEach(l => { if (l.imageUrl && !l.imageUrl.startsWith('data:')) urls.add(l.imageUrl); });
        return Array.from(urls);
    }, [globalCampaigns, globalLeads]);

    const isLegacyData = useMemo(() => {
        return !!(campaign && !campaign.itemCategories && (campaign as any).rationLists);
    }, [campaign]);
    
    const visibilityRef = useMemoFirebase(() => (firestore) ? doc(firestore, 'settings', 'campaign_visibility') : null, [firestore]);
    const { data: visibilitySettings } = useDoc<any>(visibilityRef);

    const configRef = useMemoFirebase(() => (firestore) ? doc(firestore, 'settings', 'campaign_config') : null, [firestore]);
    const { data: configSettings } = useDoc<any>(configRef);

    const effectiveVerificationMode = useMemo(() => {
        const rawMode = configSettings?.verificationMode || (configSettings?.isVerificationRequired ? 'Mandatory' : 'Disabled');
        // Per user request: Active or Completed records make approval optional (bypassable)
        if (rawMode !== 'Disabled' && rawMode !== 'disabled' && (campaign?.status === 'Active' || campaign?.status === 'Completed')) {
            return 'Optional';
        }
        return rawMode;
    }, [configSettings, campaign?.status]);

    useEffect(() => { setIsClient(true); }, []);

    const isRationInitiative = useMemo(() => {
        return campaign?.category === 'Ration';
    }, [campaign]);

    const itemGivenLabel = useMemo(() => isRationInitiative ? 'Kits Given' : 'Assistance Given', [isRationInitiative]);
    const itemPendingLabel = useMemo(() => isRationInitiative ? 'Pending Kits' : 'Pending Support', [isRationInitiative]);

    const beneficiaryGroups = useMemo(() => {
        if (!campaign || !beneficiaries) return [];
        const categories = (campaign.itemCategories || []).filter(c => c.name !== 'Item Price List');
        
        const groups = categories.map(cat => {
            const groupBeneficiaries = beneficiaries.filter(b => b.itemCategoryId === cat.id);
            const count = groupBeneficiaries.length;
            const totalAmount = groupBeneficiaries.reduce((sum, b) => sum + (b.kitAmount || 0), 0);
            const zakatAmount = groupBeneficiaries.reduce((sum, b) => sum + (b.isEligibleForZakat ? (b.zakatAllocation || 0) : 0), 0);
            const kitAmount = cat.items.reduce((sum, item) => sum + (Number(item.price) || 0), 0);
            
            let displayName = cat.name;
            if (isRationInitiative) {
                if (cat.minMembers === 1 && cat.maxMembers === 1) displayName = `Member (1)`;
                else if (cat.minMembers !== undefined && cat.maxMembers !== undefined) displayName = `Members (${cat.minMembers}-${cat.maxMembers})`;
            }

            return { id: cat.id, name: displayName, count, kitAmount, totalAmount, zakatAmount, combinedAmount: totalAmount + zakatAmount };
        });

        const categorizedIds = new Set(categories.map(c => c.id));
        const uncategorized = beneficiaries.filter(b => !b.itemCategoryId || !categorizedIds.has(b.itemCategoryId));
        
        if (uncategorized.length > 0) {
            const totalAmount = uncategorized.reduce((sum, b) => sum + (b.kitAmount || 0), 0);
            const zakatAmount = uncategorized.reduce((sum, b) => sum + (b.isEligibleForZakat ? (b.zakatAllocation || 0) : 0), 0);
            const avgKitAmount = totalAmount / uncategorized.length;
            
            groups.push({
                id: 'uncategorized',
                name: 'Uncategorized / Legacy',
                count: uncategorized.length,
                kitAmount: avgKitAmount || 0,
                totalAmount: totalAmount,
                zakatAmount,
                combinedAmount: totalAmount + zakatAmount
            });
        }

        return groups;
    }, [campaign, beneficiaries, isRationInitiative]);

    const calculatedRequirementTotal = useMemo(() => {
        return beneficiaryGroups.reduce((sum, g) => sum + g.totalAmount, 0);
    }, [beneficiaryGroups]);

    const fundingData = useMemo(() => {
        if (!allDonations || !campaign || !beneficiaries) return null;
        
        const donationsList = allDonations.filter(d => isDonationLinkedToInitiative(d, campaign.id, campaign.caseId, 'campaign'));

        const verifiedDonationsList = donationsList.filter(d => d.status === 'Verified');
    
        const amountsByCategory: Record<DonationCategory, number> = donationCategories.reduce((acc, cat) => ({...acc, [cat]: 0}), {} as Record<DonationCategory, number>);
        const categoryMap = donationCategories.reduce((acc, cat) => ({...acc, [cat.toLowerCase()]: cat}), {} as Record<string, DonationCategory>);
        
        const paymentTypeStats: Record<string, { count: number, amount: number }> = {};
        let zakatForGoalAmount = 0;

        verifiedDonationsList.forEach(d => {
            let amountForThisCampaign = 0;
            const campaignLink = getDonationLinkForInitiative(d, campaign.id, campaign.caseId, 'campaign');

            if (campaignLink) {
                amountForThisCampaign = campaignLink.amount;
            } else if ((!d.linkSplit || d.linkSplit.length === 0) && ((d as any).campaignId === campaign.id || d.caseId === campaign.caseId)) {
                amountForThisCampaign = d.amount;
            } else { return; }

            if (amountForThisCampaign === 0) return;

            const paymentType = d.donationType || 'Other';
            if (!paymentTypeStats[paymentType]) {
                paymentTypeStats[paymentType] = { count: 0, amount: 0 };
            }
            paymentTypeStats[paymentType].count += 1;
            paymentTypeStats[paymentType].amount += amountForThisCampaign;

            const totalDonationAmount = d.amount > 0 ? d.amount : 1;
            const proportionForThisCampaign = amountForThisCampaign / totalDonationAmount;

            const splits = d.typeSplit && d.typeSplit.length > 0 ? d.typeSplit : (d.type ? [{ category: d.type as DonationCategory, amount: d.amount, forFundraising: true }] : []);
            
            splits.forEach((split: any) => {
                const rawCategory = (split.category as string || '').trim();
                const normalizedCategory = rawCategory === 'General' || rawCategory === 'Sadqa' ? 'Sadaqah' : rawCategory;
                const category = categoryMap[normalizedCategory.toLowerCase()];

                if (category) {
                    const allocatedAmount = split.amount * proportionForThisCampaign;
                    amountsByCategory[category] += allocatedAmount;
                    const isForFundraising = category !== 'Zakat' || split.forFundraising !== false;
                    if (category === 'Zakat' && isForFundraising) zakatForGoalAmount += allocatedAmount;
                }
            });
        });
        
        const zakatAllocated = beneficiaries.filter(b => b.isEligibleForZakat && b.zakatAllocation).reduce((sum, b) => sum + (b.zakatAllocation || 0), 0);
        const zakatGiven = beneficiaries.filter(b => b.isEligibleForZakat && b.zakatAllocation && b.status === 'Given').reduce((sum, b) => sum + (b.zakatAllocation || 0), 0);
        const zakatPending = zakatAllocated - zakatGiven;
        const totalZakatReceived = amountsByCategory.Zakat || 0;
        const totalZakatBalance = totalZakatReceived - zakatAllocated;

        const allowedTypes = campaign.allowedDonationTypes && campaign.allowedDonationTypes.length > 0
            ? campaign.allowedDonationTypes
            : [...donationCategories];
        const isZakatAllowedInGoal = allowedTypes.some(t => t.toLowerCase() === 'zakat');

        // When Zakat is enabled in Campaign Goal Types, all Zakat beyond direct cash disbursements counts toward Goal
        const zakatSurplus = isZakatAllowedInGoal
            ? Math.max(0, totalZakatReceived - zakatAllocated)
            : 0;

        const rawTotalCollected = Object.entries(amountsByCategory)
            .filter(([category]) => {
                const cat = category as DonationCategory;
                return allowedTypes.some(t => t.toLowerCase() === cat.toLowerCase());
            })
            .reduce((sum, [category, amount]) => {
                if (category === 'Zakat') return sum + zakatSurplus;
                return sum + amount;
            }, 0);

        const excludedNonZakatTotal = Object.entries(amountsByCategory)
            .filter(([category]) => {
                const cat = category as DonationCategory;
                return cat !== 'Zakat' && !allowedTypes.some(t => t.toLowerCase() === cat.toLowerCase());
            })
            .reduce((sum, [, amount]) => sum + amount, 0);

        const targetAmount = Math.max(campaign.targetAmount || 0, calculatedRequirementTotal);
        const totalCollectedForGoal = rawTotalCollected;
        const fundingProgress = targetAmount > 0 ? (totalCollectedForGoal / targetAmount) * 100 : 0;
        const goalShortfall = Math.max(0, targetAmount - totalCollectedForGoal);
        const totalCombinedAidCost = calculatedRequirementTotal + zakatAllocated;

        return { 
            totalCollectedForGoal, 
            fundingProgress, 
            targetAmount, 
            goalShortfall,
            totalCombinedAidCost,
            allowedTypes,
            isZakatAllowedInGoal,
            zakatForGoalAmount,
            excludedNonZakatTotal,
            totalBeneficiaries: beneficiaries.length, 
            beneficiariesGiven: beneficiaries.filter(b => b.status === 'Given').length, 
            beneficiariesPending: beneficiaries.length - beneficiaries.filter(b => b.status === 'Given').length, 
            zakatAllocated, zakatGiven, zakatPending, zakatSurplus, totalZakatBalance, amountsByCategory, paymentTypeStats,
            grandTotal: Object.values(amountsByCategory).reduce((sum, val) => sum + val, 0)
        };
    }, [allDonations, campaign, beneficiaries, calculatedRequirementTotal]);

    const paymentTypeChartData = useMemo(() => {
        if (!fundingData?.paymentTypeStats) return [];
        return Object.entries(fundingData.paymentTypeStats).map(([name, stats]) => ({
            name, 
            value: stats.amount, 
            count: stats.count,
            fill: `var(--color-${name.replace(/\s+/g, '')})`
        }));
    }, [fundingData]);

    const chartDataValues = useMemo(() => {
        return fundingData?.amountsByCategory ? Object.entries(fundingData.amountsByCategory).map(([name, value]) => ({ 
            name, value, fill: `var(--color-${name.replace(/\s+/g, '')})` 
        })) : [];
    }, [fundingData]);

    useEffect(() => {
        if (campaign && !editMode) {
             setEditableCampaign({
                name: campaign.name || '',
                description: campaign.description || '',
                startDate: campaign.startDate || '',
                endDate: campaign.endDate || '',
                category: campaign.category || 'General',
                status: campaign.status || 'Upcoming',
                priority: campaign.priority || 'Low',
                targetAmount: campaign.targetAmount || 0,
                authenticityStatus: campaign.authenticityStatus || 'Pending Verification',
                publicVisibility: campaign.publicVisibility || 'Hold',
                allowedDonationTypes: campaign.allowedDonationTypes || [...donationCategories],
                imageUrl: campaign.imageUrl || '',
                imageUrlFilename: campaign.imageUrlFilename || '',
                shopName: campaign.shopName || '',
                shopContact: campaign.shopContact || '',
                shopAddress: campaign.shopAddress || '',
                priceDate: campaign.priceDate || '',
                itemCategories: campaign.itemCategories || [],
                showCustomImage: campaign.showCustomImage ?? true,
            });
            if (campaign.shopContact && campaign.shopContact.startsWith('+')) {
                const match = campaign.shopContact.match(/^(\+\d+)/);
                if (match) {
                    setShopPhonePrefix(match[1]);
                }
            }
            setExistingDocuments(campaign?.documents || []);
            setImagePreview(campaign?.imageUrl || null);
            setIsImageDeleted(false);
            setImageFile(null);
            setNewDocuments([]);
            setSelectedDefaultImageUrl(null);
        }
    }, [campaign, editMode]);

    const purpose = useMemo(() => {
        if (editableCampaign.category === 'Ration' || editableCampaign.category === 'Relief') return editableCampaign.category;
        return 'Charity';
    }, [editableCampaign.category]);

    // Handle default image suggestions when purpose changes
    useEffect(() => {
        // Only suggest a default image if there's no existing image, we're in edit mode, and the user hasn't explicitly deleted the current image
        if (editMode && purpose && !editableCampaign.imageUrl && !imagePreview && !isImageDeleted) {
            const suggested = getDefaultImage(purpose);
            setSelectedDefaultImageUrl(suggested);
        }
    }, [purpose, editMode, editableCampaign.imageUrl, imagePreview, isImageDeleted]);

    const isLoadingPage = isCampaignLoading || isProfileLoading || areBeneficiariesLoading || isBrandingLoading || isPaymentLoading;

    if (isLoadingPage) return <BrandedLoader message="Initializing Campaign Summary..." />;

    if (!campaign) return <p className="text-center mt-20 text-primary font-bold">Campaign Record Not Found.</p>;

    const handleFieldChange = (field: keyof Campaign, value: any) => {
        setEditableCampaign(p => ({...p, [field]: value}));
    };

    const handleImageFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) {
            setImageFile(file);
            const reader = new FileReader();
            reader.onloadend = () => { setImagePreview(reader.result as string); };
            reader.readAsDataURL(file);
            setIsImageDeleted(false);
        }
    };
    
    const handleRemoveImage = () => { 
        setImageFile(null); 
        setImagePreview(null); 
        setSelectedDefaultImageUrl(null);
        setIsImageDeleted(true); 
    };

    const handleRemoveExistingDocument = (urlToRemove: string) => {
        setExistingDocuments(prev => prev.filter(doc => doc.url !== urlToRemove));
    };

    const handleToggleDocumentPublic = (urlToToggle: string) => {
        setExistingDocuments(prev => prev.map(doc => doc.url === urlToToggle ? { ...doc, isPublic: !doc.isPublic } : doc));
    };

    const quickToggleDocumentPublic = async (docToToggle: CampaignDocument) => {
        if (!campaignDocRef || !campaign?.documents || !canUpdateSummary) return;
        const newDocs = campaign.documents.map(doc => doc.url === docToToggle.url ? { ...doc, isPublic: !doc.isPublic } : doc);
        try {
            await updateDoc(campaignDocRef, { documents: newDocs, updatedAt: serverTimestamp() });
            toast({ title: "Visibility Updated", variant: "success" });
        } catch (serverError: any) {
            errorEmitter.emit('permission-error', new FirestorePermissionError({ path: campaignDocRef.path, operation: 'update', requestResourceData: { documents: newDocs } }));
        }
    };

    const isVisible = (key: string) => {
        return visibilitySettings?.[`member_${key}`] !== false;
    };

    const handleSave = async () => {
        if (!campaignDocRef || !userProfile || !canUpdateSummary || !storage) return;
        const hasFileToUpload = !!imageFile || newDocuments.length > 0;
        if (hasFileToUpload && !auth?.currentUser) {
            toast({ title: "Verification Error", description: "Authorization Session Expired.", variant: "destructive" });
            return;
        }
        setIsSubmitting(true);
        let imageUrl = editableCampaign.imageUrl || '';
        let imageUrlFilename = editableCampaign.imageUrlFilename || '';

        // Priority 1: New File Upload
        const effectiveCaseId = editableCampaign.caseId || campaign?.caseId;
        const storageFolder = getStorageFolderPath('campaigns', effectiveCaseId, campaignId);
        if (imageFile) {
            try {
                const resizedBlob = await new Promise<Blob>((resolve) => {
                    (Resizer as any).imageFileResizer(imageFile, 1024, 1024, 'PNG', 85, 0, (blob: any) => resolve(blob as Blob), 'blob');
                });
                const dateStr = new Date().toISOString().split('T')[0];
                const bgNames = buildInitiativeBackgroundNames('campaign', effectiveCaseId, campaignId, editableCampaign.name || campaign?.name, dateStr);
                const filePath = `${storageFolder}/${bgNames.storageFileName}`;
                const fileRef = storageRef(storage, filePath);
                await uploadBytes(fileRef, resizedBlob);
                imageUrl = await getDownloadURL(fileRef);
                imageUrlFilename = bgNames.dbFilename;
            } catch (uploadError) {
                toast({ title: 'Image Upload Failed', variant: 'destructive'});
                setIsSubmitting(false);
                return;
            }
        } 
        // Priority 2: Gallery Selection (User picked an existing image)
        else if (selectedDefaultImageUrl) {
            imageUrl = selectedDefaultImageUrl;
            imageUrlFilename = 'registry_default.png';
        }
        // Priority 3: Explicit Deletion (User clicked "Remove")
        else if (isImageDeleted) {
            imageUrl = '';
            imageUrlFilename = '';
        }
        // Priority 4: Keep Existing (Handled by the initial let assignments)
        const documentUploadPromises = newDocuments.map(async (file, idx) => {
            const docNames = buildScopedDocumentNames(file.name, effectiveCaseId, campaignId, Date.now() + idx);
            const fileRef = storageRef(storage, `${storageFolder}/documents/${docNames.storageFileName}`);
            await uploadBytes(fileRef, file);
            const url = await getDownloadURL(fileRef);
            return { name: docNames.dbDocumentName, url, uploadedAt: new Date().toISOString(), isPublic: false };
        });
        const uploadedDocuments = await Promise.all(documentUploadPromises);
        const finalDocuments = [...existingDocuments, ...uploadedDocuments];
        const saveData: Partial<Campaign> = {
            ...editableCampaign,
            targetAmount: Number(editableCampaign.targetAmount) || 0,
            imageUrl: imageUrl,
            imageUrlFilename: imageUrlFilename,
            documents: finalDocuments,
            updatedAt: serverTimestamp(),
            updatedById: userProfile.id,
            updatedByName: userProfile.name,
            showCustomImage: editableCampaign.showCustomImage,
        };
        setPendingSaveData(saveData);

        const isApprovalRequired = effectiveVerificationMode !== 'Disabled' && effectiveVerificationMode !== 'disabled';

        if (isApprovalRequired) {
            setIsVerificationDialogOpen(true);
        } else {
            // Apply changes directly
            if (campaignId && firestore && campaign) {
                // Calculate changed fields for notification
                const changedFields = Object.keys(saveData).filter(key => 
                    JSON.stringify((saveData as any)[key]) !== JSON.stringify((campaign as any)[key])
                ).map(key => key.charAt(0).toUpperCase() + key.slice(1));

                await updateDoc(doc(firestore, 'campaigns', campaignId), saveData);
                await syncInitiativeTotalsByIdAction('campaign', campaignId);
                await notifyCampaignAction(campaignId, 'campaign_milestone', {
                    actionType: 'Direct Summary Update',
                    summary: changedFields.length > 0 ? `Updated: ${changedFields.join(', ')}` : 'Manual record re-save'
                });
                toast({ title: 'Summary Updated', description: 'Changes applied successfully.', variant: 'success' });
                setEditMode(false);
                forceRefetchCampaign();
            }
        }
        setIsSubmitting(false);
    };
    
    const handleDownload = (format: 'png' | 'pdf') => {
        download(format, { contentRef: summaryRef, documentTitle: `Campaign Summary: ${campaign?.name}`, documentName: `campaign-summary-${campaignId}`, brandingSettings, paymentSettings });
    };

    const handleViewImage = (url: string, name: string) => {
        setImageToView({ url, name });
        setZoom(1);
        setRotation(0);
        setIsImageViewerOpen(true);
    };

    const publicDocuments = campaign.documents?.filter(d => d.isPublic) || [];
    const FallbackIcon = campaign?.category === 'Ration' ? Utensils : campaign?.category === 'Relief' ? LifeBuoy : HandHelping;

    return (
        <main className="container mx-auto p-4 md:p-8 text-primary font-normal overflow-hidden">
             {isSubmitting && <BrandedLoader message="Securing Campaign Details..." />}
             <div className="mb-4 transition-all duration-300 hover:-translate-x-1"><Button variant="outline" asChild className="font-bold border-primary/20 transition-transform active:scale-95 text-primary">
                <Link href="/campaign-members"><ArrowLeft className="mr-2 h-4 w-4" /> All Campaigns</Link></Button>
            </div>
            <div className="flex justify-between items-center mb-4 flex-wrap gap-2 animate-fade-in-up">
                 <div className="space-y-1">
                    {editMode ? ( <Input id="name" value={editableCampaign.name || ''} onChange={(e) => handleFieldChange('name', e.target.value)} className="text-3xl font-bold h-auto p-0 border-0 shadow-none focus-visible:ring-0 text-primary" /> ) : ( <h1 className="text-3xl font-bold text-primary tracking-tight">{campaign?.name}</h1> )}
                    <div className="flex items-center gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 bg-primary/5 px-2.5 py-0.5 rounded-full border border-primary/10">
                            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Case ID:</span>
                            <span className="text-xs font-mono font-bold text-primary">{campaign?.caseId || 'Unassigned'}</span>
                            {canUpdateSummary && (
                                <button
                                    type="button"
                                    onClick={handleOpenEditCaseId}
                                    className="ml-1 text-primary/60 hover:text-primary transition-colors p-0.5"
                                    title="Edit Campaign Case ID"
                                >
                                    <Edit className="h-3 w-3" />
                                </button>
                            )}
                        </div>
                        <Badge variant="outline" className="text-[10px] font-bold tracking-tight capitalize">{campaign?.status}</Badge>
                        <Badge variant={campaign?.authenticityStatus === 'Verified' ? 'eligible' : 'outline'} className="text-[10px] font-bold flex items-center gap-1 capitalize">
                            <ShieldCheck className="h-3 w-3" />
                            {campaign?.authenticityStatus}
                        </Badge>
                        <Badge variant={campaign?.priority === 'Urgent' ? 'destructive' : 'outline'} className={cn("text-[10px] font-bold capitalize", campaign?.priority === 'Urgent' && "animate-in fade-in slide-in-from-left")}>
                            {campaign?.priority || 'Low'} Priority
                        </Badge>
                    </div>
                </div>
                <div className="flex gap-2">
                    {!editMode && (
                        <>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild><Button variant="outline" className="font-bold active:scale-95 transition-all duration-300 hover:shadow-md border-primary/20 text-primary"><Download className="mr-2 h-4 w-4" /> Download</Button></DropdownMenuTrigger>
                                <DropdownMenuContent className="animate-fade-in-zoom border-primary/10 shadow-dropdown"><DropdownMenuItem onClick={() => handleDownload('png')} className="font-normal text-primary">Image (PNG)</DropdownMenuItem><DropdownMenuItem onClick={() => handleDownload('pdf')} className="font-normal text-primary">PDF File</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
                            <Button 
                                onClick={() => { 
                                    if(campaign && fundingData) {
                                        const richText = `*Campaign: ${campaign.name}*\n` +
                                            `🆔 Campaign / Case ID: ${campaign.caseId || campaign.id}\n` +
                                            `🏷️ Category: ${campaign.category}\n` +
                                            `💰 Target Goal: ₹${fundingData.targetAmount.toLocaleString('en-IN')}\n` +
                                            `📈 Collected: ₹${fundingData.totalCollectedForGoal.toLocaleString('en-IN')}\n` +
                                            `🗓️ Period: ${campaign.startDate || 'N/A'} to ${campaign.endDate || 'N/A'}\n\n` +
                                            `${campaign.description?.substring(0, 500) || 'Support our mission.'}`;
                                            
                                        setShareDialogData({ 
                                            title: `Campaign: ${campaign.name}`, 
                                            text: richText, 
                                            url: window.location.origin + `/campaign-public/${campaignId}/summary` 
                                        }); 
                                        setIsShareDialogOpen(true); 
                                    } 
                                }} 
                                variant="outline" 
                                className="font-bold active:scale-95 transition-all duration-300 hover:shadow-md border-primary/20 text-primary"
                            >
                                <Share2 className="mr-2 h-4 w-4" /> Share
                            </Button>
                        </>
                    )}
                    {canUpdateSummary && userProfile && (
                        <>
                            {!editMode && (
                                <Button 
                                    variant="outline" 
                                    onClick={async () => {
                                        setIsSubmitting(true);
                                        try {
                                            const res = await recalculateCampaignGoalAction(campaignId as string);
                                            toast({ title: res.success ? 'Success' : 'Error', description: res.message, variant: res.success ? 'success' : 'destructive' });
                                            if (res.success) forceRefetchCampaign();
                                        } finally {
                                            setIsSubmitting(false);
                                        }
                                    }}
                                    className="font-bold border-primary/20 text-primary hover:bg-primary/5"
                                >
                                    <RefreshCw className="mr-2 h-4 w-4" /> Recalculate Goal
                                </Button>
                            )}
                            { !editMode ? ( 
                                <Button 
                                    onClick={() => setEditMode(true)} 
                                    disabled={isLegacyData || (!!existingPendingRequest && userProfile?.role !== 'Admin')} 
                                    className={cn(
                                        "font-bold shadow-md active:scale-95 transition-all duration-300 hover:shadow-xl",
                                        (isLegacyData || (existingPendingRequest && userProfile?.role !== 'Admin')) ? "bg-muted text-muted-foreground" : "bg-primary hover:bg-primary/90 text-white"
                                    )}
                                >
                                    <Edit className="mr-2 h-4 w-4" /> 
                                    {existingPendingRequest ? "Approval Pending" : "Edit Details"}
                                </Button> 
                            ) : ( 
                                <div className="flex gap-2">
                                    <Button variant="outline" onClick={() => setEditMode(false)} className="font-bold border-primary/20 text-primary transition-transform">Cancel</Button>
                                    <Button onClick={handleSave} className="bg-primary hover:bg-primary/90 text-white font-bold shadow-md active:scale-95 transition-all duration-300 hover:shadow-xl"><Save className="mr-2 h-4 w-4" /> Save Modifications</Button>
                                </div> 
                            ) }
                        </>
                    )}
                </div>
            </div>

             <div className="mb-6 animate-fade-in-up" style={{ animationDelay: '100ms' }}>
                <ScrollArea className="w-full">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 w-full bg-transparent p-0 border-b border-primary/10 pb-4">
                        <Link href={`/campaign-members/${campaignId}/summary`} className={cn("inline-flex items-center justify-center whitespace-nowrap rounded-md px-4 py-2 text-sm font-bold transition-all duration-300 border border-primary/10 active:scale-95", pathname === `/campaign-members/${campaignId}/summary` ? "bg-primary text-white shadow-md" : "text-muted-foreground hover:bg-primary/10 hover:text-primary")}>Summary</Link>
                        {canReadRation && ( <Link href={`/campaign-members/${campaignId}`} className={cn("inline-flex items-center justify-center whitespace-nowrap rounded-md px-4 py-2 text-sm font-bold transition-all duration-300 border border-primary/10 active:scale-95", pathname === `/campaign-members/${campaignId}` ? "bg-primary text-white shadow-md" : "text-muted-foreground hover:bg-primary/10 hover:text-primary")}>Item Lists</Link> )}
                        {canReadBeneficiaries && ( <Link href={`/campaign-members/${campaignId}/beneficiaries`} className={cn("inline-flex items-center justify-center whitespace-nowrap rounded-md px-4 py-2 text-sm font-bold transition-all duration-300 border border-primary/10 active:scale-95", pathname.startsWith(`/campaign-members/${campaignId}/beneficiaries`) ? "bg-primary text-white shadow-md" : "text-muted-foreground font-bold hover:bg-primary/10 hover:text-primary")}>Beneficiaries</Link> )}
                         {canReadDonations && ( <Link href={`/campaign-members/${campaignId}/donations`} className={cn("inline-flex items-center justify-center whitespace-nowrap rounded-md px-4 py-2 text-sm font-bold transition-all duration-300 border border-primary/10 active:scale-95", pathname.startsWith(`/campaign-members/${campaignId}/donations`) ? "bg-primary text-white shadow-md" : "text-muted-foreground hover:bg-primary/10 hover:text-primary")}>Donation Log</Link> )}
                         <Link href={`/campaign-members/${campaignId}/audit`} className={cn("inline-flex items-center justify-center whitespace-nowrap rounded-md px-4 py-2 text-sm font-bold transition-all duration-300 border border-primary/10 active:scale-95", pathname.endsWith('/audit') ? "bg-primary text-white shadow-md" : "text-muted-foreground hover:bg-primary/10 hover:text-primary")}>Audit Trail</Link>
                    </div>
                    <ScrollBar orientation="horizontal" className="hidden" />
                </ScrollArea>
            </div>

            <div className="mb-6">
                <PendingUpdateWarning targetId={campaignId} module="campaigns" />
            </div>

            <div className="space-y-6" ref={summaryRef}>
                <Card className="animate-fade-in-up shadow-md border-primary/10 bg-white transition-all duration-300 hover:shadow-xl">
                    <CardHeader className="bg-primary/5 border-b">
                        <CardTitle className="font-bold text-primary tracking-tight">About This Campaign</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4 pt-6 text-foreground font-normal">
                        {editMode ? (
                            <div className="space-y-6 font-normal animate-fade-in-zoom">
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <Label className="font-bold text-xs text-muted-foreground tracking-tight capitalize opacity-60">Upload Image</Label>
                                        <div className="flex items-center gap-2">
                                            <Label htmlFor="showCustomImage" className="text-[10px] font-bold text-muted-foreground">Show Custom Image</Label>
                                            <Switch 
                                                id="showCustomImage" 
                                                checked={editableCampaign.showCustomImage} 
                                                onCheckedChange={(val) => handleFieldChange('showCustomImage', val)} 
                                                className="scale-75"
                                            />
                                        </div>
                                    </div>
                                    <Input id="imageFile" type="file" accept="image/*" onChange={handleImageFileChange} className="hidden" />
                                    <label htmlFor="imageFile" className="relative flex flex-col items-center justify-center w-full h-40 border-2 border-dashed rounded-lg cursor-pointer bg-card hover:bg-secondary transition-all duration-300 group border-primary/20 overflow-hidden">
                                        { (imagePreview || selectedDefaultImageUrl) && editableCampaign.showCustomImage ? ( 
                                            <>
                                                <Image src={getImageSrc(imagePreview || selectedDefaultImageUrl!)} alt="Preview" fill sizes="100vw" className="object-cover rounded-lg transition-transform duration-700 group-hover:scale-105" />
                                                <div className="absolute inset-0 bg-black/20 group-hover:bg-black/10 transition-colors" />
                                                
                                                <Button type="button" variant="destructive" size="icon" className="absolute top-2 right-2 h-7 w-7 transition-all duration-300 hover:scale-110 active:scale-90 shadow-lg z-20" onClick={(e) => { e.preventDefault(); handleRemoveImage(); }}>
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>

                                                <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/70 backdrop-blur-md border border-white/25 text-white text-[11px] font-bold shadow-lg whitespace-nowrap pointer-events-none">
                                                    <UploadCloud className="h-3.5 w-3.5" />
                                                    Click To Upload Custom Background
                                                </div>
                                            </> 
                                        ) : ( 
                                            <div className="w-full h-full relative group">
                                                <PurposePlaceholder purpose={editableCampaign.category} className="rounded-lg" />
                                                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/25 group-hover:bg-black/35 transition-colors">
                                                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/95 text-primary shadow-md text-xs font-bold">
                                                        <UploadCloud className="w-4 h-4" />
                                                        Click To Upload Custom Image
                                                    </div>
                                                </div>
                                            </div> 
                                        )}
                                    </label>
                                    
                                    {/* Global Asset Gallery */}
                                    <div className="pt-2 space-y-2">
                                        <Label className="text-[10px] font-black uppercase tracking-widest text-primary/40">Global Image Gallery</Label>
                                        <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
                                            {galleryImages.map((url, idx) => (
                                                <button
                                                    key={idx}
                                                    type="button"
                                                    onClick={() => {
                                                        handleRemoveImage();
                                                        setIsImageDeleted(false); // Reset deletion state as we are selecting a new one
                                                        setSelectedDefaultImageUrl(url);
                                                    }}
                                                    className={cn(
                                                        "relative flex-shrink-0 w-24 h-16 rounded-lg overflow-hidden border-2 transition-all",
                                                        selectedDefaultImageUrl === url ? "border-primary ring-2 ring-primary/20 scale-95" : "border-transparent opacity-60 hover:opacity-100"
                                                    )}
                                                >
                                                    <Image src={getImageSrc(url)} alt={`Gallery Image ${idx}`} fill sizes="96px" className="object-cover" />
                                                    {selectedDefaultImageUrl === url && (
                                                        <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
                                                            <Check className="h-6 w-6 text-white" />
                                                        </div>
                                                    )}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                    <div className="space-y-1">
                                        <Label className="font-bold text-xs text-muted-foreground tracking-tight capitalize">Category</Label>
                                        <Select value={editableCampaign.category} onValueChange={(val) => handleFieldChange('category', val)}>
                                            <SelectTrigger className="font-bold border-primary/10"><SelectValue/></SelectTrigger>
                                            <SelectContent className="animate-fade-in-zoom border-primary/10 shadow-dropdown">
                                                <SelectItem value="Ration" className="font-bold">Ration</SelectItem>
                                                <SelectItem value="Relief" className="font-bold">Relief</SelectItem>
                                                <SelectItem value="General" className="font-bold">General</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="font-bold text-xs text-muted-foreground tracking-tight capitalize">Priority</Label>
                                        <Select value={editableCampaign.priority} onValueChange={(val) => handleFieldChange('priority', val)}>
                                            <SelectTrigger className="font-bold text-primary border-primary/10"><SelectValue/></SelectTrigger>
                                            <SelectContent className="animate-fade-in-zoom border-primary/10 shadow-dropdown">
                                                {priorityLevels.map(p => <SelectItem key={p} value={p} className="font-bold">{p}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="font-bold text-xs text-muted-foreground tracking-tight capitalize">Campaign Status</Label>
                                        <Select value={editableCampaign.status} onValueChange={(value) => handleFieldChange('status', value)}>
                                            <SelectTrigger className="font-bold border-primary/10"><SelectValue/></SelectTrigger>
                                            <SelectContent className="animate-fade-in-zoom border-primary/10 shadow-dropdown">
                                                <SelectItem value="Upcoming" className="font-normal">Upcoming</SelectItem>
                                                <SelectItem value="Active" className="font-bold text-primary">Active</SelectItem>
                                                <SelectItem value="Completed" className="font-normal">Completed</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="font-bold text-xs text-muted-foreground tracking-tight capitalize">Check Status</Label>
                                        <Select value={editableCampaign.authenticityStatus} onValueChange={(value) => handleFieldChange('authenticityStatus', value)}>
                                            <SelectTrigger className="font-bold border-primary/10"><SelectValue/></SelectTrigger>
                                            <SelectContent className="animate-fade-in-zoom border-primary/10 shadow-dropdown">
                                                <SelectItem value="Pending Verification" className="font-normal">Pending</SelectItem>
                                                <SelectItem value="Verified" className="font-bold text-primary">Verified</SelectItem>
                                                <SelectItem value="On Hold" className="font-normal">On Hold</SelectItem>
                                                <SelectItem value="Rejected" className="font-bold text-destructive">Rejected</SelectItem>
                                                <SelectItem value="Need More Details" className="font-bold">Needs Details</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1">
                                        <Label className="font-bold text-xs text-muted-foreground tracking-tight capitalize">Show on Website</Label>
                                        <Select value={editableCampaign.publicVisibility} onValueChange={(value) => handleFieldChange('publicVisibility', value)}>
                                            <SelectTrigger className="font-bold border-primary/10"><SelectValue/></SelectTrigger>
                                            <SelectContent className="animate-fade-in-zoom border-primary/10 shadow-dropdown">
                                                <SelectItem value="Hold" className="font-normal">Hold (Private)</SelectItem>
                                                <SelectItem value="Ready to Publish" className="font-normal">Ready To Publish</SelectItem>
                                                <SelectItem value="Published" className="font-bold text-primary">Published</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-1"><Label className="font-bold text-xs text-muted-foreground tracking-tight capitalize">Target Goal (₹)</Label><Input type="number" value={editableCampaign.targetAmount || 0} onChange={(e) => handleFieldChange('targetAmount', e.target.value)} className="text-primary font-bold transition-all duration-300 focus:shadow-md border-primary/10" /></div>
                                </div>
                                <div><Label className="font-bold text-xs text-muted-foreground tracking-tight capitalize">Description</Label><Textarea id="description" value={editableCampaign.description || ''} onChange={(e: any) => handleFieldChange('description', e.target.value)} className="mt-1 text-foreground font-normal transition-all duration-300 focus:shadow-md border-primary/10" rows={4} /></div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1"><Label className="font-bold text-xs text-muted-foreground tracking-tight capitalize">Start Date</Label><Input id="startDate" type="date" value={editableCampaign.startDate || ''} onChange={(e) => handleFieldChange('startDate', e.target.value)} className="text-foreground font-bold border-primary/10" /></div>
                                    <div className="space-y-1"><Label className="font-bold text-xs text-muted-foreground tracking-tight capitalize">End Date</Label><Input id="endDate" type="date" value={editableCampaign.endDate || ''} onChange={(e) => handleFieldChange('endDate', e.target.value)} className="text-foreground font-bold border-primary/10" /></div>
                                </div>

                                <div className="space-y-4 p-4 border rounded-xl bg-muted/5 border-primary/10 animate-fade-in-up">
                                    <h4 className="text-xs font-bold text-primary tracking-tight uppercase opacity-60">Shopping & Price Reference</h4>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="space-y-1"><Label className="font-bold text-xs capitalize">Shop Name</Label><Input value={editableCampaign.shopName || ''} onChange={(e) => handleFieldChange('shopName', e.target.value)} className="font-bold text-primary border-primary/10" /></div>
                                        <div className="space-y-1">
                                            <Label className="font-bold text-xs capitalize">Shop Contact</Label>
                                            <div className="flex gap-2">
                                                <div className="w-24 shrink-0">
                                                    <Select value={shopPhonePrefix} onValueChange={(v) => {
                                                        setShopPhonePrefix(v);
                                                        const current = editableCampaign.shopContact || '';
                                                        const number = current.replace(/^\+\d+/, '');
                                                        handleFieldChange('shopContact', `${v}${number}`);
                                                    }}>
                                                        <SelectTrigger className="font-bold border-primary/10 h-10">
                                                            <SelectValue />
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
                                                <Input 
                                                    value={(editableCampaign.shopContact || '').replace(/^\+\d+/, '')} 
                                                    onChange={(e) => handleFieldChange('shopContact', `${shopPhonePrefix}${e.target.value.replace(/\D/g, '')}`)} 
                                                    className="font-bold text-primary border-primary/10 flex-1" 
                                                />
                                            </div>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="space-y-1"><Label className="font-bold text-xs capitalize">Shop Address</Label><Input value={editableCampaign.shopAddress || ''} onChange={(e) => handleFieldChange('shopAddress', e.target.value)} className="font-bold text-primary border-primary/10" /></div>
                                        <div className="space-y-1"><Label className="font-bold text-xs capitalize">Price Quoted Date</Label><Input type="date" value={editableCampaign.priceDate || ''} onChange={(e) => handleFieldChange('priceDate', e.target.value)} className="font-bold text-primary border-primary/10" /></div>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label className="font-bold text-xs text-muted-foreground tracking-tight capitalize">Donation Types Included In Goal</Label>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border rounded-md p-3 bg-white border-primary/10">
                                        {donationCategories.map(type => (
                                            <div key={type} className="flex items-center space-x-2 transition-all duration-300 hover:translate-x-1">
                                                <Checkbox 
                                                    id={`edit-type-camp-${type}`}
                                                    checked={editableCampaign.allowedDonationTypes?.includes(type)}
                                                    onCheckedChange={(checked) => {
                                                        const current = editableCampaign.allowedDonationTypes || [];
                                                        const updated = checked ? [...current, type] : current.filter(t => t !== type);
                                                        handleFieldChange('allowedDonationTypes', updated);
                                                    }}
                                                />
                                                <Label htmlFor={`edit-type-camp-${type}`} className="text-xs font-bold cursor-pointer capitalize">{type}</Label>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className="relative w-full h-40 rounded-lg overflow-hidden mb-4 bg-secondary flex items-center justify-center cursor-pointer transition-all duration-500 hover:shadow-lg group" onClick={() => { if((campaign?.showCustomImage !== false && campaign?.imageUrl) || getDefaultImage(campaign?.category)) handleViewImage((campaign?.showCustomImage !== false && campaign?.imageUrl) ? campaign.imageUrl : getDefaultImage(campaign?.category), campaign?.name || 'Campaign Image'); }}>
                                    {campaign?.showCustomImage !== false && campaign?.imageUrl ? (
                                        <Image src={getImageSrc(campaign.imageUrl)} alt={campaign?.name || 'Campaign Image'} fill sizes="(max-width: 768px) 100vw, 800px" className="object-cover transition-transform duration-700 group-hover:scale-110" />
                                    ) : (
                                        <PurposePlaceholder purpose={campaign?.category} className="rounded-lg" />
                                    )}
                                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-300" />
                                </div>
                                <div className="space-y-2 font-normal text-foreground">
                                    <Label className="text-muted-foreground text-[10px] font-bold tracking-tight capitalize">What we're doing</Label>
                                    <p className="mt-1 text-sm font-normal whitespace-pre-wrap leading-relaxed text-muted-foreground">{campaign?.description || 'No detailed description available.'}</p>
                                </div>
                                
                                {(campaign?.shopName || campaign?.priceDate) && (
                                    <div className="mt-4 p-4 rounded-xl border border-primary/10 bg-muted/5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 animate-fade-in-up">
                                        <div className="space-y-1"><p className="text-[10px] font-bold text-muted-foreground tracking-tight capitalize">Shop Name</p><p className="text-sm font-bold text-primary">{campaign.shopName || 'N/A'}</p></div>
                                        <div className="space-y-1"><p className="text-[10px] font-bold text-muted-foreground tracking-tight capitalize">Shop Contact</p><p className="text-sm font-bold text-primary">{campaign.shopContact || 'N/A'}</p></div>
                                        <div className="space-y-1"><p className="text-[10px] font-bold text-muted-foreground tracking-tight capitalize">Shop Address</p><p className="text-sm font-bold text-primary">{campaign.shopAddress || 'N/A'}</p></div>
                                        <div className="space-y-1"><p className="text-[10px] font-bold text-muted-foreground tracking-tight capitalize">Price Quoted Date</p><p className="text-sm font-bold text-primary">{campaign.priceDate || 'N/A'}</p></div>
                                    </div>
                                )}
                            </>
                        )}
                    </CardContent>
                </Card>

                {fundingData && (
                    <div className="grid gap-6 animate-fade-in-up" style={{ animationDelay: '200ms' }}>
                        {isVisible('funding_progress') && (
                            <Card className="shadow-sm border-primary/5 bg-white overflow-hidden transition-all duration-300 hover:shadow-xl">
                                <CardHeader className="bg-primary/5 border-b">
                                    <CardTitle className="flex items-center gap-2 font-bold text-primary"><Target className="h-6 w-6 text-primary" /> How much we've collected</CardTitle>
                                    <CardDescription className="font-normal text-primary/70">Verified donations for this campaign.</CardDescription>
                                </CardHeader>
                                <CardContent className="pt-6">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center font-normal">
                                        <div className="relative h-48 sm:h-64 w-full transition-transform duration-500 hover:scale-105">
                                            {isClient ? (
                                                <ChartContainer config={{ progress: { label: 'Progress', color: 'hsl(var(--primary))' } }} className="mx-auto aspect-square h-full">
                                                    <ResponsiveContainer width="100%" height="100%">
                                                        <RadialBarChart data={[{ name: 'Progress', value: fundingData.fundingProgress || 0, fill: 'hsl(var(--primary))' }]} startAngle={-270} endAngle={90} innerRadius="75%" outerRadius="100%" barSize={20}>
                                                            <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                                                            <RadialBar dataKey="value" background={{ fill: 'hsl(var(--muted))' }} cornerRadius={10} className="transition-all duration-1000 ease-out" />
                                                        </RadialBarChart>
                                                    </ResponsiveContainer>
                                                </ChartContainer>
                                            ) : <Skeleton className="w-full h-full rounded-full" />}
                                            <div className="absolute inset-0 flex flex-col items-center justify-center animate-fade-in-zoom"><span className="text-4xl font-bold text-primary">{(fundingData.fundingProgress || 0).toFixed(0)}%</span><span className="text-[10px] text-muted-foreground font-bold tracking-tight capitalize">Funded</span></div>
                                        </div>
                                        <div className="space-y-4 text-center md:text-left text-primary font-bold animate-fade-in-up" style={{ animationDelay: '300ms' }}>
                                            <div 
                                                className="transition-transform hover:translate-x-1 cursor-pointer group duration-300"
                                                onClick={() => router.push(`/campaign-members/${campaignId}/donations?status=Verified`)}
                                            >
                                                <p className="text-[10px] font-bold text-muted-foreground tracking-tight group-hover:text-primary transition-colors opacity-60">Money for this Target</p>
                                                <p className="text-3xl font-bold text-primary font-mono flex items-center justify-center md:justify-start gap-2">₹{(fundingData.totalCollectedForGoal || 0).toLocaleString('en-IN')} <ChevronRight className="h-4 w-4 opacity-0 group-hover:opacity-100 transition-all"/></p>
                                            </div>
                                            <div className="transition-transform hover:translate-x-1 duration-300 relative group/target">
                                                <p className="text-[10px] font-bold text-muted-foreground tracking-tight opacity-60">Target Goal</p>
                                                <div className="flex items-center gap-2">
                                                    <p className="text-3xl font-bold text-primary opacity-40 font-mono">₹{(fundingData?.targetAmount || 0).toLocaleString('en-IN')}</p>
                                                    {canUpdateSummary && (
                                                        <Button 
                                                            variant="ghost" 
                                                            size="icon" 
                                                            className="h-6 w-6 opacity-0 group-hover/target:opacity-100 transition-opacity"
                                                            onClick={async () => {
                                                                setIsRecalculating(true);
                                                                const res = await recalculateCampaignGoalAction(campaignId);
                                                                if (res.success) {
                                                                    toast({ title: res.message, variant: "success" });
                                                                    forceRefetchCampaign();
                                                                } else {
                                                                    toast({ title: "Recalculation Failed", description: res.message, variant: "destructive" });
                                                                }
                                                                setIsRecalculating(false);
                                                            }}
                                                            disabled={isRecalculating}
                                                        >
                                                            <RefreshCw className={cn("h-3 w-3", isRecalculating && "animate-spin")} />
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>
                                            <div 
                                                className="transition-transform hover:translate-x-1 cursor-pointer group duration-300"
                                                onClick={() => router.push(`/campaign-members/${campaignId}/donations?status=Verified`)}
                                            >
                                                <p className="text-[10px] font-bold text-muted-foreground tracking-tight group-hover:text-primary transition-colors opacity-60">Total Money Collected (All Categories)</p>
                                                <p className="text-2xl font-bold text-primary font-mono flex items-center justify-center md:justify-start gap-2">₹{(fundingData?.grandTotal || 0).toLocaleString('en-IN')} <ChevronRight className="h-4 w-4 opacity-0 group-hover:opacity-100 transition-all"/></p>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="mt-6 pt-5 border-t border-primary/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-left">
                                        <div className="rounded-lg border border-primary/10 bg-primary/[0.03] p-3">
                                            <p className="text-[10px] font-bold text-muted-foreground tracking-tight">{isRationInitiative ? 'Ration Kit Goal Breakdown' : 'Target Goal Breakdown'}</p>
                                            <p className="text-sm font-bold text-primary font-mono mt-1">₹{fundingData.totalCollectedForGoal.toLocaleString('en-IN')} / ₹{fundingData.targetAmount.toLocaleString('en-IN')}</p>
                                            <p className="text-[10px] text-muted-foreground mt-0.5">
                                                {fundingData.goalShortfall > 0
                                                    ? `Shortfall: ₹${fundingData.goalShortfall.toLocaleString('en-IN')}`
                                                    : 'Kit Target Fully Funded'}
                                            </p>
                                        </div>
                                        <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3">
                                            <p className="text-[10px] font-bold text-emerald-800 tracking-tight">Separate Zakat Cash Disbursed</p>
                                            <p className="text-sm font-bold text-emerald-900 font-mono mt-1">₹{fundingData.zakatAllocated.toLocaleString('en-IN')}</p>
                                            <p className="text-[10px] text-emerald-800/80 mt-0.5">
                                                From ₹{(fundingData.amountsByCategory.Zakat || 0).toLocaleString('en-IN')} Zakat ({fundingData.totalZakatBalance >= 0 ? `₹${fundingData.totalZakatBalance.toLocaleString('en-IN')} left` : `₹${Math.abs(fundingData.totalZakatBalance).toLocaleString('en-IN')} deficit`})
                                            </p>
                                        </div>
                                        <div className="rounded-lg border border-primary/10 bg-white p-3">
                                            <p className="text-[10px] font-bold text-muted-foreground tracking-tight">Total Combined Aid Value</p>
                                            <p className="text-sm font-bold text-primary font-mono mt-1">₹{fundingData.totalCombinedAidCost.toLocaleString('en-IN')}</p>
                                            <p className="text-[10px] text-muted-foreground mt-0.5">
                                                Kits ₹{calculatedRequirementTotal.toLocaleString('en-IN')} + Cash ₹{fundingData.zakatAllocated.toLocaleString('en-IN')}
                                            </p>
                                        </div>
                                        <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-3">
                                            <p className="text-[10px] font-bold text-amber-800 tracking-tight">Excluded / Non-Goal Funds</p>
                                            <p className="text-sm font-bold text-amber-900 font-mono mt-1">₹{((fundingData.grandTotal || 0) - (fundingData.totalCollectedForGoal || 0)).toLocaleString('en-IN')}</p>
                                            <p className="text-[10px] text-amber-800/80 mt-0.5">
                                                {!fundingData.isZakatAllowedInGoal && fundingData.zakatForGoalAmount > 0
                                                    ? `Includes ₹${fundingData.zakatForGoalAmount.toLocaleString('en-IN')} Zakat ticked for goal (Zakat disabled in campaign types)`
                                                    : `Non-target pools (Zakat & excluded categories)`}
                                            </p>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        )}

                        {isVisible('quick_stats') && (
                            <div className="grid gap-6 grid-cols-1 sm:grid-cols-3 font-normal">
                                <Card 
                                    className="bg-white border-primary/10 transition-all duration-300 hover:shadow-lg hover:-translate-y-1 cursor-pointer group"
                                    onClick={() => router.push(`/campaign-members/${campaignId}/beneficiaries`)}
                                >
                                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                        <CardTitle className="text-[10px] font-bold text-primary tracking-tight">Beneficiaries</CardTitle>
                                        <Users className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                                    </CardHeader>
                                    <CardContent>
                                        <div className="text-2xl font-bold text-primary flex items-center justify-between">{fundingData.totalBeneficiaries} <ChevronRight className="h-4 w-4 opacity-0 group-hover:opacity-100 transition-all"/></div>
                                    </CardContent>
                                </Card>
                                <Card 
                                    className="bg-white border-primary/10 transition-all duration-300 hover:shadow-lg hover:-translate-y-1 cursor-pointer group"
                                    onClick={() => router.push(`/campaign-members/${campaignId}/beneficiaries?status=Given`)}
                                >
                                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                        <CardTitle className="text-[10px] font-bold text-primary tracking-tight">{itemGivenLabel}</CardTitle>
                                        <Gift className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                                    </CardHeader>
                                    <CardContent>
                                        <div className="text-2xl font-bold text-primary flex items-center justify-between">{fundingData.beneficiariesGiven} <ChevronRight className="h-4 w-4 opacity-0 group-hover:opacity-100 transition-all"/></div>
                                    </CardContent>
                                </Card>
                                <Card 
                                    className="bg-white border-primary/10 transition-all duration-300 hover:shadow-lg hover:-translate-y-1 cursor-pointer group"
                                    onClick={() => router.push(`/campaign-members/${campaignId}/beneficiaries?status=Pending`)}
                                >
                                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                        <CardTitle className="text-[10px] font-bold text-primary tracking-tight">{itemPendingLabel}</CardTitle>
                                        <Hourglass className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                                    </CardHeader>
                                    <CardContent>
                                        <div className="text-2xl font-bold text-primary flex items-center justify-between">{fundingData.beneficiariesPending} <ChevronRight className="h-4 w-4 opacity-0 group-hover:opacity-100 transition-all"/></div>
                                    </CardContent>
                                </Card>
                            </div>
                        )}

                        {isVisible('beneficiary_groups') && (
                            <Card className="shadow-sm border-primary/5 bg-white overflow-hidden transition-all duration-300 hover:shadow-xl flex flex-col">
                                <CardHeader className="bg-primary/5 border-b shrink-0">
                                    <CardTitle className="font-bold text-primary tracking-tight">
                                        People Getting Help
                                    </CardTitle>
                                    <CardDescription className="font-normal text-primary/70">
                                        How help is shared among different groups.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="p-0 flex-1 overflow-hidden">
                                    <ScrollArea className="w-full h-full">
                                        <div className="p-4">
                                            <div className="border rounded-lg overflow-hidden font-normal text-foreground shadow-sm min-w-[650px] border-primary/10">
                                                <Table>
                                                    <TableHeader className="bg-[hsl(var(--table-header-bg))]">
                                                        <TableRow>
                                                            <TableHead className="font-semibold text-[hsl(var(--table-header-fg))] text-[10px] tracking-tight">Group Name</TableHead>
                                                            <TableHead className="text-right font-semibold text-[hsl(var(--table-header-fg))] text-[10px] tracking-tight">Beneficiaries</TableHead>
                                                            <TableHead className="text-right font-semibold text-[hsl(var(--table-header-fg))] text-[10px] tracking-tight">Kit Unit Amount</TableHead>
                                                            <TableHead className="text-right font-semibold text-[hsl(var(--table-header-fg))] text-[10px] tracking-tight">Kit Total</TableHead>
                                                            <TableHead className="text-right font-semibold text-[hsl(var(--table-header-fg))] text-[10px] tracking-tight">Zakat Cash Given</TableHead>
                                                            <TableHead className="text-right font-semibold text-[hsl(var(--table-header-fg))] text-[10px] tracking-tight">Combined Aid</TableHead>
                                                        </TableRow>
                                                    </TableHeader>
                                                    <TableBody>
                                                        {beneficiaryGroups.map((group) => (
                                                            <TableRow key={group.id} className="hover:bg-[hsl(var(--table-row-hover))] transition-colors group bg-white border-b border-primary/5">
                                                                <TableCell className="font-bold text-primary text-xs transition-transform group-hover:translate-x-1">{group.name}</TableCell>
                                                                <TableCell className="text-right font-normal text-xs">{group.count}</TableCell>
                                                                <TableCell className="text-right font-mono font-bold text-xs">₹{group.kitAmount.toLocaleString('en-IN')}</TableCell>
                                                                <TableCell className="text-right font-mono font-bold text-xs">₹{group.totalAmount.toLocaleString('en-IN')}</TableCell>
                                                                <TableCell className="text-right font-mono font-bold text-xs text-emerald-700">₹{group.zakatAmount.toLocaleString('en-IN')}</TableCell>
                                                                <TableCell className="text-right font-mono font-bold text-xs text-primary">₹{group.combinedAmount.toLocaleString('en-IN')}</TableCell>
                                                            </TableRow>
                                                        ))}
                                                    </TableBody>
                                                    {beneficiaryGroups.length > 0 && (
                                                        <TableFooter className="bg-primary/5 border-t font-bold">
                                                            <TableRow>
                                                                <TableCell colSpan={3} className="text-right font-bold text-primary text-[10px] tracking-tight">Totals</TableCell>
                                                                <TableCell className="text-right font-mono font-bold text-primary text-sm">₹{calculatedRequirementTotal.toLocaleString('en-IN')}</TableCell>
                                                                <TableCell className="text-right font-mono font-bold text-emerald-700 text-sm">₹{fundingData.zakatAllocated.toLocaleString('en-IN')}</TableCell>
                                                                <TableCell className="text-right font-mono font-bold text-primary text-base">₹{fundingData.totalCombinedAidCost.toLocaleString('en-IN')}</TableCell>
                                                            </TableRow>
                                                        </TableFooter>
                                                    )}
                                                </Table>
                                            </div>
                                        </div>
                                        <ScrollBar orientation="horizontal" />
                                    </ScrollArea>
                                </CardContent>
                            </Card>
                        )}

                        <div className="grid gap-6 lg:grid-cols-2 font-normal">
                            {isVisible('fund_totals') && (
                                <Card className="shadow-sm border-primary/5 bg-white transition-all duration-300 hover:shadow-lg">
                                    <CardHeader className="bg-primary/5 border-b"><CardTitle className="font-bold text-primary text-sm tracking-tight capitalize">Money Collected by Type</CardTitle></CardHeader>
                                    <CardContent className="space-y-2 pt-6 font-normal text-foreground">
                                        {donationCategories.map(cat => {
                                            const inGoal = fundingData.allowedTypes.some(t => t.toLowerCase() === cat.toLowerCase());
                                            const amt = fundingData.amountsByCategory[cat] || 0;
                                            return (
                                                <div key={cat} className="flex justify-between items-center text-sm font-bold text-primary transition-all hover:bg-primary/5 px-2 py-1 rounded gap-2">
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <span className="text-muted-foreground font-normal capitalize text-[10px] tracking-tight">{cat}</span>
                                                        {amt > 0 && (
                                                            <Badge variant={inGoal ? 'eligible' : 'outline'} className="text-[9px] h-4 px-1.5 font-bold">
                                                                {inGoal ? (cat === 'Zakat' ? 'Surplus In Goal' : 'In Goal') : 'Separate / Excluded'}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <span className="font-mono font-bold">₹{amt.toLocaleString('en-IN')}</span>
                                                </div>
                                            );
                                        })}
                                        <Separator className="bg-primary/10 my-2" />
                                        <div className="flex justify-between items-center text-xs font-bold text-primary/80 px-2">
                                            <span>Eligible For Kit Target Goal</span>
                                            <span className="font-mono">₹{(fundingData.totalCollectedForGoal || 0).toLocaleString('en-IN')}</span>
                                        </div>
                                        <div className="flex justify-between items-center text-lg font-bold text-primary px-2"><span>Total Funds Secured</span><span className="font-mono font-bold">₹{(fundingData.grandTotal || 0).toLocaleString('en-IN')}</span></div>
                                    </CardContent>
                                </Card>
                            )}

                            {isVisible('zakat_utilization') && (
                                <Card className="shadow-sm border-primary/5 bg-white overflow-hidden transition-all duration-300 hover:shadow-lg">
                                    <CardHeader className="bg-primary/5 border-b"><CardTitle className="font-bold text-primary text-sm tracking-tight">Zakat Progress</CardTitle><CardDescription className="font-normal text-primary/70">How we used the Zakat money.</CardDescription></CardHeader>
                                    <CardContent className="space-y-3 pt-6 font-normal text-foreground">
                                        <div className="flex justify-between items-center text-sm font-bold text-primary px-2 transition-all hover:bg-primary/5 rounded">
                                            <span className="text-muted-foreground tracking-tight font-normal">Total Zakat Received</span>
                                            <span className="font-bold font-mono">₹{fundingData.amountsByCategory.Zakat.toLocaleString('en-IN')}</span>
                                        </div>
                                        <Separator className="bg-primary/10" />
                                        <div className="pl-4 border-l-2 border-dashed border-primary/20 space-y-2 py-2 font-bold">
                                            <div className="flex justify-between items-center text-sm font-bold text-primary transition-all hover:bg-primary/5 px-2 rounded">
                                                <span className="text-muted-foreground tracking-tight font-normal">Allocated To Cases</span>
                                                <span className="font-bold font-mono">₹{fundingData.zakatAllocated.toLocaleString('en-IN')}</span>
                                            </div>
                                            <div className="flex justify-between items-center text-xs font-bold text-primary transition-all hover:bg-primary/5 px-2 rounded">
                                                <span className="font-normal opacity-60">Disbursed (Given)</span>
                                                <span className="font-mono text-primary font-bold">₹{fundingData.zakatGiven.toLocaleString('en-IN')}</span>
                                            </div>
                                            <div className="flex justify-between items-center text-xs font-bold text-primary transition-all hover:bg-primary/5 px-2 rounded">
                                                <span className="font-normal opacity-60">Pending Verification</span>
                                                <span className="font-mono text-primary font-bold">₹{fundingData.zakatPending.toLocaleString('en-IN')}</span>
                                            </div>
                                        </div>
                                        <Separator className="bg-primary/10" />
                                        <div className="space-y-2">
                                            <div className="flex justify-between items-center text-sm font-bold text-primary px-2 transition-all hover:bg-primary/5 rounded">
                                                <span className="text-muted-foreground tracking-tight font-normal">Money Left to Use</span>
                                                <span className="font-bold font-mono">₹{fundingData.totalZakatBalance.toLocaleString('en-IN')}</span>
                                            </div>
                                            {fundingData.zakatForGoalAmount > 0 && (
                                                <div className="flex justify-between items-center text-xs font-bold text-primary/80 px-2 transition-all hover:bg-primary/5 rounded">
                                                    <span className="font-normal opacity-75">Flagged For Goal (Donations)</span>
                                                    <span className="font-mono">₹{fundingData.zakatForGoalAmount.toLocaleString('en-IN')}</span>
                                                </div>
                                            )}
                                            <div className="flex justify-between items-center text-xs font-bold text-primary/80 px-2 transition-all hover:bg-primary/5 rounded">
                                                <span className="font-normal opacity-75">
                                                    {fundingData.isZakatAllowedInGoal ? 'Zakat Surplus Applied To Goal' : 'Applied To Goal (Zakat Disabled In Settings)'}
                                                </span>
                                                <span className="font-mono">₹{fundingData.zakatSurplus.toLocaleString('en-IN')}</span>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            )}
                        </div>

                        <div className="grid gap-6 lg:grid-cols-2 font-normal">
                            {isVisible('donations_by_category') && (
                                <Card className="shadow-sm border-primary/5 bg-white overflow-hidden transition-all duration-300 hover:shadow-xl">
                                    <CardHeader className="bg-primary/5 border-b"><CardTitle className="font-bold text-primary text-sm tracking-tight">Donations By Category</CardTitle></CardHeader>
                                    <CardContent className="p-0 sm:p-6">
                                        {isClient ? (
                                        <ChartContainer config={donationCategoryChartConfig} className="h-[250px] w-full">
                                            <ResponsiveContainer width="100%" height="100%">
                                                <BarChart data={chartDataValues} layout="vertical" margin={{ right: 20 }}>
                                                    <CartesianGrid horizontal={false} strokeDasharray="3 3" opacity={0.3} /><YAxis dataKey="name" type="category" tickLine={false} tickMargin={10} axisLine={false} tick={{ fontSize: 10, fontWeight: 'bold', fill: 'hsl(var(--primary))' }} width={100}/><XAxis type="number" tickFormatter={(value) => `₹${Number(value).toLocaleString()}`} hide /><ChartTooltip content={<ChartTooltipContent />} /><Bar dataKey="value" radius={4} className="transition-all duration-1000 ease-out">{chartDataValues.map((entry) => (<Cell key={entry.name} fill={entry.fill} />))}</Bar>
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </ChartContainer>
                                        ) : <Skeleton className="h-[300px] w-full"/>}
                                    </CardContent>
                                </Card>
                            )}

                            {isVisible('donations_by_payment_type') && (
                                <Card className="shadow-sm border-primary/5 bg-white overflow-hidden transition-all duration-300 hover:shadow-xl">
                                    <CardHeader className="bg-primary/5 border-b"><CardTitle className="flex items-center gap-2 font-bold text-primary text-sm tracking-tight">Payment Channels Used</CardTitle></CardHeader>
                                    <CardContent className="p-0 sm:p-6">
                                        {isClient ? (
                                            <ChartContainer config={donationPaymentTypeChartConfig} className="h-[250px] w-full">
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <PieChart>
                                                        <ChartTooltip 
                                                            content={
                                                                <ChartTooltipContent 
                                                                    nameKey="name" 
                                                                    formatter={(value, name, item) => (
                                                                        <div className="flex flex-col">
                                                                            <span className="font-bold">Total: ₹{Number(value).toLocaleString()}</span>
                                                                            <span className="text-[10px] opacity-70">{(item as any).payload.count} Donations</span>
                                                                        </div>
                                                                    )}
                                                                />
                                                            } 
                                                        />
                                                        <Pie data={paymentTypeChartData} dataKey="value" nameKey="name" innerRadius={60} outerRadius={80} paddingAngle={5} className="transition-all duration-1000 ease-out focus:outline-none">
                                                            {paymentTypeChartData.map((entry) => (<Cell key={`cell-pay-${entry.name}`} fill={entry.fill} className="hover:opacity-80 transition-opacity" />))}
                                                        </Pie>
                                                        <ChartLegend content={<ChartLegendContent />} />
                                                    </PieChart>
                                                </ResponsiveContainer>
                                            </ChartContainer>
                                        ) : <Skeleton className="h-[250px] w-full"/>}
                                    </CardContent>
                                </Card>
                            )}
                        </div>
                    </div>
                )}

                {isVisible('documents') && (
                    <Card className="animate-fade-in-up bg-white shadow-sm border-primary/10 transition-all duration-300 hover:shadow-xl" style={{ animationDelay: '400ms' }}>
                        <CardHeader className="bg-primary/5 border-b"><CardTitle className="font-bold text-primary text-sm tracking-tight">Proof Documents</CardTitle></CardHeader>
                        <CardContent className="font-normal text-primary pt-6">
                        {editMode ? (
                                <div className="space-y-4 animate-fade-in-zoom">
                                    <Label className="font-bold text-[10px] text-muted-foreground tracking-tight capitalize">Upload New Files</Label>
                                    <FileUploader onFilesChange={setNewDocuments} multiple acceptedFileTypes="image/png, image/jpeg, image/webp, application/pdf" />
                                    <Separator className="bg-primary/10 my-6" />
                                    <Label className="font-bold text-[10px] text-muted-foreground tracking-tight capitalize">Manage Saved Documents</Label>
                                    {existingDocuments.length > 0 ? (
                                        <div className="space-y-3 font-normal text-foreground">
                                            {existingDocuments.map((doc) => (
                                                <div key={doc.url} className="flex items-center justify-between p-2 border rounded-md gap-4 bg-primary/5 transition-all hover:bg-primary/10 border-primary/5">
                                                    <div className="flex items-center gap-3 flex-1 min-0">
                                                        <Button variant="link" className="p-0 h-auto font-bold truncate text-primary active:scale-95" onClick={() => { if (doc.name.match(/\.(jpeg|jpg|gif|png|webp)$/i)) handleViewImage(doc.url, doc.name); else window.open(doc.url, '_blank'); }}><p className="truncate text-xs">{doc.name}</p></Button>
                                                    </div>
                                                    <div className="flex items-center gap-4">
                                                        <div className="flex items-center gap-2"><Switch checked={doc.isPublic} onCheckedChange={() => handleToggleDocumentPublic(doc.url)} /><Label className="text-[10px] text-foreground font-bold tracking-tight opacity-60">Public</Label></div>
                                                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive transition-transform hover:scale-110 active:scale-90" onClick={() => handleRemoveExistingDocument(doc.url)}><Trash2 className="h-4 w-4" /></Button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : <p className="text-[10px] text-muted-foreground font-bold tracking-tight italic opacity-60">No documents uploaded.</p>}
                                </div>
                            ) : (
                                campaign?.documents && campaign?.documents.length > 0 ? (
                                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                                        {campaign.documents.map((doc, idx) => {
                                            const isImg = doc.name.match(/\.(jpeg|jpg|gif|png|webp)$/i);
                                            return (
                                                <Card key={doc.url} className="overflow-hidden hover:shadow-xl transition-all duration-300 flex flex-col items-center justify-center border-primary/10 bg-white cursor-pointer" onClick={() => isImg ? handleViewImage(doc.url, doc.name) : window.open(doc.url, '_blank')}>
                                                    <div className="relative aspect-square w-full">
                                                        {isImg ? (
                                                            <Image src={`/api/image-proxy?url=${encodeURIComponent(doc.url)}`} alt={doc.name} fill sizes="300px" className="object-cover" />
                                                        ) : (
                                                            <div className="flex items-center justify-center h-full bg-muted/10"><File className="h-12 w-12 text-primary/20" /></div>
                                                        )}
                                                    </div>
                                                    <CardFooter className="p-2 border-t mt-auto w-full bg-muted/5">
                                                        <p className="text-[10px] font-bold text-primary truncate w-full">{doc.name}</p>
                                                    </CardFooter>
                                                </Card>
                                            )
                                        })}
                                    </div>
                                ) : <p className="text-center italic opacity-40 py-10">No Public Documents Attached.</p>
                            )}
                        </CardContent>
                    </Card>
                )}
            </div>

            <Dialog open={isImageViewerOpen} onOpenChange={setIsImageViewerOpen}>
                <DialogContent className="max-w-4xl max-h-[95vh] flex flex-col p-0 overflow-hidden rounded-[24px] border-primary/10 shadow-2xl">
                    <DialogHeader className="px-6 py-4 border-b bg-primary/5"><DialogTitle className="font-bold text-primary tracking-tight text-sm">{imageToView?.name}</DialogTitle></DialogHeader>
                    <div className="p-4 bg-secondary/20 flex-1 overflow-hidden relative min-h-[70vh]">
                        {imageToView && (
                            <Image src={getImageSrc(imageToView.url)} alt="Viewer" fill sizes="100vw" className="object-contain transition-transform duration-200 ease-out origin-center" style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }} unoptimized />
                        )}
                    </div>
                    <DialogFooter className="sm:justify-center pt-4 flex-wrap gap-2 px-6 py-4 border-t bg-white">
                        <Button variant="outline" size="sm" onClick={() => setZoom(z => Math.min(z * 1.2, 5))} className="font-bold border-primary/20 text-primary h-8 text-[10px] active:scale-95 transition-transform"><ZoomIn className="mr-1 h-4 w-4"/> In</Button>
                        <Button variant="outline" size="sm" onClick={() => setZoom(z => Math.max(z / 1.2, 0.5))} className="font-bold border-primary/20 text-primary h-8 text-[10px] active:scale-95 transition-transform"><ZoomOut className="mr-1 h-4 w-4"/> Out</Button>
                        <Button variant="outline" size="sm" onClick={() => setRotation(r => r + 90)} className="font-bold border-primary/20 text-primary h-8 text-[10px] active:scale-95 transition-transform"><RotateCw className="mr-1 h-4 w-4"/> Rotate</Button>
                        <Button variant="outline" size="sm" onClick={() => { setZoom(1); setRotation(0); }} className="font-bold border-primary/20 text-primary h-8 text-[10px] active:scale-95 transition-transform"><RefreshCw className="mr-1 h-4 w-4"/> Reset</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {userProfile && pendingSaveData && (
                <VerificationRequestDialog
                    isOpen={isVerificationDialogOpen}
                    onOpenChange={setIsVerificationDialogOpen}
                    user={{ id: userProfile.id, name: userProfile.name }}
                    isOptional={effectiveVerificationMode.toLowerCase() === 'optional' || userProfile.role === 'Admin'}
                    minApprovals={configSettings?.minApprovalsRequired || 1}
                    authorizedVerifiers={configSettings?.authorizedVerifiers}
                    onBypass={async () => {
                        setIsVerificationDialogOpen(false);
                        if (campaignId && firestore) {
                            // Automatically clean up any existing pending requests when Admin bypasses
                            if (userProfile.role === 'Admin') {
                                await cleanupPendingVerificationsAction(campaignId);
                            }

                            await updateDoc(doc(firestore, 'campaigns', campaignId), {
                                ...pendingSaveData,
                                updatedById: userProfile.id,
                                updatedByName: userProfile.name,
                                updatedAt: serverTimestamp()
                            });
                            await syncInitiativeTotalsByIdAction('campaign', campaignId);
                            
                            // Log direct update
                            await recordAuditLogAction({
                                targetId: campaignId,
                                targetCollection: 'campaigns',
                                module: 'campaigns',
                                action: 'UPDATE',
                                description: `Summary updated directly (Bypassed Verification)`,
                                performedBy: { id: userProfile.id, name: userProfile.name },
                                changes: serializeForAction(generateChanges(campaign, pendingSaveData)),
                                originalValue: serializeForAction(campaign),
                                newValue: serializeForAction(pendingSaveData)
                            });

                            toast({ title: 'Summary Updated', description: 'Changes applied directly.', variant: 'success' });
                            setEditMode(false);
                            forceRefetchCampaign();
                        }
                    }}
                    onSuccess={() => {
                        setEditMode(false);
                        forceRefetchCampaign();
                    }}
                    payload={{
                        targetId: campaignId,
                        module: 'campaigns',
                        description: `Update campaign summary: ${campaign?.name}`,
                        targetCollection: 'campaigns',
                        originalValue: campaign || {},
                        newValue: pendingSaveData,
                        revalidatePath: `/campaign-members/${campaignId}/summary`
                    }}
                />
            )}

            <ShareDialog open={isShareDialogOpen} onOpenChange={setIsShareDialogOpen} shareData={shareDialogData} />

            <Dialog open={isEditCaseIdOpen} onOpenChange={setIsEditCaseIdOpen}>
                <DialogContent className="rounded-[20px] border-primary/10 shadow-2xl max-w-md">
                    <DialogHeader>
                        <DialogTitle className="font-bold text-primary text-lg">Edit Campaign / Case ID</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                        <p className="text-xs text-muted-foreground">
                            Updating the Case ID will automatically cascade changes across all linked donations, verification logs, and audit histories across the system.
                        </p>
                        <div className="space-y-1">
                            <Label className="font-bold text-xs text-primary">New Case ID (DDMMYYYYXX)</Label>
                            <Input
                                value={newCaseIdInput}
                                onChange={e => setNewCaseIdInput(e.target.value)}
                                placeholder="e.g. 0109202601"
                                className="font-mono font-bold text-primary"
                            />
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button variant="outline" onClick={() => setIsEditCaseIdOpen(false)} disabled={isUpdatingCaseId} className="font-bold border-primary/20">
                            Cancel
                        </Button>
                        <Button onClick={handleSaveCaseId} disabled={isUpdatingCaseId} className="font-bold bg-primary text-white">
                            {isUpdatingCaseId ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                            Update & Cascade References
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <div className="mt-8 animate-fade-in-up">
                <AuditHistory targetId={campaignId} module="campaigns" />
            </div>
        </main>
    );
}
