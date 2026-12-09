'use client';

import { useMemo, useState, useRef, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import { useFirestore, useDoc, useCollection, useMemoFirebase, useStorage, useAuth } from '@/firebase';
import { useSession } from '@/hooks/use-session';
import { useBranding } from '@/hooks/use-branding';
import { usePaymentSettings } from '@/hooks/use-payment-settings';
import { doc, DocumentReference, setDoc, serverTimestamp, collection, deleteField } from 'firebase/firestore';
import Link from 'next/link';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import Resizer from 'react-image-file-resizer';
import { useToast } from '@/hooks/use-toast';
import { useDownloadAs } from '@/hooks/use-download-as';
import type { Donation, Campaign, BrandingSettings, PaymentSettings, Lead, DonationLink, TransactionDetail } from '@/lib/types';
import { DonationForm, type DonationFormData } from '@/components/donation-form';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ArrowLeft, Edit, Download, Loader2, Image as ImageIcon, FileText, Share2, ZoomIn, ZoomOut, RotateCw, RefreshCw, FolderKanban, Lightbulb, AlertCircle, ShieldCheck, DatabaseZap, Clock, History, Calendar, Unlink } from 'lucide-react';
import { ShareDialog } from '@/components/share-dialog';
import { getDonationShareText, cn, getImageSrc, getAllocatedLinks, getDonationUnallocatedAmount } from '@/lib/utils';
import { prepareDonationSubmissionWithUploads } from '@/lib/donation-client-utils';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { BrandedLoader } from '@/components/branded-loader';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { upsertDonationWithDonorAction, deallocateDonationFromInitiativeAction } from '../actions';
import { sendDonationReceiptAction } from '@/app/messages/actions';
import { UnlinkedDonationResolver } from '@/components/unlinked-donation-resolver';
import { checkPendingVerificationAction } from '@/app/verifications/actions';
import { AuditHistory } from '@/components/audit-history';
import type { PendingVerification } from '@/lib/types';
import { PendingUpdateWarning } from '@/components/pending-update-warning';
import { MessageSquare } from 'lucide-react';

import { DonationReceipt } from '@/components/donation-receipt';

const DetailItem = ({ label, value, isMono = false }: { label: string; value: React.ReactNode; isMono?: boolean }) => (
    <div className="space-y-1">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{label}</p>
        <div className={`text-sm md:text-base font-normal text-foreground ${isMono ? 'font-mono' : ''}`}>{value || <span className="italic text-muted-foreground font-normal">N/A</span>}</div>
    </div>
);

