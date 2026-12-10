'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';

import { 
    Search, 
    ArrowRight, 
    ArrowLeft, 
    Home, 
    ChevronRight, 
    ChevronDown,
    Calendar, 
    Info, 
    ExternalLink,
    Compass,
    Navigation2,
    LayoutGrid,
    Clock,
    Sparkles,
    Database,
    Zap,
    Table2,
    ShieldCheck,
    FileCode2,
    CheckCircle2,
    BookOpen,
    Copy,
    Check,
    Loader2,
    ChevronsDownUp,
    ChevronsUpDown
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { useSession } from '@/hooks/use-session';
import { BrandedLoader } from '@/components/branded-loader';
import { AlertCircle } from 'lucide-react';
import registryData from '@/lib/registry-index.json';
import versionData from '@/lib/version.json';
import { cn } from '@/lib/utils';
import { readRegistryDocAction } from './actions';
import { MarkdownDocViewer } from '@/components/markdown-doc-viewer';
import { useToast } from '@/hooks/use-toast';

// Purpose: Administrative Registry Index and Navigational Map

interface DocEntry {
    name: string;
    path: string;
    updatedAt?: string;
    kind: 'guide' | 'spec';
}

export default function RegistryIndexPage() {
    const { userProfile, isLoading: isSessionLoading } = useSession();
    const { toast } = useToast();
    const [isMounted, setIsMounted] = useState(false);

    useEffect(() => {
        setIsMounted(true);
    }, []);
    const [searchQuery, setSearchQuery] = useState('');

    // Collapsible states for main heading and sections + page sub-content
    const [isHeroExpanded, setIsHeroExpanded] = useState(true);
    const [openSections, setOpenSections] = useState<{ arch: boolean; pages: boolean; guides: boolean }>({
        arch: true,
        pages: true,
        guides: true,
    });
    const [openPageDetails, setOpenPageDetails] = useState<Record<string | number, boolean>>({});

    // Doc Mode state
    const [activeDoc, setActiveDoc] = useState<DocEntry | null>(null);
    const [docContent, setDocContent] = useState<string>('');
    const [docError, setDocError] = useState<string | null>(null);
    const [isDocLoading, setIsDocLoading] = useState(false);
    const [docViewMode, setDocViewMode] = useState<'formatted' | 'raw'>('formatted');
    const [isCopied, setIsCopied] = useState(false);
    
    const pages = (registryData.pages || []) as any[];
    const docs = registryData.docs || { releases: [], userGuides: [], architecture: [] };

    const filteredPages = pages.filter(page => 
        page.route.toLowerCase().includes(searchQuery.toLowerCase()) ||
        page.purpose.toLowerCase().includes(searchQuery.toLowerCase()) ||
        page.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (page.collections && page.collections.some((c: string) => c.toLowerCase().includes(searchQuery.toLowerCase()))) ||
        (page.fields && page.fields.some((f: string) => f.toLowerCase().includes(searchQuery.toLowerCase())))
    );

    const roleGuidesList: { name: string; title: string; audience: string; path: string }[] = [
        { name: 'role-donor.md', title: 'Donor Simple User Guide', audience: 'Donor Pages Only', path: 'docs/user-guides/role-donor.md' },
        { name: 'role-beneficiary.md', title: 'Beneficiary Simple User Guide', audience: 'Beneficiary Pages Only', path: 'docs/user-guides/role-beneficiary.md' },
        { name: 'role-normal-user.md', title: 'Normal User Guide (By Privileges)', audience: 'Role & Permission Filtered', path: 'docs/user-guides/role-normal-user.md' },
        { name: 'role-admin.md', title: 'Normal Admin Guide', audience: 'Core Operations + Optional Settings', path: 'docs/user-guides/role-admin.md' },
        { name: 'role-super-admin.md', title: 'Super Admin Complete Guide', audience: 'Unrestricted System Control', path: 'docs/user-guides/role-super-admin.md' },
    ];

    const filteredGuides = docs.userGuides.filter(doc => 
        !doc.name.startsWith('role-') &&
        doc.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const filteredArch = docs.architecture.filter(doc => 
        doc.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const allDocEntries: DocEntry[] = useMemo(() => [
        ...docs.architecture.map((d: any) => ({ ...d, kind: 'spec' as const })),
        ...docs.userGuides.map((d: any) => ({ ...d, kind: 'guide' as const })),
    ], [docs]);

    const handleOpenDoc = async (entry: DocEntry) => {
        setActiveDoc(entry);
        setIsDocLoading(true);
        setDocError(null);
        setDocContent('');
        setDocViewMode('formatted');
        try {
            const res = await readRegistryDocAction(entry.path);
            if (res.success && typeof res.content === 'string') {
                setDocContent(res.content);
            } else {
                setDocError(res.error || 'Unable to load document.');
            }
        } catch (err: any) {
            setDocError(err?.message || 'Unable to load document.');
        } finally {
            setIsDocLoading(false);
        }
    };

    const handleCopyDoc = async () => {
        if (!docContent) return;
        try {
            await navigator.clipboard.writeText(docContent);
            setIsCopied(true);
            toast({ title: 'Copied', description: 'Document markdown copied to clipboard.' });
            setTimeout(() => setIsCopied(false), 1800);
        } catch {
            toast({ title: 'Copy Failed', description: 'Clipboard permission unavailable.', variant: 'destructive' });
        }
    };

    const isPageDetailOpen = (pageId: string | number) => {
        if (pageId in openPageDetails) return openPageDetails[pageId];
        return true;
    };

    const toggleAllExpanded = (expand: boolean) => {
        setIsHeroExpanded(expand);
        setOpenSections({ arch: expand, pages: expand, guides: expand });
        const nextDetails: Record<string | number, boolean> = {};
        pages.forEach((p) => {
            nextDetails[p.id] = expand;
        });
        setOpenPageDetails(nextDetails);
    };

    const findMatchingGuide = (route: string): DocEntry | null => {
        const cleanSlug = route === '/' ? 'home' : route.replace(/^\/+/, '').replace(/\//g, '-');
        const matched = docs.userGuides.find((g: any) => g.name.replace(/\.md$/i, '') === cleanSlug);
        return matched ? { ...matched, kind: 'guide' } : null;
    };

    const activeDocIndex = activeDoc ? allDocEntries.findIndex(d => d.path === activeDoc.path) : -1;
    const internalRouteMatch = docContent.match(/\*\*Internal Route:\*\*\s*`([^`]+)`/);
    const docInternalRoute = internalRouteMatch?.[1];

    if (isSessionLoading) return <BrandedLoader />;

    if (userProfile?.role !== 'Admin' && userProfile?.role !== 'Super Admin') {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50 p-6 text-center">
                <div className="p-4 bg-red-50 rounded-full mb-6">
                    <AlertCircle className="h-16 w-16 text-destructive" />
                </div>
                <h1 className="text-3xl font-black text-primary tracking-tight">Access Restricted</h1>
                <p className="text-slate-500 font-bold max-w-md mt-2">
                    This Website Page List is for Admin use only.
                </p>
                <Link href="/" className="mt-8">
                    <Button className="h-12 px-8 rounded-xl font-bold">Return to Home</Button>
                </Link>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#f8fafc] p-6 md:p-12 font-sans selection:bg-emerald-100">
            <div className="max-w-7xl mx-auto space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-1000">
                
                {/* Collapsible Main Heading Section */}
                <Collapsible open={isHeroExpanded} onOpenChange={setIsHeroExpanded}>
                    <div className="relative overflow-hidden bg-white p-6 sm:p-10 rounded-[2.5rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100">
                        <div className="absolute top-0 right-0 p-8 opacity-5 select-none pointer-events-none">
                            <Navigation2 className="h-48 w-48 text-emerald-600 rotate-12" />
                        </div>
                        
                        <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                            <div className="flex items-center gap-4 flex-1 min-w-0">
                                <div className="p-3 bg-emerald-600 rounded-2xl shadow-lg shadow-emerald-200 shrink-0">
                                    <Compass className="h-8 w-8 text-white" />
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-3 flex-wrap">
                                        <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900">Site Map</h1>
                                        <CollapsibleTrigger asChild>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="h-8 px-3 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100"
                                            >
                                                {isHeroExpanded ? (
                                                    <><ChevronDown className="h-4 w-4 mr-1" /> Collapse Heading</>
                                                ) : (
                                                    <><ChevronRight className="h-4 w-4 mr-1" /> Expand Heading</>
                                                )}
                                            </Button>
                                        </CollapsibleTrigger>
                                    </div>
                                    <div className="flex items-center gap-2 mt-1">
                                        <Badge variant="secondary" className="bg-emerald-50 text-emerald-700 border-emerald-100 text-[10px] font-black">Live List</Badge>
                                        <span className="text-slate-400 text-xs font-normal">• All Pages & Help Guides</span>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="flex flex-wrap gap-3 w-full md:w-auto">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-11 px-4 rounded-xl border-slate-200 hover:bg-slate-50 font-bold text-slate-700 text-xs"
                                    onClick={() => toggleAllExpanded(true)}
                                >
                                    <ChevronsUpDown className="h-4 w-4 mr-1.5 text-emerald-600" /> Expand All
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-11 px-4 rounded-xl border-slate-200 hover:bg-slate-50 font-bold text-slate-700 text-xs"
                                    onClick={() => toggleAllExpanded(false)}
                                >
                                    <ChevronsDownUp className="h-4 w-4 mr-1.5 text-slate-500" /> Collapse All
                                </Button>
                                <Link href="/">
                                    <Button variant="outline" className="h-11 px-5 rounded-xl border-slate-200 hover:bg-slate-50 font-bold text-slate-700 text-xs">
                                        <Home className="h-4 w-4 mr-2" /> Home
                                    </Button>
                                </Link>
                                <Button 
                                    variant="default" 
                                    className="h-11 px-5 rounded-xl bg-slate-900 hover:bg-emerald-600 shadow-md transition-all duration-300 font-bold text-xs"
                                    onClick={() => window.history.back()}
                                >
                                    <ArrowLeft className="h-4 w-4 mr-2" /> Return Back
                                </Button>
                            </div>
                        </div>

                        <CollapsibleContent>
                            <div className="relative z-10 mt-6 pt-6 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                <p className="text-slate-500 font-medium max-w-2xl text-base sm:text-lg leading-relaxed">
                                    A full list of all pages, tools, and guides available on the BaitulMal 2026v1 website.
                                </p>
                                <div className="flex items-center gap-3 text-xs font-bold text-slate-500">
                                    <Badge variant="outline" className="rounded-lg border-slate-200 px-3 py-1 bg-slate-50">
                                        {pages.length} Routes
                                    </Badge>
                                    <Badge variant="outline" className="rounded-lg border-slate-200 px-3 py-1 bg-slate-50">
                                        {docs.userGuides.length} User Guides
                                    </Badge>
                                    <Badge variant="outline" className="rounded-lg border-slate-200 px-3 py-1 bg-slate-50">
                                        {docs.architecture.length} Specs
                                    </Badge>
                                </div>
                            </div>
                        </CollapsibleContent>
                    </div>
                </Collapsible>

                {/* Dashboard Stats & Search */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                    {/* Search Bar */}
                    <div className="lg:col-span-8 relative group">
                        <div className="absolute -inset-1 bg-gradient-to-r from-emerald-500 to-sky-500 rounded-[2rem] blur opacity-10 group-hover:opacity-20 transition duration-1000 group-hover:duration-200"></div>
                        <div className="relative bg-white rounded-[1.8rem] shadow-sm border border-slate-100 flex items-center p-2 h-20">
                            <Search className="ml-6 h-6 w-6 text-slate-400 group-focus-within:text-emerald-500 transition-colors" />
                            <Input 
                                placeholder="Search by route, collection, field, or purpose..." 
                                className="border-none focus-visible:ring-0 text-xl font-medium placeholder:text-slate-300 h-full px-6"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                            <div className="hidden md:flex gap-2 mr-4">
                                <Badge className="bg-slate-50 text-slate-400 border-none font-bold">⌘ K</Badge>
                            </div>
                        </div>
                    </div>

                    {/* Stats Panel */}
                    <div className="lg:col-span-4 grid grid-cols-2 gap-4">
                        <Card className="rounded-[1.8rem] border-none shadow-sm bg-white p-6 flex flex-col justify-between hover:shadow-md transition-shadow">
                            <div className="p-2 bg-emerald-50 rounded-xl w-fit mb-4">
                                <FileCode2 className="h-6 w-6 text-emerald-600" />
                            </div>
                            <div>
                                <p className="text-[10px] font-black text-slate-400 tracking-widest mb-1">Endpoints</p>
                                <p className="text-3xl font-black text-slate-900 leading-none">{pages.length}</p>
                            </div>
                        </Card>
                        <Card className="rounded-[1.8rem] border-none shadow-sm bg-white p-6 flex flex-col justify-between hover:shadow-md transition-shadow">
                            <div className="p-2 bg-sky-50 rounded-xl w-fit mb-4">
                                <CheckCircle2 className="h-6 w-6 text-sky-600" />
                            </div>
                            <div>
                                <p className="text-[10px] font-black text-slate-400 tracking-widest mb-1">Guides</p>
                                <p className="text-3xl font-black text-slate-900 leading-none">{docs.userGuides.length}</p>
                            </div>
                        </Card>
                    </div>
                </div>

                {/* Collapsible Architecture Insights Section */}
                <Collapsible
                    open={openSections.arch}
                    onOpenChange={(open) => setOpenSections(prev => ({ ...prev, arch: open }))}
                    className="space-y-6"
                >
                    <CollapsibleTrigger asChild>
                        <button
                            type="button"
                            className="w-full flex items-center justify-between p-4 sm:px-6 rounded-2xl bg-white border border-slate-100 shadow-sm hover:border-sky-200 transition-all text-left group"
                        >
                            <div className="flex items-center gap-4">
                                <div className="h-8 w-1.5 bg-sky-500 rounded-full" />
                                <h2 className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight group-hover:text-sky-700 transition-colors">🏗️ System Info & Data Maps</h2>
                                <Badge variant="secondary" className="bg-sky-50 text-sky-700 border-sky-100 font-bold">
                                    {filteredArch.length}
                                </Badge>
                            </div>
                            <div className="flex items-center gap-3">
                                <Badge variant="outline" className="hidden sm:inline-flex rounded-full border-sky-100 bg-sky-50 text-sky-700 font-bold px-4">Core Infrastructure</Badge>
                                <div className="p-2 rounded-xl bg-slate-50 text-slate-600 group-hover:bg-sky-50 group-hover:text-sky-700 transition-colors">
                                    {openSections.arch ? <ChevronDown className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
                                </div>
                            </div>
                        </button>
                    </CollapsibleTrigger>

                    <CollapsibleContent>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 pt-2">
                            {filteredArch.map((doc, idx) => (
                                <Card
                                    key={idx}
                                    onClick={() => handleOpenDoc({ ...doc, kind: 'spec' })}
                                    className="group cursor-pointer rounded-[2rem] border-none shadow-sm bg-white hover:bg-sky-50/50 transition-all duration-500 border-l-8 border-sky-500 hover:shadow-xl hover:-translate-y-1"
                                >
                                    <CardContent className="p-8 flex flex-col h-full">
                                        <div className="flex justify-between items-start mb-6">
                                            <div className="p-3 bg-sky-50 rounded-2xl group-hover:bg-white transition-colors">
                                                <Database className="h-6 w-6 text-sky-600" />
                                            </div>
                                            <div className="text-right">
                                                <p className="text-[10px] font-black text-slate-400 tracking-widest">Type</p>
                                                <p className="text-xs font-bold text-sky-600">Technical Spec</p>
                                            </div>
                                        </div>
                                        <div className="flex-1 space-y-2">
                                            <h3 className="text-xl font-black text-slate-900 group-hover:text-sky-700 transition-colors">{doc.name}</h3>
                                            <p className="text-sm font-normal text-slate-500 leading-relaxed">Details about how our system handles data and records.</p>
                                        </div>
                                        <div className="mt-8 pt-6 border-t border-slate-100 flex items-center justify-between">
                                            <span className="text-[10px] font-normal text-slate-400">v{versionData.version}</span>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="rounded-full text-sky-600 font-bold hover:bg-sky-100"
                                                onClick={(e) => { e.stopPropagation(); handleOpenDoc({ ...doc, kind: 'spec' }); }}
                                            >
                                                Open Spec <BookOpen className="ml-2 h-3.5 w-3.5" />
                                            </Button>
                                        </div>
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    </CollapsibleContent>
                </Collapsible>

                {/* Collapsible Main Application Registry Section */}
                <Collapsible
                    open={openSections.pages}
                    onOpenChange={(open) => setOpenSections(prev => ({ ...prev, pages: open }))}
                    className="space-y-6"
                >
                    <CollapsibleTrigger asChild>
                        <button
                            type="button"
                            className="w-full flex items-center justify-between p-4 sm:px-6 rounded-2xl bg-white border border-slate-100 shadow-sm hover:border-emerald-200 transition-all text-left group"
                        >
                            <div className="flex items-center gap-4">
                                <div className="h-8 w-1.5 bg-emerald-500 rounded-full" />
                                <h2 className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight group-hover:text-emerald-700 transition-colors">📱 All Website Pages</h2>
                                <Badge variant="secondary" className="bg-emerald-50 text-emerald-700 border-emerald-100 font-bold">
                                    {filteredPages.length}
                                </Badge>
                            </div>
                            <div className="flex items-center gap-3">
                                <Badge variant="outline" className="hidden sm:inline-flex rounded-full border-emerald-100 bg-emerald-50 text-emerald-700 font-bold px-4">Interactive Registry</Badge>
                                <div className="p-2 rounded-xl bg-slate-50 text-slate-600 group-hover:bg-emerald-50 group-hover:text-emerald-700 transition-colors">
                                    {openSections.pages ? <ChevronDown className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
                                </div>
                            </div>
                        </button>
                    </CollapsibleTrigger>

                    <CollapsibleContent>
                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 pt-2">
                            {filteredPages.map((page) => {
                                const detailOpen = isPageDetailOpen(page.id);
                                const matchingGuide = findMatchingGuide(page.route);
                                return (
                                    <Card key={page.id} className="group p-0 rounded-[2.5rem] border border-slate-100 shadow-[0_4px_20px_rgb(0,0,0,0.02)] hover:shadow-[0_20px_50px_rgb(0,0,0,0.06)] transition-all duration-500 bg-white overflow-hidden flex flex-col">
                                        {/* Page Card Header + Toggle for Sub-Content */}
                                        <div className="bg-slate-50/80 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100">
                                            <div className="space-y-1.5 min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <Badge className="rounded-lg bg-slate-900 text-white font-black text-[10px] px-2.5 py-0.5">
                                                        MOD-00{page.id}
                                                    </Badge>
                                                    <Badge variant="outline" className="rounded-lg text-[11px] font-bold border-slate-200 text-slate-500 bg-white">
                                                        {page.route}
                                                    </Badge>
                                                </div>
                                                <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-tight group-hover:text-emerald-700 transition-colors">
                                                    {page.name}
                                                </h3>
                                                <p className="text-[11px] font-medium text-slate-400 tracking-wider">{page.purpose}</p>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                                                {matchingGuide && (
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="h-9 px-3 rounded-xl border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100 font-bold text-xs"
                                                        onClick={() => handleOpenDoc(matchingGuide)}
                                                    >
                                                        <BookOpen className="h-3.5 w-3.5 mr-1.5" /> Read Guide
                                                    </Button>
                                                )}
                                                {!page.route.includes('[') && (
                                                    <Link href={page.route}>
                                                        <Button size="sm" className="h-9 px-3.5 rounded-xl bg-white border border-slate-200 text-slate-900 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 font-bold text-xs shadow-sm">
                                                            Live View <ExternalLink className="ml-1.5 h-3 w-3" />
                                                        </Button>
                                                    </Link>
                                                )}
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-9 px-3 rounded-xl text-slate-600 hover:bg-white font-bold text-xs border border-slate-200/80"
                                                    onClick={() => setOpenPageDetails(prev => ({ ...prev, [page.id]: !detailOpen }))}
                                                >
                                                    {detailOpen ? <><ChevronDown className="h-4 w-4 mr-1" /> Collapse</> : <><ChevronRight className="h-4 w-4 mr-1" /> Expand</>}
                                                </Button>
                                            </div>
                                        </div>

                                        {/* Collapsible Sub-Content */}
                                        <Collapsible
                                            open={detailOpen}
                                            onOpenChange={(open) => setOpenPageDetails(prev => ({ ...prev, [page.id]: open }))}
                                        >
                                            <CollapsibleContent>
                                                <div className="p-6 sm:p-8 space-y-6">
                                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                                                        <div className="flex items-center gap-2">
                                                            <Clock className="h-3.5 w-3.5" />
                                                            <span>Last Sync: {isMounted ? new Date(page.updatedAt).toLocaleDateString() : '2026-05-01'}</span>
                                                        </div>
                                                        <div className="flex gap-2">
                                                            {page.prev && !page.prev.includes('[') && (
                                                                <Link href={page.prev}>
                                                                    <Button variant="ghost" size="sm" className="h-7 px-2.5 rounded-lg text-xs font-bold text-slate-500 hover:text-emerald-600 hover:bg-emerald-50">
                                                                        <ArrowLeft className="mr-1 h-3 w-3" /> Prev
                                                                    </Button>
                                                                </Link>
                                                            )}
                                                            {page.next && !page.next.includes('[') && (
                                                                <Link href={page.next}>
                                                                    <Button variant="ghost" size="sm" className="h-7 px-2.5 rounded-lg text-xs font-bold text-slate-500 hover:text-emerald-600 hover:bg-emerald-50">
                                                                        Next <ArrowRight className="ml-1 h-3 w-3" />
                                                                    </Button>
                                                                </Link>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <Separator className="bg-slate-100" />

                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                                        <div className="space-y-3">
                                                            <div className="flex items-center gap-2 text-emerald-600">
                                                                <Database className="h-4 w-4" />
                                                                <h4 className="text-[10px] font-black tracking-wider">Firestore Collections</h4>
                                                            </div>
                                                            <div className="flex flex-wrap gap-1.5">
                                                                {page.collections && page.collections.length > 0 ? (
                                                                    page.collections.map((c: string) => (
                                                                        <Badge key={c} variant="secondary" className="bg-slate-50 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded-md border-none">
                                                                            {c}
                                                                        </Badge>
                                                                    ))
                                                                ) : (
                                                                    <span className="text-[11px] italic text-slate-400">No direct collections</span>
                                                                )}
                                                            </div>
                                                        </div>

                                                        <div className="space-y-3">
                                                            <div className="flex items-center gap-2 text-sky-600">
                                                                <Table2 className="h-4 w-4" />
                                                                <h4 className="text-[10px] font-black tracking-wider">Mapped Fields</h4>
                                                            </div>
                                                            <ScrollArea className="h-24 pr-4">
                                                                <div className="flex flex-wrap gap-1.5">
                                                                    {page.fields && page.fields.length > 0 ? (
                                                                        page.fields.map((f: string) => (
                                                                            <Badge key={f} variant="outline" className="text-[11px] font-bold text-slate-500 border-slate-200 rounded-md">
                                                                                {f}
                                                                            </Badge>
                                                                        ))
                                                                    ) : (
                                                                        <span className="text-[11px] italic text-slate-400">No distinct UI fields</span>
                                                                    )}
                                                                </div>
                                                            </ScrollArea>
                                                        </div>
                                                    </div>

                                                    <div className="pt-1">
                                                        <div className="flex items-center gap-2 text-amber-600 mb-3">
                                                            <Zap className="h-4 w-4" />
                                                            <h4 className="text-[10px] font-black tracking-wider">Available Interactions</h4>
                                                        </div>
                                                        <div className="flex flex-wrap gap-2">
                                                            {page.actions && page.actions.length > 0 ? (
                                                                page.actions.map((a: string) => (
                                                                    <div key={a} className="flex items-center gap-2 bg-slate-50 border border-slate-100 rounded-xl px-3 py-1.5 group/action hover:bg-amber-50 hover:border-amber-100 transition-all duration-300">
                                                                        <div className="h-1.5 w-1.5 rounded-full bg-slate-300 group-hover/action:bg-amber-400 transition-colors" />
                                                                        <span className="text-[10px] font-black text-slate-600 group-hover/action:text-amber-700">{a}</span>
                                                                    </div>
                                                                ))
                                                            ) : (
                                                                <span className="text-[11px] italic text-slate-400">Standard view-only module</span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </CollapsibleContent>
                                        </Collapsible>
                                    </Card>
                                );
                            })}
                        </div>
                    </CollapsibleContent>
                </Collapsible>

                {/* Collapsible Guides Grid */}
                <Collapsible
                    open={openSections.guides}
                    onOpenChange={(open) => setOpenSections(prev => ({ ...prev, guides: open }))}
                    className="space-y-6 pt-4"
                >
                    <CollapsibleTrigger asChild>
                        <button
                            type="button"
                            className="w-full flex items-center justify-between p-4 sm:px-6 rounded-2xl bg-white border border-slate-100 shadow-sm hover:border-amber-200 transition-all text-left group"
                        >
                            <div className="flex items-center gap-4">
                                <div className="h-8 w-1.5 bg-amber-500 rounded-full" />
                                <h2 className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight group-hover:text-amber-700 transition-colors">📘 Operational User Guides</h2>
                                <Badge variant="secondary" className="bg-amber-50 text-amber-700 border-amber-100 font-bold">
                                    {filteredGuides.length}
                                </Badge>
                            </div>
                            <div className="flex items-center gap-3">
                                <Badge variant="outline" className="hidden sm:inline-flex rounded-full border-amber-100 bg-amber-50 text-amber-700 font-bold px-4">Documentation Engine v1.1</Badge>
                                <div className="p-2 rounded-xl bg-slate-50 text-slate-600 group-hover:bg-amber-50 group-hover:text-amber-700 transition-colors">
                                    {openSections.guides ? <ChevronDown className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
                                </div>
                            </div>
                        </button>
                    </CollapsibleTrigger>

                    <CollapsibleContent>
                        <div className="mb-6 pt-2">
                            <div className="flex items-center gap-2 mb-3">
                                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                                <h3 className="text-sm font-black text-slate-800 tracking-tight">Role-Based Simple User Guides</h3>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                                {roleGuidesList.map((rg) => (
                                    <button
                                        key={rg.path}
                                        type="button"
                                        onClick={() => handleOpenDoc({ name: rg.name, path: rg.path, kind: 'guide' })}
                                        className="text-left p-5 rounded-2xl bg-gradient-to-br from-emerald-50/80 to-white border border-emerald-200/70 hover:border-emerald-400 hover:shadow-lg transition-all cursor-pointer group"
                                    >
                                        <span className="inline-block text-[10px] font-black text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-md mb-2">
                                            {rg.audience}
                                        </span>
                                        <h4 className="text-sm font-black text-slate-900 group-hover:text-emerald-700 transition-colors">
                                            {rg.title}
                                        </h4>
                                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 mt-3">
                                            Open Simple Guide <ExternalLink className="h-3 w-3" />
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-2">
                            {filteredGuides.map((guide, idx) => (
                                <button
                                    key={idx}
                                    type="button"
                                    onClick={() => handleOpenDoc({ ...guide, kind: 'guide' })}
                                    className="text-left relative group overflow-hidden p-6 rounded-[1.8rem] bg-white border border-slate-100 hover:border-amber-300 transition-all duration-300 cursor-pointer hover:shadow-xl hover:-translate-y-1 focus:outline-none focus:ring-2 focus:ring-amber-400"
                                >
                                    <div className="absolute -top-4 -right-4 h-16 w-16 bg-amber-50 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                                    <div className="relative z-10 space-y-4">
                                        <div className="flex justify-between items-start">
                                            <div className="p-3 bg-amber-50 rounded-2xl group-hover:bg-amber-100 transition-colors">
                                                <BookOpen className="h-5 w-5 text-amber-600" />
                                            </div>
                                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400 group-hover:text-amber-600 transition-colors">
                                                Doc Mode <ExternalLink className="h-3.5 w-3.5" />
                                            </span>
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-black text-slate-400 tracking-[0.2em] mb-1">User Guide</p>
                                            <h4 className="text-sm font-black text-slate-800 group-hover:text-amber-700 transition-colors line-clamp-1">
                                                {guide.name.replace(/\.md$/i, '')}
                                            </h4>
                                            <p className="text-[10px] text-slate-400 font-mono truncate mt-1">{guide.name}</p>
                                        </div>
                                    </div>
                                </button>
                            ))}
                        </div>
                    </CollapsibleContent>
                </Collapsible>

                {/* Doc Mode Reader Dialog */}
                <Dialog open={!!activeDoc} onOpenChange={(open) => { if (!open) setActiveDoc(null); }}>
                    <DialogContent className="w-[95vw] sm:max-w-4xl h-[90vh] max-h-[90vh] flex flex-col p-0 overflow-hidden rounded-[28px] border-slate-200 shadow-2xl gap-0 bg-white">
                        <DialogHeader className="px-6 py-5 bg-slate-50 border-b border-slate-100 shrink-0">
                            <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className={cn(
                                        "p-2.5 rounded-xl shrink-0",
                                        activeDoc?.kind === 'spec' ? "bg-sky-100 text-sky-700" : "bg-amber-100 text-amber-700"
                                    )}>
                                        {activeDoc?.kind === 'spec' ? <Database className="h-5 w-5" /> : <BookOpen className="h-5 w-5" />}
                                    </div>
                                    <div className="min-w-0">
                                        <DialogTitle className="text-xl font-black text-slate-900 tracking-tight truncate">
                                            {activeDoc?.name.replace(/\.md$/i, '')}
                                        </DialogTitle>
                                        <DialogDescription className="text-xs font-mono text-slate-500 truncate mt-0.5">
                                            {activeDoc?.path}
                                        </DialogDescription>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 flex-wrap">
                                    <div className="flex items-center rounded-xl border border-slate-200 bg-white p-0.5">
                                        <button
                                            type="button"
                                            onClick={() => setDocViewMode('formatted')}
                                            className={cn(
                                                "px-3 py-1.5 rounded-lg text-xs font-bold transition-colors",
                                                docViewMode === 'formatted' ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"
                                            )}
                                        >
                                            Doc Mode
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setDocViewMode('raw')}
                                            className={cn(
                                                "px-3 py-1.5 rounded-lg text-xs font-bold transition-colors",
                                                docViewMode === 'raw' ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"
                                            )}
                                        >
                                            Raw Markdown
                                        </button>
                                    </div>
                                    {docContent && (
                                        <Button variant="outline" size="sm" onClick={handleCopyDoc} className="h-8 px-3 rounded-xl text-xs font-bold border-slate-200">
                                            {isCopied ? <><Check className="h-3.5 w-3.5 mr-1.5 text-emerald-600" /> Copied</> : <><Copy className="h-3.5 w-3.5 mr-1.5" /> Copy</>}
                                        </Button>
                                    )}
                                    {docInternalRoute && !docInternalRoute.includes('[') && (
                                        <Link href={docInternalRoute}>
                                            <Button size="sm" className="h-8 px-3 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white">
                                                Open Page <ExternalLink className="h-3 w-3 ml-1.5" />
                                            </Button>
                                        </Link>
                                    )}
                                </div>
                            </div>
                        </DialogHeader>

                        <div className="flex-1 min-h-0 overflow-y-auto bg-[#fcfcfd] p-6 sm:p-10">
                            {isDocLoading ? (
                                <div className="h-full flex flex-col items-center justify-center gap-3 text-slate-400">
                                    <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
                                    <p className="text-xs font-bold tracking-wider">Loading Document...</p>
                                </div>
                            ) : docError ? (
                                <div className="p-6 rounded-2xl bg-red-50 border border-red-100 text-red-700 text-sm font-bold flex items-center gap-3">
                                    <AlertCircle className="h-5 w-5 shrink-0" />
                                    <span>{docError}</span>
                                </div>
                            ) : docViewMode === 'raw' ? (
                                <pre className="p-6 rounded-2xl bg-slate-900 text-slate-100 text-xs font-mono whitespace-pre-wrap overflow-x-auto leading-relaxed">
                                    {docContent}
                                </pre>
                            ) : (
                                <div className="max-w-3xl mx-auto bg-white p-6 sm:p-10 rounded-3xl border border-slate-100 shadow-sm">
                                    <MarkdownDocViewer content={docContent} />
                                </div>
                            )}
                        </div>

                        <DialogFooter className="px-6 py-4 bg-slate-50 border-t border-slate-100 shrink-0 flex flex-row items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={activeDocIndex <= 0 || isDocLoading}
                                    onClick={() => activeDocIndex > 0 && handleOpenDoc(allDocEntries[activeDocIndex - 1])}
                                    className="h-9 px-3 rounded-xl text-xs font-bold border-slate-200"
                                >
                                    <ArrowLeft className="h-3.5 w-3.5 mr-1.5" /> Prev Doc
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={activeDocIndex < 0 || activeDocIndex >= allDocEntries.length - 1 || isDocLoading}
                                    onClick={() => activeDocIndex >= 0 && activeDocIndex < allDocEntries.length - 1 && handleOpenDoc(allDocEntries[activeDocIndex + 1])}
                                    className="h-9 px-3 rounded-xl text-xs font-bold border-slate-200"
                                >
                                    Next Doc <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                                </Button>
                            </div>
                            <Button variant="default" size="sm" onClick={() => setActiveDoc(null)} className="h-9 px-5 rounded-xl text-xs font-bold bg-slate-900 text-white">
                                Close Reader
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>

                {/* Modern Footer Section */}
                <footer className="pt-20 pb-12">
                    <div className="flex flex-col items-center justify-center space-y-8">
                        <div className="flex items-center gap-4">
                            <Separator className="w-16 md:w-32 bg-slate-200" />
                            <div className="p-4 bg-white rounded-full shadow-lg border border-slate-100">
                                <ShieldCheck className="h-6 w-6 text-emerald-600" />
                            </div>
                            <Separator className="w-16 md:w-32 bg-slate-200" />
                        </div>
                        
                        <div className="text-center space-y-2">
                            <p className="text-[11px] font-black text-slate-400 tracking-[0.5em]">Website System Map</p>
                            <p className="text-xs font-bold text-slate-300 tracking-wide">BaitulMal 2026v1 System • Secure Website Area</p>
                        </div>
                        
                        <div className="flex items-center gap-6">
                            <Badge variant="outline" className="border-none shadow-none bg-transparent text-[9px] font-black text-slate-400 hover:text-emerald-600 transition-colors">v{versionData.version}</Badge>
                            <span className="text-slate-200">|</span>
                            <Badge variant="outline" className="border-none shadow-none bg-transparent text-[9px] font-black text-slate-400 hover:text-emerald-600 transition-colors">Audit Trail Verified</Badge>
                            <span className="text-slate-200">|</span>
                            <Badge variant="outline" className="border-none shadow-none bg-transparent text-[9px] font-black text-slate-400 hover:text-emerald-600 transition-colors">Encryption Level 4</Badge>
                        </div>
                    </div>
                </footer>
            </div>
        </div>
    );
}
