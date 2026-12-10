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
  Users,
  Lock,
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
import { resolvePageHelp, type FieldRequirement } from '@/lib/page-help-registry';
import {
  getRoleGuideForProfile,
  normalizeGuideRole,
  type GuideRoleId,
} from '@/lib/role-user-guides';
import { MarkdownDocViewer } from '@/components/markdown-doc-viewer';

const REQUIREMENT_BADGE_STYLES: Record<FieldRequirement, string> = {
  Mandatory: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25',
  Conditional: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25',
  Optional: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20',
};

const REQUIREMENT_LABELS: Record<FieldRequirement, string> = {
  Mandatory: 'Mandatory *',
  Conditional: 'Depends on Settings / Selection',
  Optional: 'Optional',
};

export function PageHelpButton() {
  const pathname = usePathname();
  const { user, userProfile } = useSession();
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [requirementFilter, setRequirementFilter] = useState<'ALL' | FieldRequirement>('ALL');
  const [selectedRoleGuide, setSelectedRoleGuide] = useState<GuideRoleId>('User');
  const [selectedDocPath, setSelectedDocPath] = useState<string>('');
  const [docContent, setDocContent] = useState<string>('');
  const [docError, setDocError] = useState<string | null>(null);
  const [isDocLoading, setIsDocLoading] = useState(false);

  const ownGuideRole = useMemo<GuideRoleId>(
    () => normalizeGuideRole(userProfile?.role),
    [userProfile?.role]
  );

  const canPreviewOtherRoles = ownGuideRole === 'Super Admin' || ownGuideRole === 'Admin';

  useEffect(() => {
    setSelectedRoleGuide(ownGuideRole);
  }, [ownGuideRole]);

  const activeRoleGuide = useMemo(
    () => getRoleGuideForProfile(canPreviewOtherRoles ? selectedRoleGuide : ownGuideRole, userProfile),
    [canPreviewOtherRoles, selectedRoleGuide, ownGuideRole, userProfile]
  );

  const helpEntry = useMemo(() => {
    if (!user || !userProfile) return null;
    return resolvePageHelp(pathname);
  }, [user, userProfile, pathname]);

  // Reset modal state on route change
  useEffect(() => {
    setActiveTab('overview');
    setSearchQuery('');
    setRequirementFilter('ALL');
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
    if (requirementFilter !== 'ALL' && f.required !== requirementFilter) return false;
    if (!q) return true;
    return (
      f.name.toLowerCase().includes(q) ||
      f.meaning.toLowerCase().includes(q) ||
      f.required.toLowerCase().includes(q) ||
      f.possibleValues.some((v) => v.toLowerCase().includes(q))
    );
  });

  const mandatoryCount = helpEntry.fieldsAndValues.filter((f) => f.required === 'Mandatory').length;
  const optionalCount = helpEntry.fieldsAndValues.filter((f) => f.required === 'Optional').length;
  const conditionalCount = helpEntry.fieldsAndValues.filter((f) => f.required === 'Conditional').length;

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
              <Badge variant="outline" className="text-[10px] font-semibold border-emerald-500/20 text-emerald-700 dark:text-emerald-300 bg-emerald-500/5">
                <ShieldCheck className="h-3 w-3 mr-1" /> For: {helpEntry.audience}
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
                placeholder="Search mandatory fields, choices, examples, or step-by-step tasks..."
                className="pl-9 h-9 text-xs rounded-xl bg-background border-primary/15"
              />
            </div>
          </DialogHeader>

          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 min-h-0 flex flex-col">
            <div className="px-6 pt-3 pb-2 border-b border-border bg-background shrink-0">
              <TabsList className="w-full justify-start flex-wrap h-auto gap-1 bg-primary/5 p-1 rounded-xl">
                <TabsTrigger value="overview" className="text-xs font-bold rounded-lg px-3 py-1.5">
                  <Sparkles className="h-3.5 w-3.5 mr-1.5" /> How to Use
                </TabsTrigger>
                <TabsTrigger value="fields" className="text-xs font-bold rounded-lg px-3 py-1.5">
                  <ListChecks className="h-3.5 w-3.5 mr-1.5" /> Mandatory &amp; Optional Fields ({filteredFields.length})
                </TabsTrigger>
                <TabsTrigger value="role" className="text-xs font-bold rounded-lg px-3 py-1.5">
                  <Users className="h-3.5 w-3.5 mr-1.5" /> {ownGuideRole === 'User' ? 'My Privileges Guide' : `${ownGuideRole} Guide`}
                </TabsTrigger>
                <TabsTrigger value="impact" className="text-xs font-bold rounded-lg px-3 py-1.5">
                  <Calculator className="h-3.5 w-3.5 mr-1.5" /> How Totals &amp; Rules Work
                </TabsTrigger>
                <TabsTrigger value="doc" className="text-xs font-bold rounded-lg px-3 py-1.5">
                  <FileText className="h-3.5 w-3.5 mr-1.5" /> Simple User Guide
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
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                  <div className="flex flex-wrap gap-1.5">
                    {([
                      { key: 'ALL', label: `All (${helpEntry.fieldsAndValues.length})` },
                      { key: 'Mandatory', label: `Mandatory (${mandatoryCount})` },
                      { key: 'Conditional', label: `Conditional (${conditionalCount})` },
                      { key: 'Optional', label: `Optional (${optionalCount})` },
                    ] as const).map((item) => (
                      <Button
                        key={item.key}
                        type="button"
                        size="sm"
                        variant={requirementFilter === item.key ? 'default' : 'outline'}
                        onClick={() => setRequirementFilter(item.key)}
                        className="h-7 text-[11px] font-bold rounded-lg px-2.5"
                      >
                        {item.label}
                      </Button>
                    ))}
                  </div>
                </div>
                {filteredFields.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">No fields match your filter or search.</p>
                ) : (
                  filteredFields.map((field, idx) => (
                    <div key={idx} className="rounded-xl border border-border bg-card p-4 space-y-2.5 shadow-2xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-sm text-primary">{field.name}</div>
                        <Badge
                          variant="outline"
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${REQUIREMENT_BADGE_STYLES[field.required]}`}
                        >
                          {REQUIREMENT_LABELS[field.required]}
                        </Badge>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                          Choices / Examples
                        </span>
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
                      </div>
                      <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{field.meaning}</p>
                    </div>
                  ))
                )}
              </TabsContent>

              <TabsContent value="role" className="mt-0 space-y-4">
                {canPreviewOtherRoles && (
                  <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-border">
                    <span className="text-[11px] font-bold text-muted-foreground mr-1">Preview Role Guide:</span>
                    {([
                      { id: 'Donor', label: 'Donor' },
                      { id: 'Beneficiary', label: 'Beneficiary' },
                      { id: 'User', label: 'Normal User' },
                      { id: 'Admin', label: 'Normal Admin' },
                      { id: 'Super Admin', label: 'Super Admin' },
                    ] as const).map((r) => (
                      <Button
                        key={r.id}
                        type="button"
                        size="sm"
                        variant={selectedRoleGuide === r.id ? 'default' : 'outline'}
                        onClick={() => setSelectedRoleGuide(r.id)}
                        className="h-7 text-[11px] font-bold rounded-lg px-2.5"
                      >
                        {r.label}
                      </Button>
                    ))}
                  </div>
                )}

                <div className="rounded-xl border border-primary/15 bg-primary/[0.03] p-4 flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-[10px] font-bold">
                        {activeRoleGuide.badgeText}
                      </Badge>
                    </div>
                    <h4 className="text-base font-black text-primary">{activeRoleGuide.title}</h4>
                    <p className="text-xs text-muted-foreground">{activeRoleGuide.subtitle}</p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSelectedDocPath(activeRoleGuide.docPath);
                      setActiveTab('doc');
                    }}
                    className="h-8 text-xs font-bold rounded-lg border-primary/25 text-primary hover:bg-primary/10"
                  >
                    <FileText className="h-3.5 w-3.5 mr-1.5" /> Read Full Role Guide
                  </Button>
                </div>

                {activeRoleGuide.privileges && activeRoleGuide.privileges.length > 0 && (
                  <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                    <h5 className="text-xs font-black uppercase tracking-wider text-primary flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4" /> Your Current Access &amp; Privileges
                    </h5>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-border text-left text-muted-foreground">
                            <th className="py-1.5 pr-3 font-bold">Section / Module</th>
                            <th className="py-1.5 px-2 font-bold text-center">View</th>
                            <th className="py-1.5 px-2 font-bold text-center">Add</th>
                            <th className="py-1.5 px-2 font-bold text-center">Edit</th>
                            <th className="py-1.5 px-2 font-bold text-center">Delete</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {activeRoleGuide.privileges.map((priv) => (
                            <tr key={priv.moduleKey}>
                              <td className="py-2 pr-3 font-semibold text-foreground">{priv.label}</td>
                              {([priv.canView, priv.canCreate, priv.canEdit, priv.canDelete] as const).map((allowed, idx) => (
                                <td key={idx} className="py-2 px-2 text-center">
                                  {allowed ? (
                                    <span className="inline-flex items-center justify-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 text-[10px] font-bold">
                                      Yes
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center justify-center rounded-full bg-slate-500/10 text-slate-400 px-2 py-0.5 text-[10px] font-medium">
                                      No
                                    </span>
                                  )}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 space-y-2">
                    <h5 className="text-xs font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5" /> What You Can Do
                    </h5>
                    <ul className="list-disc list-inside space-y-1 text-xs text-foreground">
                      {activeRoleGuide.whatYouSeeAndDo.map((line, i) => (
                        <li key={i} className="leading-relaxed">{line}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 space-y-2">
                    <h5 className="text-xs font-black uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <Lock className="h-3.5 w-3.5" /> Access Limits &amp; Rules
                    </h5>
                    <ul className="list-disc list-inside space-y-1 text-xs text-foreground">
                      {activeRoleGuide.restrictions.map((line, i) => (
                        <li key={i} className="leading-relaxed">{line}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="rounded-xl border border-primary/15 bg-card p-4 space-y-3 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h5 className="text-xs font-black uppercase tracking-wider text-primary flex items-center gap-1.5">
                      <ShieldCheck className="h-4 w-4" /> What Happens After Editing, Approval &amp; Bypass
                    </h5>
                    <Badge variant="outline" className="text-[10px] font-bold border-primary/20 bg-primary/5 text-primary">
                      Bypass: {activeRoleGuide.editApprovalGuide.canBypass.split('—')[0].split('.')[0].trim()}
                    </Badge>
                  </div>
                  <p className="text-xs font-semibold text-foreground">{activeRoleGuide.editApprovalGuide.canBypass}</p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-lg bg-primary/[0.03] border border-border p-3 space-y-1.5">
                      <span className="font-bold text-[11px] text-primary block">1. After You Click Save</span>
                      <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                        {activeRoleGuide.editApprovalGuide.whatHappensAfterEdit.map((s, idx) => (
                          <li key={idx} className="leading-relaxed">{s}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-lg bg-amber-500/[0.04] border border-amber-500/20 p-3 space-y-1.5">
                      <span className="font-bold text-[11px] text-amber-800 dark:text-amber-300 block">2. How to Bypass</span>
                      <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                        {activeRoleGuide.editApprovalGuide.howToBypass.map((s, idx) => (
                          <li key={idx} className="leading-relaxed">{s}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-lg bg-emerald-500/[0.04] border border-emerald-500/20 p-3 space-y-1.5">
                      <span className="font-bold text-[11px] text-emerald-700 dark:text-emerald-300 block">3. On Approve or Reject</span>
                      <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                        {activeRoleGuide.editApprovalGuide.whatHappensOnApproveOrReject.map((s, idx) => (
                          <li key={idx} className="leading-relaxed">{s}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-primary/15 bg-primary/[0.02] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h5 className="text-xs font-black uppercase tracking-wider text-primary flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4" /> How Image &amp; PDF AI Scan Works
                    </h5>
                    <span className="text-[10px] font-semibold text-muted-foreground">
                      {activeRoleGuide.aiScanGuide.supportedFiles}
                    </span>
                  </div>
                  <ul className="list-disc list-inside space-y-1 text-xs text-foreground">
                    {activeRoleGuide.aiScanGuide.stepsAndBehavior.map((line, i) => (
                      <li key={i} className="leading-relaxed">{line}</li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2.5">
                  <h5 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                    Pages Accessible to This Role &amp; Every Field Explained ({activeRoleGuide.pages.length})
                  </h5>
                  {activeRoleGuide.pages
                    .filter((p) =>
                      !q
                        ? true
                        : p.title.toLowerCase().includes(q) ||
                          p.purpose.toLowerCase().includes(q) ||
                          p.fieldDetails.some(
                            (f) =>
                              f.name.toLowerCase().includes(q) ||
                              f.explanation.toLowerCase().includes(q) ||
                              f.required.toLowerCase().includes(q)
                          )
                    )
                    .map((pageItem, idx) => (
                      <div key={idx} className="rounded-xl border border-border bg-card p-3.5 space-y-2.5 shadow-2xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-sm text-primary">{pageItem.title}</span>
                          {!pageItem.route.includes('[') && (
                            <Link
                              href={pageItem.route}
                              onClick={() => setOpen(false)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
                            >
                              Open Page <ExternalLink className="h-3 w-3" />
                            </Link>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">{pageItem.purpose}</p>
                        {pageItem.fieldDetails.length > 0 && (
                          <div className="space-y-1.5 pt-1 border-t border-border/60">
                            {pageItem.fieldDetails.map((fd, fIdx) => (
                              <div key={fIdx} className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2 text-xs py-0.5">
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <Badge
                                    variant="outline"
                                    className={`text-[9px] font-bold px-1.5 py-0 ${REQUIREMENT_BADGE_STYLES[fd.required]}`}
                                  >
                                    {fd.required}
                                  </Badge>
                                  <span className="font-bold text-foreground">{fd.name}:</span>
                                </div>
                                <span className="text-muted-foreground leading-relaxed">{fd.explanation}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              </TabsContent>

              <TabsContent value="impact" className="mt-0 space-y-4">
                <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-wider text-primary flex items-center gap-2">
                    <Calculator className="h-4 w-4" /> How Totals, Visibility &amp; Approvals Work
                  </h4>
                  {filteredImpact.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic">No rules match "{searchQuery}".</p>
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
                      More Helpful User Guides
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
