'use client';

import { useState, useMemo, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useFirestore, useMemoFirebase, useDoc, useCollection, collection, doc, type DocumentReference, useStorage } from '@/firebase';
import type { Donor, Donation, BankDetail, DonationCategory } from '@/lib/types';
import { donationCategories } from '@/lib/modules';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
    ArrowLeft, 
    Edit, 
    Save, 
    X, 
    Loader2, 
    User, 
    History, 
    IndianRupee, 
    Phone, 
    Mail, 
    MapPin, 
    Calendar,
    FolderKanban,
    Lightbulb,
    ExternalLink,
    Clock,
    Landmark,
    CreditCard,
    Smartphone,
    Plus,
    Trash2,
    ShieldCheck,
    ShieldAlert,
    ScanLine,
    FileIcon,
    PieChart as PieChartIcon,
    TrendingUp
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useSession } from '@/hooks/use-session';
import { updateDonorAction, deleteDonorAction } from '../actions';
import { checkPendingVerificationAction, cleanupPendingVerificationsAction } from '@/app/verifications/actions';
import type { PendingVerification } from '@/lib/types';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { VerificationRequestDialog } from '@/components/verification-request-dialog';
import { BrandedLoader } from '@/components/branded-loader';
import { PendingUpdateWarning } from '@/components/pending-update-warning';
import { Badge } from '@/components/ui/badge';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { ResetPasswordDialog } from '@/components/reset-password-dialog';
import Link from 'next/link';
import Image from 'next/image';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { cn, getNestedValue, getAllocatedLinks, getDonationUnallocatedAmount } from '@/lib/utils';
import { 
    Bar, 
    BarChart, 
    CartesianGrid, 
    XAxis, 
    YAxis, 
    Cell,
    Pie,
    PieChart
} from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from '@/components/ui/chart';
import { AuditHistory } from '@/components/audit-history';
import type { ChartConfig } from '@/components/ui/chart';
import { format, parseISO } from 'date-fns';

function DetailItem({ icon: Icon, label, value, isMono = false }: { icon: any, label: string, value?: string, isMono?: boolean }) {
    return (
        <div className="flex items-start gap-4 p-4 rounded-xl bg-primary/[0.02] border border-primary/5 transition-all hover:bg-white hover:shadow-sm">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
                <Icon className="h-5 w-5" />
            </div>
            <div className="flex-1 min-w-0 space-y-0.5">
                <p className="text-[10px] font-bold text-muted-foreground capitalize tracking-widest">{label}</p>
                <p className={cn("text-base font-bold text-primary truncate", isMono && "font-mono")}>
                    {value || <span className="italic opacity-30 font-normal">Not Provided</span>}
                </p>
            </div>
        </div>
    );
}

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

const paymentMethodChartConfig = {
    Cash: { label: "Cash", color: "hsl(var(--chart-2))" },
    'Online Payment': { label: "Online", color: "hsl(var(--chart-1))" },
    Other: { label: "Other", color: "hsl(var(--chart-4))" },
} satisfies ChartConfig;

const monthlyTrendChartConfig = {
  total: {
    label: "Amount (₹)",
    color: "hsl(var(--chart-1))",
  },
} satisfies ChartConfig;

