'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  BookOpen,
  Calculator,
  CheckCircle2,
  ExternalLink,
  FileText,
  HelpCircle,
  Info,
  ListChecks,
  Loader2,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useSession } from '@/hooks/use-session';
import { resolvePageHelp } from '@/lib/page-help-registry';
import { MarkdownDocViewer } from '@/components/markdown-doc-viewer';

export function PageHelpButton() {
  const pathname = usePathname();
  const { user, userProfile } = useSession();
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDocPath, setSelectedDocPath] = useState<string>('');
  const [docContent, setDocContent] = useState<string>('');
  const [docError, setDocError] = useState<string | null>(null);
  const [isDocLoading, setIsDocLoading] = useState(false);

  const helpEntry = useMemo(() => {
    if (!user || !userProfile) return null;
    return resolvePageHelp(pathname);
  }, [user, userProfile, pathname]);

  // Reset modal state on route change
  useEffect(() => {
    setActiveTab('overview');
    setSearchQuery('');
    setDocContent('');
    setDocError(null);
    if (helpEntry) {
      setSelectedDocPath(helpEntry.docPath);
    }
  }, [pathname, helpEntry?.docPath]);

  // Support Shift+? keyboard shortcut when not typing in an input
  useEffect(() => {
    if (!helpEntry) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [helpEntry]);

  // Load markdown doc via dedicated /api/docs route when Doc tab opens
  useEffect(() => {
    if (!open || activeTab !== 'doc' || !selectedDocPath) return;
    let active = true;
    setIsDocLoading(true);
    setDocError(null);
    fetch(`/api/docs?path=${encodeURIComponent(selectedDocPath)}`)
      .then((r) => r.json())
      .then((res) => {
        if (!active) return;
        if (res.success && res.content) {
          setDocContent(res.content);
        } else {
          setDocContent('');
          setDocError(res.error || 'User guide document not found for this dynamic route.');
        }
      })
      .catch((err) => {
        if (active) setDocError(err?.message || 'Failed to load user guide.');
      })
      .finally(() => {
        if (active) setIsDocLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, activeTab, selectedDocPath]);

  if (!helpEntry) return null;

  const q = searchQuery.trim().toLowerCase();
  const filteredFields = helpEntry.fieldsAndValues.filter((f) => {
    if (!q) return true;
    return (
      f.name.toLowerCase().includes(q) ||
      f.meaning.toLowerCase().includes(q) ||
      f.possibleValues.some((v) => v.toLowerCase().includes(q))
    );
  });

  const filteredUseCases = helpEntry.useCases.filter((uc) => {
    if (!q) return true;
    return (
      uc.title.toLowerCase().includes(q) ||
      uc.steps.some((s) => s.toLowerCase().includes(q))
    );
  });

  const filteredImpact = helpEntry.calculationsAndImpact.filter((item) =>
    !q ? true : item.toLowerCase().includes(q)
  );

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label="Open Page User Guide"
        title="Page User Guide, Field Values & Use Cases (Press ?)"
        className="h-9 px-2.5 sm:px-3 rounded-xl border-primary/20 bg-primary/5 text-primary hover:bg-primary/15 hover:text-primary font-bold text-xs gap-1.5 shadow-2xs print:hidden transition-all active:scale-95"
      >
        <HelpCircle className="h-4 w-4 shrink-0" />
        <span className="hidden sm:inline">Page Guide</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-4xl w-[95vw] max-h-[88vh] p-0 overflow-hidden flex flex-col rounded-2xl border-primary/15 shadow-2xl">
          <DialogHeader className="px-6 pt-5 pb-4 border-b border-border bg-primary/[0.03] text-left shrink-0">
            <div className="flex flex-wrap items-center gap-2 mb-1.5 pr-8">
              <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-[10px] font-bold">
                {helpEntry.module}
              </Badge>
              <Badge variant="outline" className="text-[10px] font-mono border-border text-muted-foreground">
                {helpEntry.routePattern}
              </Badge>
              <Badge variant="outline" className="text-[10px] font-semibold border-emerald-500/20 text-emerald-700 dark:text-emerald-300 bg-emerald-500/5">
                <ShieldCheck className="h-3 w-3 mr-1" /> {helpEntry.audience}
              </Badge>
            </div>
            <DialogTitle className="text-lg sm:text-xl font-black text-primary tracking-tight flex items-center gap-2">
              <BookOpen className="h-5 w-5 shrink-0" />
              {helpEntry.title}
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm text-muted-foreground leading-relaxed pt-1">
              {helpEntry.overview}
            </DialogDescription>

            <div className="relative mt-3">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search fields, allowed values, statuses, use cases, or formulas..."
                className="pl-9 h-9 text-xs rounded-xl bg-background border-primary/15"
              />
            </div>
          </DialogHeader>

          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 min-h-0 flex flex-col">
            <div className="px-6 pt-3 pb-2 border-b border-border bg-background shrink-0">
              <TabsList className="w-full justify-start flex-wrap h-auto gap-1 bg-primary/5 p-1 rounded-xl">
                <TabsTrigger value="overview" className="text-xs font-bold rounded-lg px-3 py-1.5">
                  <Sparkles className="h-3.5 w-3.5 mr-1.5" /> Overview & Use Cases
                </TabsTrigger>
                <TabsTrigger value="fields" className="text-xs font-bold rounded-lg px-3 py-1.5">
                  <ListChecks className="h-3.5 w-3.5 mr-1.5" /> Fields & All Values ({filteredFields.length})
                </TabsTrigger>
                <TabsTrigger value="impact" className="text-xs font-bold rounded-lg px-3 py-1.5">
                  <Calculator className="h-3.5 w-3.5 mr-1.5" /> Calculations & Impact
                </TabsTrigger>
                <TabsTrigger value="doc" className="text-xs font-bold rounded-lg px-3 py-1.5">
                  <FileText className="h-3.5 w-3.5 mr-1.5" /> Full User Guide (.md)
                </TabsTrigger>
              </TabsList>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
              <TabsContent value="overview" className="mt-0 space-y-5">
                <div className="rounded-xl border border-primary/15 bg-primary/[0.03] p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-black text-primary uppercase tracking-wider">
                    <Info className="h-4 w-4" /> What This Page Does
                  </div>
                  <p className="text-sm text-foreground leading-relaxed">{helpEntry.overview}</p>
                </div>

                <div className="space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                    Common Use Cases & Workflows ({filteredUseCases.length})
                  </h4>
                  {filteredUseCases.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic">No use cases match "{searchQuery}".</p>
                  ) : (
                    filteredUseCases.map((uc, idx) => (
                      <div key={idx} className="rounded-xl border border-border bg-card p-4 space-y-2 shadow-2xs">
                        <div className="font-bold text-sm text-primary flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          {uc.title}
                        </div>
                        <ol className="list-decimal list-inside space-y-1 text-xs sm:text-sm text-muted-foreground pl-1">
                          {uc.steps.map((step, sIdx) => (
                            <li key={sIdx} className="leading-relaxed">{step}</li>
                          ))}
                        </ol>
                      </div>
                    ))
                  )}
                </div>

                {helpEntry.tipsAndPrecautions.length > 0 && (
                  <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 space-y-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-amber-700 dark:text-amber-300">
                      Best Practices & Precautions
                    </h4>
                    <ul className="list-disc list-inside space-y-1 text-xs text-amber-900 dark:text-amber-100">
                      {helpEntry.tipsAndPrecautions.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="fields" className="mt-0 space-y-3">
                {filteredFields.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">No fields match "{searchQuery}".</p>
                ) : (
                  filteredFields.map((field, idx) => (
                    <div key={idx} className="rounded-xl border border-border bg-card p-4 space-y-2.5 shadow-2xs">
                      <div className="font-bold text-sm text-primary">{field.name}</div>
                      <div className="flex flex-wrap gap-1.5">
                        {field.possibleValues.map((val, vIdx) => (
                          <Badge
                            key={vIdx}
                            variant="outline"
                            className="bg-primary/5 text-primary border-primary/20 text-[11px] font-semibold px-2.5 py-0.5 rounded-lg"
                          >
                            {val}
                          </Badge>
                        ))}
                      </div>
                      <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{field.meaning}</p>
                    </div>
                  ))
                )}
              </TabsContent>

              <TabsContent value="impact" className="mt-0 space-y-4">
                <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-wider text-primary flex items-center gap-2">
                    <Calculator className="h-4 w-4" /> Calculations, Database & Storage Side-Effects
                  </h4>
                  {filteredImpact.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic">No calculation notes match "{searchQuery}".</p>
                  ) : (
                    <ul className="space-y-2.5 text-xs sm:text-sm text-foreground">
                      {filteredImpact.map((line, i) => (
                        <li key={i} className="flex items-start gap-2 leading-relaxed">
                          <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {helpEntry.relatedDocs && helpEntry.relatedDocs.length > 0 && (
                  <div className="rounded-xl border border-primary/15 bg-primary/[0.02] p-4 space-y-2.5">
                    <div className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                      Related System Manuals
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {helpEntry.relatedDocs.map((docItem) => (
                        <Button
                          key={docItem.path}
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSelectedDocPath(docItem.path);
                            setActiveTab('doc');
                          }}
                          className="h-8 text-xs font-bold rounded-lg border-primary/20 text-primary hover:bg-primary/10 hover:text-primary"
                        >
                          <FileText className="h-3.5 w-3.5 mr-1.5" />
                          {docItem.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="doc" className="mt-0 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border">
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant={selectedDocPath === helpEntry.docPath ? 'default' : 'outline'}
                      onClick={() => setSelectedDocPath(helpEntry.docPath)}
                      className="h-7 text-[11px] font-bold rounded-lg px-2.5"
                    >
                      This Page Guide
                    </Button>
                    {(helpEntry.relatedDocs || []).map((docItem) => (
                      <Button
                        key={docItem.path}
                        type="button"
                        size="sm"
                        variant={selectedDocPath === docItem.path ? 'default' : 'outline'}
                        onClick={() => setSelectedDocPath(docItem.path)}
                        className="h-7 text-[11px] font-bold rounded-lg px-2.5"
                      >
                        {docItem.label}
                      </Button>
                    ))}
                  </div>
                  <Link
                    href="/registry-index"
                    onClick={() => setOpen(false)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                  >
                    All Website Guides <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>

                {isDocLoading ? (
                  <div className="flex items-center justify-center py-12 text-muted-foreground gap-2 text-xs">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading documentation...
                  </div>
                ) : docError ? (
                  <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-xs text-amber-800 dark:text-amber-200 space-y-2">
                    <p className="font-bold">{docError}</p>
                    <p>You can inspect the full detailed overview, possible values, and use cases in the previous tabs or pick a System Manual above.</p>
                  </div>
                ) : (
                  <MarkdownDocViewer content={docContent} />
                )}
              </TabsContent>
            </div>
          </Tabs>
        </DialogContent>
      </Dialog>
    </>
  );
}
