'use client';

import { useState, useEffect } from 'react';
import { useSession } from '@/hooks/use-session';
import { useGuidance } from '@/hooks/use-guidance';
import { useFirestore } from '@/firebase/provider';
import { errorEmitter, FirestorePermissionError } from '@/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { 
    Card, 
    CardContent, 
    CardHeader, 
    CardTitle, 
    CardDescription,
    CardFooter
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { 
    Save, 
    X, 
    Edit, 
    Loader2, 
    Eye, 
    Monitor,
    BookOpen,
    ShieldAlert,
    ArrowLeft
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { cn, getNestedValue } from '@/lib/utils';
import { BrandedLoader } from '@/components/branded-loader';
import { SettingsSection } from '@/components/settings-section';
import Link from 'next/link';
import type { GuidanceData } from '@/lib/types';

export default function GuidanceSettingsPage() {
    const { userProfile, isLoading: isSessionLoading } = useSession();
    const { guidanceData, isLoading: isDataLoading, forceRefetch } = useGuidance();
    const firestore = useFirestore();
    const { toast } = useToast();

    const [isEditMode, setIsEditMode] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [localGuidance, setLocalGuidance] = useState<GuidanceData>({
        title: 'Help Guides & Official Schemes Directory',
        description: 'Explore verified government welfare schemes, application procedures, documentation checklists, and community assistance guides.',
        categories: [],
        isPublic: true
    });

    const canUpdate = userProfile?.role === 'Super Admin' || !!getNestedValue(userProfile, 'permissions.settings.guidance.update', userProfile?.role === 'Admin');

    useEffect(() => {
        if (guidanceData) {
            setLocalGuidance({
                title: guidanceData.title || 'Help Guides & Official Schemes Directory',
                description: guidanceData.description || 'Explore verified government welfare schemes, application procedures, documentation checklists, and community assistance guides.',
                categories: guidanceData.categories || [],
                isPublic: guidanceData.isPublic ?? true
            });
        }
    }, [guidanceData]);

    const handleSave = async () => {
        if (!firestore || !canUpdate || !localGuidance) return;
        setIsSubmitting(true);
        try {
            await setDoc(doc(firestore, 'settings', 'guidance'), localGuidance);
            toast({ title: 'Settings updated', variant: 'success' });
            setIsEditMode(false);
            forceRefetch();
        } catch (error: any) {
            errorEmitter.emit('permission-error', new FirestorePermissionError({ path: 'settings/guidance', operation: 'write', requestResourceData: localGuidance }));
        } finally {
            setIsSubmitting(false);
        }
    };

    if (isSessionLoading || isDataLoading) return <BrandedLoader />;

    if (!canUpdate && !isSessionLoading) {
        return (
            <div className="container mx-auto p-4 md:p-8">
                <Alert variant="destructive">
                    <ShieldAlert className="h-4 w-4" />
                    <AlertTitle className="font-bold">Access Denied</AlertTitle>
                    <AlertDescription className="font-normal text-primary/70">
                        Missing Permissions To Manage Guidance Configuration.
                    </AlertDescription>
                </Alert>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-fade-in-up">
            <div className="flex items-center justify-between">
                <div className="space-y-1">
                    <h2 className="text-2xl font-bold tracking-tight text-primary">Guidance Settings</h2>
                    <p className="text-sm text-muted-foreground font-normal">Configure global visibility, branding, and default descriptions for the Help & Guidance module.</p>
                </div>
                {!isEditMode ? (
                    <Button onClick={() => setIsEditMode(true)} className="font-bold shadow-md transition-transform active:scale-95">
                        <Edit className="mr-2 h-4 w-4" /> Edit Config
                    </Button>
                ) : (
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={() => setIsEditMode(false)} className="font-bold border-primary/20 text-primary transition-transform active:scale-95"><X className="mr-2 h-4 w-4" /> Cancel</Button>
                        <Button onClick={handleSave} disabled={isSubmitting} className="font-bold shadow-md bg-primary text-white">
                            {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Save className="mr-2 h-4 w-4"/>} 
                            Save Config
                        </Button>
                    </div>
                )}
            </div>

            <div className="space-y-6">
                {/* Section 1: Module Visibility */}
                <SettingsSection
                    title="Module Visibility & Access Control"
                    description="Control public visibility and preview the live public guidance directory."
                    icon={Monitor}
                    defaultOpen={false}
                >
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between rounded-xl border p-4 bg-muted/5 gap-4 transition-all hover:border-primary/20">
                        <div className="space-y-1 flex-1">
                            <h3 className="font-bold text-primary text-sm tracking-tight">Public Directory Availability</h3>
                            <p className="text-xs text-muted-foreground font-normal">When enabled, the guidance directory will be accessible to anonymous public visitors.</p>
                            <Button variant="link" size="sm" asChild className="p-0 h-auto font-bold text-primary mt-2">
                                <Link href="/info/guidance" target="_blank"><Eye className="mr-2 h-4 w-4" /> Preview public page</Link>
                            </Button>
                        </div>
                        <div className="flex items-center space-x-2">
                            <Label htmlFor="guidance-public-toggle" className="font-bold text-xs opacity-60">Public Access</Label>
                            <Switch 
                                id="guidance-public-toggle" 
                                checked={localGuidance.isPublic ?? true} 
                                onCheckedChange={(val) => setLocalGuidance({...localGuidance, isPublic: val})} 
                                disabled={!isEditMode || isSubmitting} 
                            />
                        </div>
                    </div>
                </SettingsSection>

                {/* Section 2: Directory Branding & Content */}
                <SettingsSection
                    title="Directory Branding & Content"
                    description="Set page headline, introductory text, and navigate to the admin guidance management hub."
                    icon={BookOpen}
                    defaultOpen={false}
                >
                    <div className="space-y-6">
                        <div className="space-y-2">
                            <Label className="font-bold text-xs text-muted-foreground tracking-tighter capitalize">Page Headline</Label>
                            <Input 
                                value={localGuidance.title} 
                                onChange={(e) => setLocalGuidance({...localGuidance, title: e.target.value})} 
                                disabled={!isEditMode}
                                className="font-bold text-primary h-10"
                                placeholder="Help Guides & Official Schemes Directory"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label className="font-bold text-xs text-muted-foreground tracking-tighter capitalize">Directory Description</Label>
                            <Textarea 
                                rows={4} 
                                value={localGuidance.description} 
                                onChange={(e) => setLocalGuidance({...localGuidance, description: e.target.value})} 
                                disabled={!isEditMode}
                                className="font-normal text-sm leading-relaxed"
                                placeholder="Brief introduction for visitors..."
                            />
                        </div>
                        <div className="pt-4 border-t flex justify-between items-center">
                            <p className="text-[10px] font-bold text-muted-foreground capitalize tracking-widest">Operation Workspace:</p>
                            <Button variant="ghost" size="sm" asChild className="font-bold text-primary hover:bg-primary/5">
                                <Link href="/guidance" className="flex items-center">Go To Guidance Hub <ArrowLeft className="ml-2 h-3 w-3 rotate-180" /></Link>
                            </Button>
                        </div>
                    </div>
                </SettingsSection>
            </div>
        </div>
    );
}