export default function DonorProfilePage() {
    const params = useParams();
    const router = useRouter();
    const donorId = params.donorId as string;
    const { toast } = useToast();
    const firestore = useFirestore();
    const { userProfile, isLoading: sessionLoading } = useSession();

    const [isEditMode, setIsEditMode] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isClient, setIsClient] = useState(false);

    useEffect(() => { setIsClient(true); }, []);

    const [bankDetails, setBankDetails] = useState<BankDetail[]>([]);
    const [upiIds, setUpiIds] = useState<string[]>([]);
    const [isScanningAadhaar, setIsScanningAadhaar] = useState(false);
    const [aadhaarPreview, setAadhaarPreview] = useState<string | null>(null);
    const [aadhaarData, setAadhaarData] = useState({
        aadhaarNumber: '',
        aadhaarName: '',
        aadhaarDob: '',
        aadhaarGender: '',
        aadhaarAddress: ''
    });

    const [idProofType, setIdProofType] = useState('');
    const [idNumber, setIdNumber] = useState('');
    const [idProofUrl, setIdProofUrl] = useState('');
    const [idProofPreview, setIdProofPreview] = useState<string | null>(null);
    const [isScanningId, setIsScanningId] = useState(false);

 
    const storage = useStorage();
 
    const [isVerificationDialogOpen, setIsVerificationDialogOpen] = useState(false);
    const [pendingUpdates, setPendingUpdates] = useState<Partial<Donor> | null>(null);
    const [existingPendingRequest, setExistingPendingRequest] = useState<PendingVerification | null>(null);

    useEffect(() => {
        if (!donorId) return;
        checkPendingVerificationAction(donorId).then(setExistingPendingRequest);
    }, [donorId, isEditMode]);

    const donorDocRef = useMemoFirebase(() => (donorId && firestore && userProfile) ? doc(firestore, 'donors', donorId) as DocumentReference<Donor> : null, [donorId, firestore, !!userProfile]);
    const { data: donor, isLoading: donorLoading, forceRefetch } = useDoc<Donor>(donorDocRef);
 
    const configRef = useMemoFirebase(() => (firestore) ? doc(firestore, 'settings', 'donor_config') : null, [firestore]);
    const { data: configSettings } = useDoc<any>(configRef);

    const donationsRef = useMemoFirebase(() => firestore ? collection(firestore, 'donations') : null, [firestore]);
    const { data: allDonations, isLoading: donationsLoading } = useCollection<Donation>(donationsRef);

    useEffect(() => {
        if (donor) {
            setBankDetails(donor.bankDetails || [{ bankName: '', accountNumber: '', ifscCode: '' }]);
            setUpiIds(donor.upiIds || ['']);
            setAadhaarData({
                aadhaarNumber: donor.aadhaarNumber || '',
                aadhaarName: donor.aadhaarName || '',
                aadhaarDob: donor.aadhaarDob || '',
                aadhaarGender: donor.aadhaarGender || '',
                aadhaarAddress: donor.aadhaarAddress || ''
            });
            setAadhaarPreview(donor.aadhaarProofUrl || null);
            setIdProofType((donor as any).idProofType || '');
            setIdNumber((donor as any).idNumber || '');
            setIdProofUrl((donor as any).idProofUrl || '');
            setIdProofPreview((donor as any).idProofUrl || null);
        }
    }, [donor]);

    const donorDonations = useMemo(() => {
        if (!allDonations || !donor) return [];
        return allDonations.filter(d => 
            d.donorId === donor.id || 
            (d.donorPhone === donor.phone && !!donor.phone)
        ).sort((a, b) => new Date(b.donationDate).getTime() - new Date(a.donationDate).getTime());
    }, [allDonations, donor]);

    const analytics = useMemo(() => {
        const verified = donorDonations.filter(d => d.status === 'Verified');
        
        const catTotals: Record<string, number> = {};
        const monthlyTotals: Record<string, number> = {};
        const payTotals: Record<string, number> = {};

        verified.forEach(d => {
            const splits = d.typeSplit || (d.type ? [{ category: d.type as DonationCategory, amount: d.amount }] : []);
            splits.forEach(s => {
                const cat = (s.category as any) === 'General' || (s.category as any) === 'Sadqa' ? 'Sadaqah' : s.category;
                catTotals[cat] = (catTotals[cat] || 0) + s.amount;
            });
            
            if (d.donationDate) {
                try {
                    const month = format(parseISO(d.donationDate), 'yyyy-MM');
                    monthlyTotals[month] = (monthlyTotals[month] || 0) + d.amount;
                } catch(e) {}
            }

            const method = d.donationType || 'Other';
            payTotals[method] = (payTotals[method] || 0) + d.amount;
        });

        const categoryData = Object.entries(catTotals).map(([name, value]) => ({
            name,
            value,
            fill: `var(--color-${name.replace(/\s+/g, '')})`
        }));

        const paymentMethodData = Object.entries(payTotals).map(([name, value]) => ({
            name,
            value,
            fill: name === 'Online Payment' ? 'hsl(var(--chart-1))' : name === 'Cash' ? 'hsl(var(--chart-2))' : 'hsl(var(--chart-4))'
        }));

        const monthlyTrends = Object.entries(monthlyTotals)
            .map(([month, total]) => ({ month, total }))
            .sort((a, b) => a.month.localeCompare(b.month));

        let topCause = 'N/A';
        let maxVal = 0;
        Object.entries(catTotals).forEach(([cat, val]) => {
            if (val > maxVal) {
                maxVal = val;
                topCause = cat;
            }
        });

        return {
            totalCount: donorDonations.length,
            verifiedSum: verified.reduce((sum, d) => sum + d.amount, 0),
            pendingSum: donorDonations.filter(d => d.status === 'Pending').reduce((sum, d) => sum + d.amount, 0),
            latestDate: verified[0]?.donationDate || 'No Recorded Donation',
            categoryData,
            paymentMethodData,
            monthlyTrends,
            topCause
        };
    }, [donorDonations]);

    const handleScanIdProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;
        setIsScanningId(true);
        toast({ title: "Analyzing Identification Evidence..." });
        const file = files[0];
        const reader = new FileReader();
        reader.onload = async (event) => {
            const dataUri = event.target?.result as string;
            if (!dataUri) { setIsScanningId(false); return; }
            try {
                const apiResponse = await fetch('/api/scan-id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ photoDataUri: dataUri }) });
                if (!apiResponse.ok) throw new Error('API Request Failed');
                const response = await apiResponse.json();
                if (response) {
                    if (response.aadhaarNumber) setIdNumber(response.aadhaarNumber);
                    setIdProofType('Aadhaar');
                    setIdProofPreview(dataUri);
                    toast({ title: "ID Extracted Successfully", variant: "success" });
                }
            } catch (error: any) {
                toast({ title: "Extraction Failed", description: error.message || "Could Not Analyze Document.", variant: "destructive" });
            } finally { setIsScanningId(false); }
        };
        reader.readAsDataURL(file);
    };

    const handleScanExistingIdProof = async () => {
        if (!idProofPreview) {
            toast({ title: "No Document Found", description: "Please provide an identification document first.", variant: "destructive" });
            return;
        }
        setIsScanningId(true);
        toast({ title: "Analyzing Existing ID Artifact..." });
        try {
            const apiResponse = await fetch('/api/scan-id', { 
                method: 'POST', 
                headers: { 'Content-Type': 'application/json' }, 
                body: JSON.stringify({ photoDataUri: idProofPreview }) 
            });
            if (!apiResponse.ok) throw new Error('API Request Failed');
            const response = await apiResponse.json();
            if (response) {
                if (response.aadhaarNumber) setIdNumber(response.aadhaarNumber);
                setIdProofType('Aadhaar');
                toast({ title: "ID Extracted Successfully", variant: "success" });
            }
        } catch (error: any) {
            toast({ title: "Extraction Failed", description: error.message || "Could Not Analyze ID Proof.", variant: "destructive" });
        } finally { 
            setIsScanningId(false); 
        }
    };

    const handleScanAadhaarCard = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;
        setIsScanningAadhaar(true);
        toast({ title: "Analyzing Aadhaar Document..." });
        const file = files[0];
        const reader = new FileReader();
        reader.onload = async (event) => {
            const dataUri = event.target?.result as string;
            if (!dataUri) { setIsScanningAadhaar(false); return; }
            try {
                const apiResponse = await fetch('/api/scan-aadhaar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ photoDataUri: dataUri }) });
                if (!apiResponse.ok) throw new Error('API Request Failed');
                const response = await apiResponse.json();
                if (response) {
                    setAadhaarData({
                        aadhaarNumber: response.aadhaarNumber || '',
                        aadhaarName: response.aadhaarName || '',
                        aadhaarDob: response.aadhaarDob || '',
                        aadhaarGender: response.aadhaarGender || '',
                        aadhaarAddress: response.aadhaarAddress || ''
                    });
                    setAadhaarPreview(dataUri);
                    toast({ title: "Aadhaar Extracted Successfully", variant: "success" });
                }
            } catch (error: any) {
                toast({ title: "Extraction Failed", description: error.message || "Could Not Analyze Aadhaar.", variant: "destructive" });
            } finally { setIsScanningAadhaar(false); }
        };
        reader.readAsDataURL(file);
    };

    const handleScanExistingAadhaar = async () => {
        if (!aadhaarPreview) {
            toast({ title: "No Aadhaar File", description: "Please provide an Aadhaar document first.", variant: "destructive" });
            return;
        }
        setIsScanningAadhaar(true);
        toast({ title: "Analyzing Existing Aadhaar..." });
        try {
            const apiResponse = await fetch('/api/scan-aadhaar', { 
                method: 'POST', 
                headers: { 'Content-Type': 'application/json' }, 
                body: JSON.stringify({ photoDataUri: aadhaarPreview }) 
            });
            if (!apiResponse.ok) throw new Error('API Request Failed');
            const response = await apiResponse.json();
            if (response) {
                setAadhaarData({
                    aadhaarNumber: response.aadhaarNumber || '',
                    aadhaarName: response.aadhaarName || '',
                    aadhaarDob: response.aadhaarDob || '',
                    aadhaarGender: response.aadhaarGender || '',
                    aadhaarAddress: response.aadhaarAddress || ''
                });
                toast({ title: "Aadhaar Extracted Successfully", variant: "success" });
            }
        } catch (error: any) {
            toast({ title: "Extraction Failed", description: error.message || "Could Not Analyze Aadhaar.", variant: "destructive" });
        } finally { 
            setIsScanningAadhaar(false); 
        }
    };

    const handleUpdate = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!userProfile) return;
        setIsSubmitting(true);
        const formData = new FormData(e.currentTarget);
        
        try {
            const validBanks = bankDetails.filter(b => b.bankName || b.accountNumber);
            const validUpis = upiIds.filter(u => u.trim() !== '');

            let aadhaarProofUrl = donor?.aadhaarProofUrl || '';
            if (aadhaarPreview && aadhaarPreview.startsWith('data:') && storage) {
                const blobResponse = await fetch(aadhaarPreview);
                const blob = await blobResponse.blob();
                const filePath = `donors/${donorId}/aadhaar_proof.png`;
                const fileRef = storageRef(storage, filePath);
                await uploadBytes(fileRef, blob);
                aadhaarProofUrl = await getDownloadURL(fileRef);
            }

            let finalIdProofUrl = (donor as any)?.idProofUrl || '';
            if (idProofPreview && idProofPreview.startsWith('data:') && storage) {
                const blobResponse = await fetch(idProofPreview);
                const blob = await blobResponse.blob();
                const fileExt = idProofPreview.startsWith('data:application/pdf') ? 'pdf' : 'png';
                const filePath = `donors/${donorId}/id_proof.${fileExt}`;
                const fileRef = storageRef(storage, filePath);
                await uploadBytes(fileRef, blob);
                finalIdProofUrl = await getDownloadURL(fileRef);
            }

            const updates: Partial<Donor> = {
                name: formData.get('name') as string,
                phone: formData.get('phone') as string,
                email: formData.get('email') as string,
                address: formData.get('address') as string,
                telegramChatId: formData.get('telegramChatId') as string || '',
                bankDetails: validBanks,
                accountNumbers: validBanks.map(b => b.accountNumber).filter(Boolean),
                upiIds: validUpis,
                status: formData.get('status') as any,
                notes: formData.get('notes') as string,
                aadhaarNumber: formData.get('aadhaarNumber') as string || '',
                aadhaarName: formData.get('aadhaarName') as string || '',
                aadhaarDob: formData.get('aadhaarDob') as string || '',
                aadhaarGender: formData.get('aadhaarGender') as string || '',
                aadhaarAddress: formData.get('aadhaarAddress') as string || '',
                aadhaarProofUrl: aadhaarProofUrl,
                idProofType: formData.get('idProofType') as string || '',
                idNumber: formData.get('idNumber') as string || '',
                idProofUrl: finalIdProofUrl,
                panNumber: formData.get('panNumber') as string || '',
                updatedById: userProfile.id,
                updatedByName: userProfile.name,
            };
            const isApprovalRequired = configSettings?.verificationMode 
                ? (configSettings.verificationMode !== 'Disabled' && configSettings.verificationMode !== 'disabled')
                : !!configSettings?.isVerificationRequired;

            if (isApprovalRequired && donor) {
                 setPendingUpdates(updates);
                 setIsVerificationDialogOpen(true);
                 return;
             }
 
             const res = await updateDonorAction(donorId, updates, { id: userProfile.id, name: userProfile.name });
             if (res.success) {
                 toast({ title: 'Success', description: 'Donor Profile Updated Successfully.', variant: 'success' });
                 setIsEditMode(false);
                 forceRefetch();
             } else {
                 toast({ title: 'Update Failed', description: res.message, variant: 'destructive' });
             }
         } finally {
             setIsSubmitting(false);
         }
     };

    const handleDelete = async () => {
        if (!userProfile || !donor) return;
        const confirmMessage = `Permanently Remove Profile For ${donor.name}? Financial history will be preserved as unlinked records. This action cannot be undone.`;
        
        if (!confirm(confirmMessage)) return;
        
        setIsSubmitting(true);
        try {
            const res = await deleteDonorAction(donorId);
            if (res.success) {
                toast({ title: 'Profile Removed', description: res.message, variant: 'success' });
                router.push('/donors');
            } else {
                toast({ title: 'Removal Failed', description: res.message, variant: 'destructive' });
                setIsSubmitting(false);
            }
        } catch (e: any) {
            toast({ title: 'System Error', description: e.message || 'Removal failed.', variant: 'destructive' });
            setIsSubmitting(false);
        }
    };

    const isLoading = donorLoading || sessionLoading || donationsLoading;
    const canUpdate = userProfile?.role === 'Super Admin' || userProfile?.role === 'Admin' || !!getNestedValue(userProfile, 'permissions.donors.update', false);
    const canDelete = userProfile?.role === 'Super Admin' || userProfile?.role === 'Admin' || !!getNestedValue(userProfile, 'permissions.donors.delete', false);

    if (isLoading && !donor) return <BrandedLoader />;
    if (!donor) return <div className="p-20 text-center font-bold text-primary">Donor Profile Not Found.</div>;

    return (
        <main className="container mx-auto p-4 md:p-8 space-y-6 text-primary font-normal">
            {isSubmitting && <BrandedLoader message="Updating Donor Profile..." />}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
                <Button variant="outline" asChild className="font-bold border-primary/10 text-primary transition-transform active:scale-95 shrink-0">
                    <Link href="/donors"><ArrowLeft className="mr-2 h-4 w-4" /> Back To Registry</Link>
                </Button>
                <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                    <Badge variant={donor.status === 'Active' ? 'active' : 'outline'} className="font-bold text-[10px]">{donor.status}</Badge>
                    <div className="flex gap-2 shrink-0">
                        {canUpdate && !isEditMode && (
                            <Button 
                                onClick={() => setIsEditMode(true)} 
                                disabled={!!existingPendingRequest && userProfile?.role !== 'Admin' && userProfile?.role !== 'Super Admin'}
                                className={cn(
                                    "font-bold shadow-sm active:scale-95 transition-transform h-9 px-4",
                                    (existingPendingRequest && userProfile?.role !== 'Admin' && userProfile?.role !== 'Super Admin') ? "bg-muted text-muted-foreground" : "bg-primary hover:bg-primary/90 text-white"
                                )}
                            >
                                <Edit className="mr-2 h-4 w-4"/> 
                                {existingPendingRequest ? ((userProfile?.role === 'Admin' || userProfile?.role === 'Super Admin') ? "Admin Override" : "Approval Pending") : "Edit Profile"}
                            </Button>
                        )}
                        {canUpdate && (
                            <ResetPasswordDialog targetId={donorId} collectionName="donors" />
                        )}
                        {canDelete && !isEditMode && (
                            <Button onClick={handleDelete} variant="ghost" className="font-bold text-destructive hover:bg-destructive/10 active:scale-95 transition-transform h-9 px-3">
                                <Trash2 className="h-4 w-4"/>
                            </Button>
                        )}
                    </div>
                </div>
            </div>

            <PendingUpdateWarning targetId={donorId} module="donors" />

            <div className="space-y-1 animate-fade-in-up">
                <h1 className="text-4xl font-bold tracking-tight text-primary">{donor.name}</h1>
                <p className="text-sm text-muted-foreground font-normal">Registry Profile Entry ID: <span className="font-mono text-primary/60">{donor.id}</span></p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 animate-fade-in-up" style={{ animationDelay: '100ms' }}>
                <Card className="p-4 bg-white border-primary/5 shadow-sm">
                    <p className="text-[10px] font-bold text-muted-foreground capitalize tracking-widest">Lifetime Impact</p>
                    <p className="text-xl font-black text-primary font-mono mt-1">₹{analytics.verifiedSum.toLocaleString('en-IN')}</p>
                </Card>
                <Card className="p-4 bg-white border-primary/5 shadow-sm">
                    <p className="text-[10px] font-bold text-muted-foreground capitalize tracking-widest">Contributions</p>
                    <p className="text-xl font-black text-primary font-mono mt-1">{analytics.totalCount}</p>
                </Card>
                <Card className="p-4 bg-white border-primary/5 shadow-sm">
                    <p className="text-[10px] font-bold text-muted-foreground capitalize tracking-widest">Recent Activity</p>
                    <p className="text-xs font-bold text-primary mt-2 flex items-center gap-2"><Clock className="h-3 w-3 opacity-40"/> {analytics.latestDate}</p>
                </Card>
                <Card className="p-4 bg-white border-primary/5 shadow-sm">
                    <p className="text-[10px] font-bold text-muted-foreground capitalize tracking-widest">Pending Clear</p>
                    <p className="text-lg font-bold text-amber-600 font-mono mt-1">₹{analytics.pendingSum.toLocaleString('en-IN')}</p>
                </Card>
                <Card className="p-4 bg-white border-primary/5 shadow-sm">
                    <p className="text-[10px] font-bold text-muted-foreground capitalize tracking-widest">Avg. Giving</p>
                    <p className="text-lg font-bold text-emerald-600 font-mono mt-1">₹{Math.round(analytics.verifiedSum / (analytics.totalCount || 1)).toLocaleString('en-IN')}</p>
                </Card>
                <Card className="p-4 bg-white border-primary/5 shadow-sm">
                    <p className="text-[10px] font-bold text-muted-foreground capitalize tracking-widest">Primary Cause</p>
                    <p className="text-xs font-black text-primary mt-2 truncate" title={analytics.topCause}>{analytics.topCause}</p>
                </Card>
            </div>

            <Tabs defaultValue="profile" className="w-full space-y-6">
                <ScrollArea className="w-full">
                    <TabsList className="grid w-full grid-cols-3 sm:w-[600px] h-12 bg-primary/5 p-1 rounded-xl">
                        <TabsTrigger value="profile" className="font-bold"><User className="mr-2 h-4 w-4"/> Donor Details</TabsTrigger>
                        <TabsTrigger value="donations" className="font-bold"><History className="mr-2 h-4 w-4"/> Contribution Log</TabsTrigger>
                        <TabsTrigger value="audit" className="font-bold"><ShieldCheck className="mr-2 h-4 w-4"/> Audit History</TabsTrigger>
                    </TabsList>
                    <ScrollBar orientation="horizontal" className="hidden" />
                </ScrollArea>

                <TabsContent value="profile" className="animate-fade-in-up mt-0 space-y-6">
                    <div className="grid gap-6 grid-cols-1 lg:grid-cols-12">
                        <div className="lg:col-span-4 space-y-6">
                            <Card className="border-primary/10 bg-white overflow-hidden shadow-sm">
                                <CardHeader className="bg-primary/5 border-b pb-3">
                                    <CardTitle className="text-sm font-bold text-primary flex items-center gap-2">
                                        <PieChartIcon className="h-4 w-4 opacity-40"/> Impact By Category
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="pt-6">
                                    {isClient ? (
                                        <ChartContainer config={donationCategoryChartConfig} className="h-[200px] w-full">
                                            <PieChart>
                                                <ChartTooltip content={<ChartTooltipContent nameKey="name" />} />
                                                <Pie data={analytics.categoryData} dataKey="value" nameKey="name" innerRadius={40} outerRadius={60} strokeWidth={2} paddingAngle={5}>
                                                    {analytics.categoryData.map((entry) => (
                                                        <Cell key={`cell-profile-${entry.name}`} fill={entry.fill} />
                                                    ))}
                                                </Pie>
                                                <ChartLegend content={<ChartLegendContent />} />
                                            </PieChart>
                                        </ChartContainer>
                                    ) : (
                                        <Skeleton className="h-[200px] w-full" />
                                    )}
                                </CardContent>
                            </Card>

                            <Card className="border-primary/10 bg-white overflow-hidden shadow-sm">
                                <CardHeader className="bg-primary/5 border-b pb-3">
                                    <CardTitle className="text-sm font-bold text-primary flex items-center gap-2">
                                        <TrendingUp className="h-4 w-4 opacity-40"/> Monthly Giving Trends
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="pt-6">
                                    {isClient ? (
                                        <ChartContainer config={monthlyTrendChartConfig} className="h-[200px] w-full">
                                            <BarChart data={analytics.monthlyTrends}>
                                                <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.1} />
                                                <XAxis 
                                                    dataKey="month" 
                                                    tickLine={false} 
                                                    axisLine={false} 
                                                    tickMargin={8} 
                                                    tickFormatter={(v) => format(parseISO(v + '-01'), 'MMM yy')}
                                                    tick={{ fontSize: 10, fontWeight: 'bold' }}
                                                />
                                                <YAxis hide />
                                                <ChartTooltip content={<ChartTooltipContent />} />
                                                <Bar dataKey="total" fill="var(--color-total)" radius={[4, 4, 0, 0]} />
                                            </BarChart>
                                        </ChartContainer>
                                    ) : (
                                        <Skeleton className="h-[200px] w-full" />
                                    )}
                                </CardContent>
                            </Card>
                        </div>

                        <Card className="lg:col-span-8 border-primary/10 shadow-sm bg-white overflow-hidden">
                            <CardHeader className="bg-primary/5 border-b px-6 py-4">
                                <CardTitle className="text-lg font-bold">Profile Identity Details</CardTitle>
                            </CardHeader>
                            <CardContent className="p-6">
                                {isEditMode ? (
                                    <form onSubmit={handleUpdate} className="space-y-8 font-normal">
                                        <div className="space-y-4">
                                            <h4 className="text-xs font-bold text-muted-foreground capitalize tracking-widest border-b pb-2">Core Identity</h4>

                                            <div className="space-y-4 rounded-xl border border-primary/5 p-4 bg-muted/10 animate-fade-in-up">
                                                <h4 className="text-xs font-bold text-primary capitalize tracking-widest flex items-center gap-2 border-b pb-2">
                                                    <ScanLine className="h-4 w-4" /> Identification Evidence
                                                </h4>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                    <div className="space-y-1"><Label className="text-[10px] font-bold capitalize">ID Proof Type</Label><Input name="idProofType" value={idProofType} onChange={(e) => setIdProofType(e.target.value)} className="h-9 font-normal" placeholder="Aadhaar, PAN, etc." /></div>
                                                    <div className="space-y-1"><Label className="text-[10px] font-bold capitalize">ID Number</Label><Input name="idNumber" value={idNumber} onChange={(e) => setIdNumber(e.target.value)} className="h-9 font-mono" placeholder="ID Number" /></div>
                                                </div>
                                                
                                                <div className="space-y-2">
                                                    <Label className="text-[10px] font-bold capitalize">Upload ID Proof Document</Label>
                                                    <Input type="file" id="donor-id-proof-file-input" accept="image/png, image/jpeg, image/webp, application/pdf" onChange={handleScanIdProof} disabled={isScanningId} className="h-10 text-xs" />
                                                    {isScanningId && <div className="flex items-center gap-2 text-xs font-bold text-primary mt-1 animate-pulse"><Loader2 className="h-4 w-4 animate-spin" /> Extracting details...</div>}
                                                </div>

                                                {idProofPreview && (
                                                    <>
                                                        <div className="relative w-full h-48 mt-2 rounded-xl border bg-white shadow-inner overflow-hidden">
                                                            {idProofPreview.startsWith('data:application/pdf') || idProofPreview.endsWith('.pdf') ? (
                                                                <div className="flex flex-col items-center justify-center h-full text-muted-foreground p-4"><FileIcon className="w-12 h-12 mb-2" /><p className="text-sm text-center font-bold">PDF Artifact Uploaded</p></div>
                                                            ) : (
                                                                <Image src={idProofPreview} alt="ID Preview" fill sizes="100vw" className="object-contain" />
                                                            )}
                                                        </div>
                                                        <Button type="button" className="w-full mt-2 font-bold shadow-md active:scale-95 transition-transform" onClick={handleScanExistingIdProof} disabled={isScanningId}>
                                                            {isScanningId ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ScanLine className="mr-2 h-4 w-4" />} Scan Existing ID & Autofill
                                                        </Button>
                                                    </>
                                                )}
                                            </div>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                                <div className="space-y-2"><Label className="text-xs font-bold capitalize text-muted-foreground tracking-widest">Full Name</Label><Input name="name" defaultValue={donor.name} required className="font-bold"/></div>
                                                <div className="space-y-2"><Label className="text-xs font-bold capitalize text-muted-foreground tracking-widest">Account Status</Label><Select name="status" defaultValue={donor.status}><SelectTrigger className="font-bold"><SelectValue/></SelectTrigger><SelectContent className="rounded-[12px]"><SelectItem value="Active">Active</SelectItem><SelectItem value="Inactive">Inactive</SelectItem></SelectContent></Select></div>
                                            </div>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                                <div className="space-y-2"><Label className="text-xs font-bold capitalize text-muted-foreground tracking-widest">Phone Number</Label><Input name="phone" defaultValue={donor.phone} required className="font-mono"/></div>
                                                <div className="space-y-2"><Label className="text-xs font-bold capitalize text-muted-foreground tracking-widest">Email Address</Label><Input name="email" type="email" defaultValue={donor.email} className="font-normal"/></div>
                                            </div>
                                            <div className="space-y-2"><Label className="text-xs font-bold capitalize text-muted-foreground tracking-widest">Residential Address</Label><Input name="address" defaultValue={donor.address} className="font-normal"/></div>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                                <div className="space-y-2">
                                                    <Label className="text-xs font-bold capitalize text-muted-foreground tracking-widest">Telegram Chat ID</Label>
                                                    <Input name="telegramChatId" defaultValue={donor.telegramChatId || ''} placeholder="e.g. 123456789" className="font-mono"/>
                                                    <p className="text-[10px] text-muted-foreground font-normal">For direct Telegram alerts. Message @userinfobot on Telegram.</p>
                                                </div>
                                                <div className="space-y-2">
                                                    <Label className="text-xs font-bold capitalize text-muted-foreground tracking-widest">PAN Number (80G Tax Exemption)</Label>
                                                    <Input name="panNumber" defaultValue={donor.panNumber || ''} placeholder="ABCDE1234F" className="font-mono uppercase"/>
                                                    <p className="text-[10px] text-muted-foreground font-normal">For organization tax compliance and 80G certificate generation.</p>
                                                </div>
                                            </div>

                                            <div className="space-y-4 rounded-xl border border-primary/5 p-4 bg-muted/10">
                                                <h4 className="text-xs font-bold text-primary capitalize tracking-widest flex items-center gap-2 border-b pb-2">
                                                    <ScanLine className="h-4 w-4" /> Aadhaar Verification
                                                </h4>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                    <div className="space-y-1"><Label className="text-[10px] font-bold capitalize">Aadhaar Number</Label><Input name="aadhaarNumber" value={aadhaarData.aadhaarNumber} onChange={(e) => setAadhaarData({...aadhaarData, aadhaarNumber: e.target.value})} className="h-9 font-mono" placeholder="12 Digit No." /></div>
                                                    <div className="space-y-1"><Label className="text-[10px] font-bold capitalize">Name on Card</Label><Input name="aadhaarName" value={aadhaarData.aadhaarName} onChange={(e) => setAadhaarData({...aadhaarData, aadhaarName: e.target.value})} className="h-9" /></div>
                                                </div>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                    <div className="space-y-1"><Label className="text-[10px] font-bold capitalize">Date of Birth</Label><Input name="aadhaarDob" value={aadhaarData.aadhaarDob} onChange={(e) => setAadhaarData({...aadhaarData, aadhaarDob: e.target.value})} className="h-9" /></div>
                                                    <div className="space-y-1"><Label className="text-[10px] font-bold capitalize">Gender</Label><Input name="aadhaarGender" value={aadhaarData.aadhaarGender} onChange={(e) => setAadhaarData({...aadhaarData, aadhaarGender: e.target.value})} className="h-9" /></div>
                                                </div>
                                                <div className="space-y-1"><Label className="text-[10px] font-bold capitalize">Address on Card</Label><Input name="aadhaarAddress" value={aadhaarData.aadhaarAddress} onChange={(e) => setAadhaarData({...aadhaarData, aadhaarAddress: e.target.value})} className="h-9" /></div>
                                                
                                                <div className="space-y-2">
                                                    <Label className="text-[10px] font-bold capitalize">Upload Aadhaar Document</Label>
                                                    <Input type="file" accept="image/png, image/jpeg, image/webp" onChange={handleScanAadhaarCard} disabled={isScanningAadhaar} className="h-10 text-xs" />
                                                    {isScanningAadhaar && <div className="flex items-center gap-2 text-xs font-bold text-primary mt-1 animate-pulse"><Loader2 className="h-4 w-4 animate-spin" /> Extracting details...</div>}
                                                </div>

                                                {aadhaarPreview && (
                                                    <>
                                                        <div className="relative w-full h-48 mt-2 rounded-xl border bg-white shadow-inner overflow-hidden">
                                                            <Image src={aadhaarPreview} alt="Aadhaar Preview" fill sizes="100vw" className="object-contain" />
                                                        </div>
                                                        <Button type="button" className="w-full mt-2 font-bold shadow-md active:scale-95 transition-transform" onClick={handleScanExistingAadhaar} disabled={isScanningAadhaar}>
                                                            {isScanningAadhaar ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ScanLine className="mr-2 h-4 w-4" />} Scan Existing Aadhaar & Autofill
                                                        </Button>
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        <div className="space-y-6">
                                            <div className="flex items-center justify-between border-b pb-2">
                                                <h4 className="text-xs font-bold text-muted-foreground capitalize tracking-widest">Verified Bank Accounts</h4>
                                                <Button type="button" variant="outline" size="sm" onClick={() => setBankDetails([...bankDetails, { bankName: '', accountNumber: '', ifscCode: '' }])} className="h-7 text-[10px] font-bold"><Plus className="h-3 w-3 mr-1"/> Add Account</Button>
                                            </div>
                                            {bankDetails.map((bank, idx) => (
                                                <div key={idx} className="relative p-4 rounded-xl border border-dashed border-primary/20 bg-primary/[0.01] grid grid-cols-1 sm:grid-cols-3 gap-4">
                                                    {bankDetails.length > 1 && (
                                                        <Button type="button" variant="ghost" size="icon" className="absolute -top-2 -right-2 h-6 w-6 text-destructive" onClick={() => setBankDetails(bankDetails.filter((_, i) => i !== idx))}><Trash2 className="h-3 w-3"/></Button>
                                                    )}
                                                    <div className="space-y-1"><Label className="text-[9px] font-bold capitalize">Bank Name</Label><Input value={bank.bankName} onChange={(e) => { const newB = [...bankDetails]; newB[idx].bankName = e.target.value; setBankDetails(newB); }} className="h-8 text-xs font-bold"/></div>
                                                    <div className="space-y-1"><Label className="text-[9px] font-bold capitalize">Account No.</Label><Input value={bank.accountNumber} onChange={(e) => { const newB = [...bankDetails]; newB[idx].accountNumber = e.target.value; setBankDetails(newB); }} className="h-8 text-xs font-mono"/></div>
                                                    <div className="space-y-1"><Label className="text-[9px] font-bold capitalize">IFSC Code</Label><Input value={bank.ifscCode} onChange={(e) => { const newB = [...bankDetails]; newB[idx].ifscCode = e.target.value; setBankDetails(newB); }} className="h-8 text-xs font-mono"/></div>
                                                </div>
                                            ))}
                                        </div>

                                        <div className="space-y-4">
                                            <div className="flex items-center justify-between border-b pb-2">
                                                <h4 className="text-xs font-bold text-muted-foreground capitalize tracking-widest">Digital UPI Handles</h4>
                                                <Button type="button" variant="outline" size="sm" onClick={() => setUpiIds([...upiIds, ''])} className="h-7 text-[10px] font-bold"><Plus className="h-3 w-3 mr-1"/> Add UPI</Button>
                                            </div>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                {upiIds.map((upi, idx) => (
                                                    <div key={idx} className="flex gap-2 items-center">
                                                        <Input value={upi} onChange={(e) => { const newU = [...upiIds]; newU[idx] = e.target.value; setUpiIds(newU); }} placeholder="name@upi" className="font-mono text-xs h-9" />
                                                        {upiIds.length > 1 && (
                                                            <Button type="button" variant="ghost" size="icon" onClick={() => setUpiIds(upiIds.filter((_, i) => i !== idx))}><Trash2 className="h-4 w-4 text-destructive"/></Button>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        </div>

                                        <div className="space-y-2">
                                            <Label className="text-xs font-bold capitalize text-muted-foreground tracking-widest">Team Observations</Label>
                                            <Textarea name="notes" defaultValue={donor.notes} rows={4} className="font-normal" placeholder="Donor preferences, historical notes, etc."/>
                                        </div>

                                        <div className="flex flex-col sm:flex-row justify-end gap-3 pt-6 border-t mt-auto">
                                            <Button type="button" variant="outline" onClick={() => setIsEditMode(false)} className="w-full sm:w-auto font-bold border-primary/20 text-primary h-11 px-8">Discard</Button>
                                            <Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto font-bold shadow-md px-10 h-11 bg-primary text-white">
                                                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Save className="mr-2 h-4 w-4"/>} Save Profile
                                            </Button>
                                        </div>
                                    </form>
                                ) : (
                                    <div className="space-y-10">
                                        <div className="grid gap-4 md:grid-cols-3">
                                            <div className="relative group">
                                                <DetailItem icon={Phone} label="Primary Contact" value={donor.phone} isMono />
                                                {donor.phone && (
                                                    <Button 
                                                        variant="outline" 
                                                        size="sm" 
                                                        className="absolute top-2 right-2 h-7 gap-1.5 font-bold text-[10px] border-green-200 text-green-600 hover:bg-green-50 hover:border-green-300 transition-all opacity-0 group-hover:opacity-100"
                                                        onClick={() => window.open(`https://wa.me/91${donor.phone!.replace(/\D/g, '')}`, '_blank')}
                                                    >
                                                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" fill="currentColor" viewBox="0 0 16 16">
                                                            <path d="M13.601 2.326A7.854 7.854 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.06 3.973L0 16l4.204-1.102a7.923 7.923 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93A7.898 7.898 0 0 0 13.6 2.326zM7.994 14.521a6.573 6.573 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.56 6.56 0 0 1 4.66 1.931 6.557 6.557 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592zm3.615-4.934c-.197-.099-1.17-.578-1.353-.646-.182-.065-.315-.099-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.103-1.372-.114-.198-.011-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.099-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34-.114-.007-.247-.007-.38-.007a.729.729 0 0 0-.529.247c-.182.198-.691.677-.691 1.654 0 .977.71 1.916.81 2.049.098.133 1.394 2.132 3.383 2.992.47.205.84.326 1.129.418.475.152.904.129 1.246.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.182-.133-.38-.232z"/>
                                                        </svg>
                                                        WhatsApp
                                                    </Button>
                                                )}
                                            </div>
                                            <DetailItem icon={Mail} label="Email Address" value={donor.email} />
                                            <DetailItem icon={MapPin} label="Residential Address" value={donor.address} />
                                            <DetailItem icon={Phone} label="Telegram Chat ID" value={donor.telegramChatId} isMono />
                                            <DetailItem icon={ShieldCheck} label="PAN Number (80G)" value={donor.panNumber} isMono />
                                        </div>

                                        <div className="space-y-6">
                                            <h4 className="text-xs font-bold text-muted-foreground capitalize tracking-widest border-b pb-2">Verified Financial Accounts</h4>
                                            <div className="grid gap-6 md:grid-cols-2">
                                                <div className="space-y-3">
                                                    <p className="text-[10px] font-bold text-primary/40 capitalize tracking-widest flex items-center gap-2"><Landmark className="h-3 w-3"/> Bank Accounts</p>
                                                    <div className="space-y-2">
                                                        {(donor.bankDetails || []).map((bank, idx) => (
                                                            <div key={idx} className="p-3 rounded-lg border border-primary/5 bg-primary/[0.01]">
                                                                <p className="font-bold text-sm text-primary">{bank.bankName}</p>
                                                                <div className="flex justify-between mt-1 text-[11px] font-mono opacity-60">
                                                                    <span>Acc: {bank.accountNumber}</span>
                                                                    <span>IFSC: {bank.ifscCode}</span>
                                                                </div>
                                                            </div>
                                                        ))}
                                                        {(!donor.bankDetails || donor.bankDetails.length === 0) && <p className="text-xs italic opacity-30 font-normal">No bank accounts registered.</p>}
                                                    </div>
                                                </div>
                                                <div className="space-y-3">
                                                    <p className="text-[10px] font-bold text-primary/40 capitalize tracking-widest flex items-center gap-2"><Smartphone className="h-3 w-3"/> UPI Identifiers</p>
                                                    <div className="flex flex-wrap gap-2">
                                                        {(donor.upiIds || []).map((upi, idx) => (
                                                            <Badge key={idx} variant="outline" className="font-mono text-xs py-1 border-primary/10 text-primary/80 bg-white">{upi}</Badge>
                                                        ))}
                                                        {(!donor.upiIds || donor.upiIds.length === 0) && <p className="text-xs italic opacity-30 font-normal">No UPI handles registered.</p>}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                                                                 {(donor as any).idProofType && (
                                             <div className="space-y-4 rounded-xl border border-primary/10 p-4 bg-muted/5 animate-fade-in-up">
                                                 <h4 className="text-xs font-bold text-primary capitalize tracking-widest flex items-center gap-2 border-b pb-2">
                                                     <ScanLine className="h-4 w-4" /> Identification Evidence
                                                 </h4>
                                                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                     <DetailItem icon={ShieldAlert} label="ID Proof Type" value={(donor as any).idProofType} />
                                                     <DetailItem icon={User} label="ID Number" value={(donor as any).idNumber} isMono />
                                                 </div>

                                                 {(donor as any).idProofUrl && (
                                                     <div className="relative w-full h-48 mt-4 rounded-xl border bg-white shadow-inner overflow-hidden">
                                                         {((donor as any).idProofUrl.startsWith('data:application/pdf') || (donor as any).idProofUrl.endsWith('.pdf')) ? (
                                                             <div className="flex flex-col items-center justify-center h-full text-muted-foreground p-4"><FileIcon className="w-12 h-12 mb-2" /><p className="text-sm text-center font-bold">PDF Artifact</p></div>
                                                         ) : (
                                                             <Image src={(donor as any).idProofUrl} alt="ID Proof Document" fill sizes="100vw" className="object-contain" />
                                                         )}
                                                     </div>
                                                 )}
                                             </div>
                                         )}

                                         {donor.aadhaarNumber && (
                                            <div className="space-y-4 rounded-xl border border-primary/10 p-4 bg-muted/5 animate-fade-in-up">
                                                <h4 className="text-xs font-bold text-primary capitalize tracking-widest flex items-center gap-2 border-b pb-2">
                                                    <ScanLine className="h-4 w-4" /> Aadhaar Verification
                                                </h4>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                    <DetailItem icon={ShieldAlert} label="Aadhaar Number" value={donor.aadhaarNumber} isMono />
                                                    <DetailItem icon={User} label="Name on Card" value={donor.aadhaarName} />
                                                </div>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2">
                                                    <DetailItem icon={Calendar} label="Date of Birth" value={donor.aadhaarDob} />
                                                    <DetailItem icon={User} label="Gender" value={donor.aadhaarGender} />
                                                </div>
                                                <div className="mt-2">
                                                    <DetailItem icon={MapPin} label="Address on Card" value={donor.aadhaarAddress} />
                                                </div>

                                                {donor.aadhaarProofUrl && (
                                                    <div className="relative w-full h-48 mt-4 rounded-xl border bg-white shadow-inner overflow-hidden">
                                                        <Image src={donor.aadhaarProofUrl} alt="Aadhaar Proof Document" fill sizes="100vw" className="object-contain" />
                                                    </div>
                                                )}
                                            </div>
                                        )}


                                        <div className="p-6 rounded-2xl border border-dashed border-primary/20 bg-muted/5">
                                            <div className="flex items-center gap-2 text-primary font-bold mb-3"><History className="h-4 w-4 opacity-40"/> Team Observations</div>
                                            <p className="text-sm italic font-normal text-primary/80 whitespace-pre-wrap leading-relaxed">
                                                {donor.notes || 'No notes recorded for this profile.'}
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>

                <TabsContent value="donations" className="animate-fade-in-up mt-0 space-y-6">
                    <div className="grid gap-6 grid-cols-1 md:grid-cols-2">
                        <Card className="border-primary/10 bg-white overflow-hidden shadow-sm">
                            <CardHeader className="bg-primary/5 border-b pb-3">
                                <CardTitle className="text-sm font-bold text-primary flex items-center gap-2">
                                    <PieChartIcon className="h-4 w-4 opacity-40"/> Impact By Category
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="pt-6">
                                {isClient ? (
                                    <ChartContainer config={donationCategoryChartConfig} className="h-[200px] w-full">
                                        <PieChart>
                                            <ChartTooltip content={<ChartTooltipContent nameKey="name" />} />
                                            <Pie data={analytics.categoryData} dataKey="value" nameKey="name" innerRadius={40} outerRadius={60} strokeWidth={2} paddingAngle={5}>
                                                {analytics.categoryData.map((entry) => (
                                                    <Cell key={`cell-donations-${entry.name}`} fill={entry.fill} />
                                                ))}
                                            </Pie>
                                            <ChartLegend content={<ChartLegendContent />} />
                                        </PieChart>
                                    </ChartContainer>
                                ) : (
                                    <Skeleton className="h-[200px] w-full" />
                                )}
                            </CardContent>
                        </Card>

                        <Card className="border-primary/10 bg-white overflow-hidden shadow-sm">
                            <CardHeader className="bg-primary/5 border-b pb-3">
                                <CardTitle className="text-sm font-bold text-primary flex items-center gap-2">
                                    <TrendingUp className="h-4 w-4 opacity-40"/> Monthly Giving Trends
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="pt-6">
                                {isClient ? (
                                    <ChartContainer config={monthlyTrendChartConfig} className="h-[200px] w-full">
                                        <BarChart data={analytics.monthlyTrends}>
                                            <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.1} />
                                            <XAxis 
                                                dataKey="month" 
                                                tickLine={false} 
                                                axisLine={false} 
                                                tickMargin={8} 
                                                tickFormatter={(v) => format(parseISO(v + '-01'), 'MMM yy')}
                                                tick={{ fontSize: 10, fontWeight: 'bold' }}
                                            />
                                            <YAxis hide />
                                            <ChartTooltip content={<ChartTooltipContent />} />
                                            <Bar dataKey="total" fill="var(--color-total)" radius={[4, 4, 0, 0]} />
                                        </BarChart>
                                    </ChartContainer>
                                ) : (
                                    <Skeleton className="h-[200px] w-full" />
                                )}
                            </CardContent>
                        </Card>
                    </div>

                    <Card className="border-primary/10 shadow-sm bg-white overflow-hidden">
                        <CardHeader className="bg-primary/5 border-b px-6 py-4">
                            <CardTitle className="text-lg font-bold">Contribution History</CardTitle>
                            <CardDescription className="font-normal text-primary/70">List Of All Verified And Pending Donations Linked To This Donor.</CardDescription>
                        </CardHeader>
                        <CardContent className="p-0">
                            <ScrollArea className="w-full">
                                <div className="min-w-[1000px]">
                                    <Table>
                                        <TableHeader>
                                            <TableRow className="hover:bg-transparent">
                                                <TableHead className="pl-6 font-bold text-[10px] tracking-tight capitalize text-primary/60">Initiative / Project</TableHead>
                                                <TableHead className="font-bold text-[10px] tracking-tight capitalize text-primary/60">Donation Value (₹)</TableHead>
                                                <TableHead className="font-bold text-[10px] tracking-tight capitalize text-primary/60">Designation</TableHead>
                                                <TableHead className="font-bold text-[10px] tracking-tight capitalize text-primary/60">Date Record</TableHead>
                                                <TableHead className="text-center font-bold text-[10px] tracking-tight capitalize text-primary/60">Status</TableHead>
                                                <TableHead className="text-right pr-6 font-bold text-[10px] tracking-tight capitalize text-primary/60">Action</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {donorDonations.map((donation) => {
                                                const links = getAllocatedLinks(donation);
                                                const unallocAmt = getDonationUnallocatedAmount(donation);
                                                const firstCleanId = links[0]?.linkId ? String(links[0].linkId).replace(/^(campaign|lead)_/, '') : '';
                                                return (
                                                    <TableRow key={donation.id} className="hover:bg-primary/[0.02] transition-colors border-b border-primary/5 last:border-0 bg-white group">
                                                        <TableCell className="pl-6 py-4">
                                                            {links.length > 0 ? (
                                                                <div className="space-y-1.5">
                                                                    {links.map((ln, lIdx) => {
                                                                        const cleanId = String(ln.linkId || '').replace(/^(campaign|lead)_/, '');
                                                                        return (
                                                                            <div key={lIdx} className="flex items-center gap-2 flex-wrap">
                                                                                <div className="p-1 rounded-md bg-primary/5 text-primary shrink-0">
                                                                                    {ln.linkType === 'campaign' ? <FolderKanban className="h-3 w-3"/> : <Lightbulb className="h-3 w-3"/>}
                                                                                </div>
                                                                                {cleanId && (ln.linkType === 'campaign' || ln.linkType === 'lead') ? (
                                                                                    <Link 
                                                                                        href={ln.linkType === 'campaign' ? `/campaign-members/${cleanId}/donations/${donation.id}` : `/leads-members/${cleanId}/donations/${donation.id}`}
                                                                                        className="font-bold text-xs text-primary hover:underline hover:text-primary/80 truncate max-w-[200px]"
                                                                                    >
                                                                                        {ln.linkName}
                                                                                    </Link>
                                                                                ) : (
                                                                                    <span className="font-bold text-xs text-primary truncate max-w-[200px]">{ln.linkName}</span>
                                                                                )}
                                                                                {(ln as any).caseId && (
                                                                                    <Badge variant="outline" className="font-mono text-[9px] py-0 px-1 text-primary/70 bg-primary/[0.02] border-primary/10">
                                                                                        Case ID: {(ln as any).caseId}
                                                                                    </Badge>
                                                                                )}
                                                                                {(links.length > 1 || unallocAmt > 0.01) && <span className="text-[10px] font-mono text-muted-foreground font-bold">(₹{ln.amount.toLocaleString('en-IN')})</span>}
                                                                            </div>
                                                                        );
                                                                    })}
                                                                    {unallocAmt > 0.01 && (
                                                                        <p className="font-bold text-[10px] text-amber-700 italic">+ ₹{unallocAmt.toLocaleString('en-IN')} General Support Fund</p>
                                                                    )}
                                                                </div>
                                                            ) : (
                                                                <div className="flex items-center gap-2">
                                                                    <div className="p-1 rounded-md bg-primary/5 text-primary">
                                                                        <ShieldAlert className="h-3 w-3" />
                                                                    </div>
                                                                    <p className="font-bold text-xs text-primary/60 italic">General Support Fund</p>
                                                                </div>
                                                            )}
                                                        </TableCell>
                                                        <TableCell className="font-mono font-bold text-sm text-primary">₹{donation.amount.toLocaleString('en-IN')}</TableCell>
                                                        <TableCell>
                                                            <div className="flex flex-wrap gap-1">
                                                                {(donation.typeSplit || []).map((ts, idx) => (
                                                                    <Badge key={idx} variant="secondary" className="text-[8px] font-bold h-4">{ts.category}</Badge>
                                                                ))}
                                                                {(!donation.typeSplit || donation.typeSplit.length === 0) && donation.type && (
                                                                    <Badge variant="secondary" className="text-[8px] font-bold h-4">{donation.type}</Badge>
                                                                )}
                                                            </div>
                                                        </TableCell>
                                                        <TableCell className="font-mono text-xs opacity-60">{donation.donationDate}</TableCell>
                                                        <TableCell className="text-center">
                                                            <Badge variant={donation.status === 'Verified' ? 'eligible' : 'outline'} className="text-[10px] font-bold">
                                                                {donation.status}
                                                            </Badge>
                                                        </TableCell>
                                                        <TableCell className="text-right pr-6">
                                                            {firstCleanId && (links[0].linkType === 'campaign' || links[0].linkType === 'lead') ? (
                                                                <Button variant="ghost" size="sm" asChild className="h-8 font-bold text-[10px] active:scale-95 transition-transform text-primary hover:bg-primary/10">
                                                                    <Link href={links[0].linkType === 'campaign' ? `/campaign-members/${firstCleanId}/donations/${donation.id}` : `/leads-members/${firstCleanId}/donations/${donation.id}`}>
                                                                        <ExternalLink className="mr-1.5 h-3 w-3"/> View Receipt
                                                                    </Link>
                                                                </Button>
                                                            ) : (
                                                                <Button variant="ghost" size="sm" asChild className="h-8 font-bold text-[10px] active:scale-95 transition-transform text-primary hover:bg-primary/10">
                                                                    <Link href={`/donations/${donation.id}`}>
                                                                        <ExternalLink className="mr-1.5 h-3 w-3"/> View Receipt
                                                                    </Link>
                                                                </Button>
                                                            )}
                                                        </TableCell>
                                                    </TableRow>
                                                )
                                            })}
                                            {donorDonations.length === 0 && (
                                                <TableRow><TableCell colSpan={6} className="text-center py-24 text-primary/40 font-bold italic bg-primary/[0.01]">No Contribution Records Linked To This Donor.</TableCell></TableRow>
                                            )}
                                        </TableBody>
                                    </Table>
                                </div>
                                <ScrollBar orientation="horizontal" />
                            </ScrollArea>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="audit" className="animate-fade-in-up mt-0">
                    <AuditHistory targetId={donorId} module="donors" />
                </TabsContent>
            </Tabs>

            {userProfile && pendingUpdates && (
                 <VerificationRequestDialog
                     isOpen={isVerificationDialogOpen}
                     onOpenChange={setIsVerificationDialogOpen}
                     user={{ id: userProfile.id, name: userProfile.name }}
                     isOptional={configSettings?.verificationMode === 'Optional' || configSettings?.verificationMode === 'optional'}
                     onBypass={async () => {
                         setIsVerificationDialogOpen(false);
                         // Auto-cleanup stale verifications during administrative bypass
                         await cleanupPendingVerificationsAction(donorId);
                         
                         const res = await updateDonorAction(donorId, pendingUpdates, { id: userProfile.id, name: userProfile.name });
                         if (res.success) {
                             toast({ title: 'Profile Updated', description: 'Changes applied directly.', variant: 'success' });
                             setIsEditMode(false);
                             forceRefetch();
                         } else {
                             toast({ title: 'Update Failed', description: res.message, variant: 'destructive' });
                         }
                     }}
                     onSuccess={() => {
                         setIsEditMode(false);
                     }}
                     payload={{
                         module: 'donors',
                         targetId: donorId,
                         targetCollection: 'donors',
                         description: `Update donor profile for ${donor?.name}`,
                         originalValue: donor || {},
                         newValue: pendingUpdates,
                         revalidatePath: `/donors/${donorId}`
                     }}
                 />
             )}
        </main>
    );
}