export default function UnlinkedDonationDetailsPage() {
    const params = useParams();
    const router = useRouter();
    const donationId = params.donationId as string;
    
    const firestore = useFirestore();
    const storage = useStorage();
    const { toast } = useToast();
    const summaryRef = useRef<HTMLDivElement>(null);
    const receiptRef = useRef<HTMLDivElement>(null);
    const { download } = useDownloadAs();
    const auth = useAuth();

    const { userProfile, isLoading: isProfileLoading } = useSession();
    const { brandingSettings, isLoading: isBrandingLoading } = useBranding();
    const { paymentSettings, isLoading: isPaymentLoading } = usePaymentSettings();

    const [isFormOpen, setIsFormOpen] = useState(false);
    const [isResolverOpen, setIsResolverOpen] = useState(false);
    const [isShareDialogOpen, setIsShareDialogOpen] = useState(false);
    const [isImageViewerOpen, setIsImageViewerOpen] = useState(false);
    const [imageToView, setImageToView] = useState<{ url: string; title: string } | null>(null);
    const [zoom, setZoom] = useState(1);
    const [rotation, setRotation] = useState(0);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isSendingWhatsApp, setIsSendingWhatsApp] = useState(false);
    const [existingPendingRequest, setExistingPendingRequest] = useState<PendingVerification | null>(null);

    useEffect(() => {
        if (!donationId) return;
        checkPendingVerificationAction(donationId).then(setExistingPendingRequest);
    }, [donationId, isFormOpen]);

    const donationDocRef = useMemoFirebase(() => (firestore && donationId && userProfile) ? doc(firestore, 'donations', donationId) as DocumentReference<Donation> : null, [firestore, donationId, !!userProfile]);
    const { data: donation, isLoading: isDonationLoading } = useDoc<Donation>(donationDocRef);

    const allCampaignsCollectionRef = useMemoFirebase(() => (firestore && userProfile ? collection(firestore, 'campaigns') : null), [firestore, !!userProfile]);
    const { data: allCampaigns, isLoading: areAllCampaignsLoading } = useCollection<Campaign>(allCampaignsCollectionRef);

    const allLeadsCollectionRef = useMemoFirebase(() => (firestore && userProfile ? collection(firestore, 'leads') : null), [firestore, !!userProfile]);
    const { data: allLeads, isLoading: areAllLeadsLoading } = useCollection<Lead>(allLeadsCollectionRef);

    const canUpdate = userProfile?.role === 'Super Admin' || userProfile?.role === 'Admin' || !!userProfile?.permissions?.donations?.update;

    const handleFormSubmit = async (data: DonationFormData) => {
        const hasFilesToUpload = data.transactions.some(tx => tx.screenshotFile && (tx.screenshotFile as FileList).length > 0);
        if (hasFilesToUpload && !auth?.currentUser) {
            toast({ title: "Verification Error", description: "Authorization Session Expired.", variant: "destructive" });
            return;
        }

        if (!firestore || !storage || !userProfile || !canUpdate || !donation || !allCampaigns || !allLeads) return;

        setIsFormOpen(false);
        setIsSubmitting(true);

        try {
            const processedDonationData = await prepareDonationSubmissionWithUploads({
                data,
                existingDonationId: donation.id,
                storage,
                allCampaigns,
                allLeads,
            });

            const result = await upsertDonationWithDonorAction(
                donation.id,
                processedDonationData as any,
                { id: userProfile.id, name: userProfile.name }
            );

            if (result.success) {
                toast({ title: 'Success', description: result.message, variant: 'success' });
            } else {
                toast({ title: 'Save Failed', description: result.message, variant: 'destructive' });
            }
        } catch (error: any) {
            toast({ title: 'System Error', description: error.message || 'An Unexpected Error Occurred.', variant: 'destructive' });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const handleShare = () => { if (donation) setIsShareDialogOpen(true); };

    const handleDownload = (format: 'png' | 'pdf') => {
        download(format, { 
            contentRef: receiptRef, 
            documentTitle: 'Donation Receipt', 
            documentName: `donation-receipt-${donationId}`, 
            brandingSettings, 
            paymentSettings,
            skipLayout: true
        });
    };

    const handleViewImage = (url: string, title: string = 'Evidence Document') => {
        setImageToView({ url, title });
        setZoom(1);
        setRotation(0);
        setIsImageViewerOpen(true);
    };

    const handleSendWhatsAppReceipt = async () => {
        if (!donationId) return;
        setIsSendingWhatsApp(true);
        try {
            const res = await sendDonationReceiptAction(donationId);
            if (res.success) {
                toast({ title: "Receipt Dispatched", description: "The official receipt has been sent via WhatsApp.", variant: "success" });
            } else {
                toast({ title: "Dispatch Failed", description: res.message, variant: "destructive" });
            }
        } finally {
            setIsSendingWhatsApp(false);
        }
    };

    const isLoading = isProfileLoading || isBrandingLoading || isPaymentLoading || isDonationLoading || areAllCampaignsLoading || areAllLeadsLoading;

    if (isLoading) return <BrandedLoader />;
    
    if (!donation) {
        return (
            <main className="container mx-auto p-4 md:p-8 text-center font-normal">
                <p className="text-lg text-primary font-bold opacity-60">Record Not Found.</p>
                <Button asChild className="mt-4 font-bold border-primary/20 text-primary transition-transform active:scale-95" variant="outline"><Link href="/donations"><ArrowLeft className="mr-2 h-4 w-4" /> Back To Registry</Link></Button>
            </main>
        );
    }

    const typeSplit = donation.typeSplit && donation.typeSplit.length > 0
      ? donation.typeSplit
      : (donation.type ? [{ category: donation.type, amount: donation.amount }] : []);

    const allocatedLinks = getAllocatedLinks(donation);
    const unallocatedBalance = getDonationUnallocatedAmount(donation);

    const handleDeallocateLink = async (link: DonationLink) => {
        if (!canUpdate || !donation) return;
        const cleanId = String(link.linkId || '').replace(/^(campaign|lead)_/, '');
        if (link.linkType !== 'campaign' && link.linkType !== 'lead') return;
        setIsSubmitting(true);
        try {
            const res = await deallocateDonationFromInitiativeAction(
                donation.id,
                cleanId,
                link.linkType,
                userProfile ? { id: userProfile.id, name: userProfile.name } : undefined
            );
            if (res.success) {
                toast({ title: 'Cause Deallocated', description: res.message, variant: 'success' });
            } else {
                toast({ title: 'Deallocation Failed', description: res.message, variant: 'destructive' });
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <main className="container mx-auto p-4 md:p-8 space-y-6 text-primary font-normal animate-fade-in-up">
            {isSubmitting && <BrandedLoader message="Securing Donation Changes..." />}
            <div className="flex items-center justify-between flex-wrap gap-4 mb-4">
                <Button variant="outline" asChild className="font-bold border-primary/20 text-primary transition-transform active:scale-95">
                    <Link href="/donations">
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back To Registry
                    </Link>
                </Button>
                <div className="flex gap-2">
                    {canUpdate && (
                        <Button 
                            onClick={() => setIsFormOpen(true)} 
                            disabled={!!existingPendingRequest}
                            className={cn(
                                "font-bold shadow-md active:scale-95 transition-transform",
                                existingPendingRequest ? "bg-muted text-muted-foreground" : "bg-primary hover:bg-primary/90 text-white"
                            )}
                        >
                            <Edit className="mr-2 h-4 w-4" /> 
                            {existingPendingRequest ? "Approval Pending" : "Edit Record"}
                        </Button>
                    )}
                    <Button 
                        variant="outline" 
                        onClick={handleSendWhatsAppReceipt} 
                        disabled={isSendingWhatsApp || !donation?.donorPhone}
                        className="font-bold border-primary/20 text-green-600 hover:bg-green-50 active:scale-95 transition-transform"
                    >
                        {isSendingWhatsApp ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <MessageSquare className="mr-2 h-4 w-4" />}
                        WhatsApp
                    </Button>
                    <Button variant="outline" onClick={handleShare} className="font-bold border-primary/20 text-primary active:scale-95 transition-transform">
                        <Share2 className="mr-2 h-4 w-4" /> Share
                    </Button>
                     <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline">
                                <Download className="mr-2 h-4 w-4" />
                                Download Receipt
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="rounded-[12px] border-primary/10 shadow-dropdown">
                            <DropdownMenuItem onClick={() => handleDownload('png')} className="font-normal text-primary">
                                <ImageIcon className="mr-2 h-4 w-4 opacity-60" />
                                Download PNG
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleDownload('pdf')} className="font-normal text-primary">
                                <FileText className="mr-2 h-4 w-4 opacity-60" />
                                Download PDF
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>

            <PendingUpdateWarning targetId={donationId} module="donations" />

            <div className="space-y-6">
                {!donation.donorId && (
                    <Alert className="bg-amber-50 border-amber-200 text-amber-800 animate-fade-in-down">
                        <AlertCircle className="h-4 w-4 text-amber-600" />
                        <AlertTitle className="font-bold">Donor Identity Required</AlertTitle>
                        <AlertDescription className="font-normal text-sm flex items-center justify-between gap-4 flex-wrap">
                            This Donation Is Currently Unlinked. Please Connect It To A Donor Profile.
                            <Button onClick={() => setIsResolverOpen(true)} variant="secondary" size="sm" className="font-bold bg-amber-600 text-white hover:bg-amber-700 active:scale-95 transition-transform shrink-0 shadow-sm">
                                <DatabaseZap className="mr-2 h-4 w-4"/> Link To Profile
                            </Button>
                        </AlertDescription>
                    </Alert>
                )}

                {donation.donorId && (
                    <div className="flex items-center gap-2 p-3 bg-green-50 border border-green-100 rounded-xl text-green-800 text-xs font-bold animate-fade-in-down">
                        <ShieldCheck className="h-4 w-4 text-green-600" />
                        Donor Identity Successfully Verified And Linked.
                    </div>
                )}

                <div ref={summaryRef} className="space-y-6">
            <Tabs defaultValue="summary" className="w-full">
                <TabsList className="bg-transparent border-b border-primary/10 rounded-none h-auto p-0 gap-8 mb-6">
                    <TabsTrigger value="summary" className="px-0 py-3 text-sm font-bold hover:bg-transparent hover:text-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:hover:bg-transparent data-[state=active]:hover:text-primary data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none shadow-none transition-all">Summary</TabsTrigger>
                    <TabsTrigger value="allocation" className="px-0 py-3 text-sm font-bold hover:bg-transparent hover:text-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:hover:bg-transparent data-[state=active]:hover:text-primary data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none shadow-none transition-all">Item Split</TabsTrigger>
                    <TabsTrigger value="audit" className="px-0 py-3 text-sm font-bold hover:bg-transparent hover:text-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:hover:bg-transparent data-[state=active]:hover:text-primary data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none shadow-none transition-all">Audit Trail</TabsTrigger>
                </TabsList>

                <TabsContent value="summary" className="mt-0 space-y-6 focus-visible:outline-none">
                    <div className="grid gap-6 grid-cols-1 lg:grid-cols-12">
                        <div className="lg:col-span-8 space-y-6">
                            <Card className="border-primary/10 shadow-sm bg-white overflow-hidden">
                                <CardHeader className="bg-primary/5 border-b">
                                    <CardTitle className="text-lg font-bold tracking-tight text-primary">Donation Summary</CardTitle>
                                </CardHeader>
                                <CardContent className="grid gap-6 sm:grid-cols-2 pt-6">
                                    <DetailItem label="Donation ID" value={donation.id} isMono />
                                    <DetailItem label="Case ID" value={donation.caseId || donation.linkSplit?.[0]?.caseId || 'N/A'} isMono />
                                    <DetailItem label="Total Amount" value={`₹${donation.amount.toFixed(2)}`} isMono />
                                    <DetailItem label="Donation Date" value={donation.donationDate} />
                                    <DetailItem label="Status" value={<Badge variant={donation.status === 'Verified' ? 'eligible' : donation.status === 'Canceled' ? 'given' : 'secondary'} className="font-bold">{donation.status}</Badge>} />
                                    <DetailItem label="Payment Method" value={
                                        <div className="flex items-center gap-2">
                                            <Badge variant="outline" className="font-bold border-primary/20 text-primary">{donation.donationType}</Badge>
                                            {(donation as any).onlineProvider && (
                                                <Badge variant="secondary" className="font-bold">{(donation as any).onlineProvider}</Badge>
                                            )}
                                        </div>
                                    } />
                                    <DetailItem label="Fund Categories" value={
                                        <div className="flex flex-wrap gap-1">
                                            {typeSplit.map((s: any) => (
                                                <Badge key={s.category} variant="secondary" className="text-[10px] font-bold">{s.category}</Badge>
                                            ))}
                                        </div>
                                    } />
                                </CardContent>
                            </Card>

                            {donation.transactions && donation.transactions.length > 0 && (
                                <Card className="border-primary/10 shadow-sm bg-white overflow-hidden">
                                    <CardHeader className="bg-primary/5 border-b"><CardTitle className="text-lg font-bold tracking-tight text-primary">Verified Transaction Logs</CardTitle></CardHeader>
                                    <CardContent className="pt-6 space-y-6">
                                        <div className="border border-border rounded-xl overflow-hidden shadow-inner">
                                            <ScrollArea className="w-full">
                                                <div className="min-w-[800px]">
                                                    <Table>
                                                        <TableHeader className="bg-muted/50">
                                                            <TableRow>
                                                                <TableHead className="font-semibold text-muted-foreground text-xs uppercase tracking-wider h-10">Transaction Value</TableHead>
                                                                <TableHead className="font-semibold text-muted-foreground text-xs uppercase tracking-wider h-10">Reference ID</TableHead>
                                                                <TableHead className="font-semibold text-muted-foreground text-xs uppercase tracking-wider h-10">Date Record</TableHead>
                                                                <TableHead className="font-semibold text-muted-foreground text-xs uppercase tracking-wider h-10">Sender UPI</TableHead>
                                                                <TableHead className="text-right font-semibold text-muted-foreground text-xs uppercase tracking-wider h-10 pr-6">Documents</TableHead>
                                                            </TableRow>
                                                        </TableHeader>
                                                        <TableBody>
                                                            {donation.transactions.map((tx: TransactionDetail) => (
                                                                <TableRow key={tx.id} className="hover:bg-muted/30 border-b border-border/50">
                                                                    <TableCell className="font-medium font-mono text-foreground text-sm">₹{tx.amount.toFixed(2)}</TableCell>
                                                                    <TableCell className="text-xs md:text-sm font-mono text-foreground font-medium">{tx.transactionId || 'N/A'}</TableCell>
                                                                    <TableCell className="text-xs md:text-sm font-normal text-muted-foreground">{tx.date || donation.donationDate}</TableCell>
                                                                    <TableCell className="text-xs md:text-sm font-mono text-muted-foreground">{tx.upiId || 'N/A'}</TableCell>
                                                                    <TableCell className="text-right pr-6">
                                                                        {tx.screenshotUrl ? (
                                                                            <Button variant="outline" size="sm" className="h-8 text-xs font-medium border-primary/30 text-primary active:scale-95 transition-transform" onClick={() => handleViewImage(tx.screenshotUrl!, 'Transaction Evidence')}>
                                                                                <ImageIcon className="mr-1.5 h-3.5 w-3.5"/> View Document
                                                                            </Button>
                                                                        ) : <span className="text-muted-foreground text-xs italic">No document attached</span>}
                                                                    </TableCell>
                                                                </TableRow>
                                                            ))}
                                                        </TableBody>
                                                    </Table>
                                                </div>
                                                <ScrollBar orientation="horizontal" />
                                            </ScrollArea>
                                        </div>

                                        {donation.transactions.some((tx: TransactionDetail) => tx.screenshotUrl) && (
                                            <div className="pt-2 space-y-3">
                                                <p className="text-xs font-semibold text-foreground uppercase tracking-wider flex items-center gap-2">
                                                    <ImageIcon className="h-4 w-4 text-primary" /> Uploaded Payment Evidence Artifact(s)
                                                </p>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                    {donation.transactions.filter((tx: TransactionDetail) => tx.screenshotUrl).map((tx: TransactionDetail, idx: number) => (
                                                        <div key={tx.id || idx} className="border border-border rounded-xl p-3 bg-muted/20 space-y-2">
                                                            <div className="flex justify-between items-center text-xs font-medium text-foreground">
                                                                <span>Artifact #{idx + 1} ({tx.transactionId || 'N/A'})</span>
                                                                <span className="font-mono text-primary font-medium">₹{Number(tx.amount || 0).toFixed(2)}</span>
                                                            </div>
                                                            <div className="flex flex-col items-center justify-center p-2 rounded-xl border border-border bg-card min-h-[200px] cursor-pointer hover:opacity-90 transition-opacity" onClick={() => handleViewImage(tx.screenshotUrl!, `Artifact #${idx + 1}`)}>
                                                                <img
                                                                    src={getImageSrc(tx.screenshotUrl!)}
                                                                    alt={`Transaction Screenshot ${idx + 1}`}
                                                                    className="max-h-72 w-auto max-w-full object-contain rounded-lg shadow-sm border border-border"
                                                                />
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </CardContent>
                                </Card>
                            )}

                            {(donation.comments || donation.suggestions) && (
                                <Card className="border-primary/10 shadow-sm bg-white overflow-hidden">
                                    <CardHeader className="bg-primary/5 border-b"><CardTitle className="text-lg font-bold tracking-tight text-primary">Team Notes & Remarks</CardTitle></CardHeader>
                                    <CardContent className="space-y-6 pt-6">
                                        {donation.comments && (
                                            <div className="space-y-1"><p className="text-[10px] font-bold text-muted-foreground capitalize tracking-widest">Donor Remarks</p><p className="text-sm font-normal bg-primary/[0.02] p-4 rounded-lg italic border border-primary/5 leading-relaxed">"{donation.comments}"</p></div>
                                        )}
                                        {donation.suggestions && (
                                            <div className="space-y-1"><p className="text-[10px] font-bold text-muted-foreground capitalize tracking-widest">Staff Suggestions</p><p className="text-sm font-normal bg-primary/[0.02] p-4 rounded-lg italic border border-primary/5 leading-relaxed">"{donation.suggestions}"</p></div>
                                        )}
                                    </CardContent>
                                </Card>
                            )}
                        </div>

                        <div className="lg:col-span-4 space-y-6">
                            <Card className="border-primary/10 shadow-sm bg-white overflow-hidden">
                                <CardHeader className="bg-primary/5 border-b"><CardTitle className="text-lg font-bold tracking-tight text-primary">Donor Info</CardTitle></CardHeader>
                                <CardContent className="space-y-4 pt-6">
                                    <DetailItem 
                                        label="Donor Profile" 
                                        value={donation.donorId ? (
                                            <Link href={`/donors/${donation.donorId}`} className="text-primary hover:underline flex items-center gap-2">
                                                {donation.donorName} <ShieldCheck className="h-3 w-3 text-green-600"/>
                                            </Link>
                                        ) : donation.donorName} 
                                    />
                                    <DetailItem label="Contact Details" value={donation.donorPhone} isMono />
                                    <DetailItem label="Received By" value={donation.receiverName} />
                                    {(donation as any).receiverUpiId && (
                                        <DetailItem label="Receiver UPI ID" value={(donation as any).receiverUpiId} isMono />
                                    )}
                                    {(donation as any).receiverBankDetails && (
                                        <DetailItem label="Receiver Bank Details" value={(donation as any).receiverBankDetails} />
                                    )}
                                    <DetailItem label="Referral Notes" value={donation.referral} />
                                </CardContent>
                            </Card>
                        </div>
                    </div>
                </TabsContent>

                <TabsContent value="allocation" className="mt-0 focus-visible:outline-none">
                    <Card className="border-primary/10 shadow-sm bg-white overflow-hidden">
                        <CardHeader className="bg-primary/5 border-b"><CardTitle className="text-lg font-bold tracking-tight text-primary">Allocation Details</CardTitle></CardHeader>
                        <CardContent className="grid gap-6 md:grid-cols-2 pt-6">
                            <div className="space-y-3">
                                <h3 className="text-[10px] font-bold text-muted-foreground capitalize tracking-widest">Category Distribution</h3>
                                <div className="border border-primary/5 rounded-xl overflow-hidden shadow-inner">
                                    <ScrollArea className="w-full">
                                        <Table>
                                            <TableHeader className="bg-primary/5">
                                                <TableRow><TableHead className="font-bold text-primary text-[9px] capitalize tracking-tighter">Category</TableHead><TableHead className="text-right font-bold text-primary text-[9px] capitalize tracking-tighter">Amount</TableHead></TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {typeSplit.map((s: { category: string, amount: number }) => (
                                                    <TableRow key={s.category} className="hover:bg-primary/[0.02] border-b border-primary/5"><TableCell className="font-medium text-xs">{s.category}</TableCell><TableCell className="text-right font-bold font-mono text-primary text-xs">₹{s.amount.toFixed(2)}</TableCell></TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                        <ScrollBar orientation="horizontal" />
                                    </ScrollArea>
                                </div>
                            </div>
                            <div className="space-y-3">
                                <h3 className="text-[10px] font-bold text-muted-foreground capitalize tracking-widest">Target Initiatives</h3>
                                <div className="border border-primary/5 rounded-xl overflow-hidden shadow-inner">
                                    <ScrollArea className="w-full">
                                        <Table>
                                            <TableHeader className="bg-primary/5">
                                                <TableRow><TableHead className="font-bold text-primary text-[9px] capitalize tracking-tighter">Target</TableHead><TableHead className="text-right font-bold text-primary text-[9px] capitalize tracking-tighter">Amount</TableHead></TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {allocatedLinks.map((link: DonationLink, idx: number) => {
                                                    const cleanId = String(link.linkId || '').replace(/^(campaign|lead)_/, '');
                                                    return (
                                                        <TableRow key={`${link.linkType}_${cleanId}_${idx}`} className="hover:bg-primary/[0.02] border-b border-primary/5">
                                                            <TableCell className="flex items-center gap-2 py-2">
                                                                {link.linkType === 'campaign' ? <FolderKanban className="h-3.5 w-3.5 text-primary/40" /> : <Lightbulb className="h-3.5 w-3.5 text-primary/40" />}
                                                                <div className="flex flex-col">
                                                                    <span className="font-bold text-xs truncate max-w-[180px]">{link.linkName}</span>
                                                                    {link.caseId && (
                                                                        <div className="flex items-center gap-2 text-[10px] font-mono text-emerald-700 font-bold">
                                                                            <span>Case ID: {link.caseId}</span>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </TableCell>
                                                            <TableCell className="text-right font-bold font-mono text-primary text-xs">
                                                                <div className="flex items-center justify-end gap-2">
                                                                    <span>₹{link.amount.toFixed(2)}</span>
                                                                    {canUpdate && (link.linkType === 'campaign' || link.linkType === 'lead') && (
                                                                        <Button
                                                                            type="button"
                                                                            variant="ghost"
                                                                            size="icon"
                                                                            title={`Deallocate from ${link.linkName}`}
                                                                            onClick={() => handleDeallocateLink(link)}
                                                                            className="h-6 w-6 text-amber-700 hover:bg-amber-50"
                                                                        >
                                                                            <Unlink className="h-3 w-3" />
                                                                        </Button>
                                                                    )}
                                                                </div>
                                                            </TableCell>
                                                        </TableRow>
                                                    );
                                                })}
                                                {unallocatedBalance > 0.01 && (
                                                    <TableRow className="bg-amber-50/40">
                                                        <TableCell className="text-amber-800 py-3 italic text-xs font-bold">
                                                            {allocatedLinks.length === 0 ? 'Unallocated General Funds' : 'Remaining Unallocated Pool'}
                                                        </TableCell>
                                                        <TableCell className="text-right font-bold font-mono text-amber-800 text-xs py-3">
                                                            ₹{unallocatedBalance.toFixed(2)}
                                                        </TableCell>
                                                    </TableRow>
                                                )}
                                            </TableBody>
                                        </Table>
                                        <ScrollBar orientation="horizontal" />
                                    </ScrollArea>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="audit" className="mt-0 focus-visible:outline-none">
                    <div className="max-w-4xl">
                        <AuditHistory targetId={donationId} module="donations" />
                    </div>
                </TabsContent>
            </Tabs>
                </div>
            </div>

            <ShareDialog open={isShareDialogOpen} onOpenChange={setIsShareDialogOpen} shareData={{ title: 'Contribution Certificate', text: getDonationShareText(donation), url: window.location.href }} />

            <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
                <DialogContent className="max-w-2xl h-[90vh] flex flex-col p-0 overflow-hidden rounded-[16px] border-primary/10">
                    <DialogHeader className="px-6 py-4 bg-primary/5 border-b shrink-0"><DialogTitle className="text-xl font-bold text-primary tracking-tight">Edit Donation Record</DialogTitle></DialogHeader>
                    <div className="flex-1 overflow-hidden relative">
                        <DonationForm donation={donation} onSubmit={handleFormSubmit} onCancel={() => setIsFormOpen(false)} campaigns={allCampaigns || []} leads={allLeads || []} defaultLinkId={'unlinked'} />
                    </div>
                </DialogContent>
            </Dialog>

            <Dialog open={isImageViewerOpen} onOpenChange={setIsImageViewerOpen}>
                <DialogContent className="max-w-4xl max-h-[95vh] flex flex-col p-0 rounded-[12px] border-primary/10 overflow-hidden shadow-2xl animate-fade-in-zoom">
                    <DialogHeader className="px-6 py-4 bg-primary/5 border-b">
                        <DialogTitle className="text-xl font-bold text-primary tracking-tight capitalize tracking-widest">{imageToView ? imageToView.title : 'Document Viewer'}</DialogTitle>
                    </DialogHeader>
                    <ScrollArea className="flex-1 bg-secondary/20">
                        <div className="relative min-h-[70vh] w-full flex items-center justify-center p-4">
                            {imageToView && (
                                <Image src={getImageSrc(imageToView.url)} alt="Evidence Document" fill sizes="100vw" className="object-contain transition-transform origin-center" style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }} unoptimized />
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
            <UnlinkedDonationResolver open={isResolverOpen} onOpenChange={setIsResolverOpen} initialDonationId={donationId} />
            
            {/* Hidden Printable Receipt Element for Clean PNG/PDF Download */}
            <div className="fixed top-[-9999px] left-[-9999px] pointer-events-none opacity-0 z-[-100] w-[850px]">
                <DonationReceipt 
                    ref={receiptRef} 
                    donation={donation} 
                    brandingSettings={brandingSettings || undefined} 
                    paymentSettings={paymentSettings || undefined} 
                />
            </div>
        </main>
    );
}
