'use client';

import React, { useMemo, useState } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown } from 'lucide-react';
import { modules, type UserPermissions, type Permission } from '@/lib/modules';
import { getNestedValue, cn } from '@/lib/utils';

interface PermissionsTableProps {
  permissions: UserPermissions;
  onPermissionChange: (path: string, checked: boolean) => void;
  role: 'Super Admin' | 'Admin' | 'User';
  disabled: boolean;
  isSovereignAdmin?: boolean;
}

export function PermissionsTable({ permissions, onPermissionChange, role, disabled, isSovereignAdmin = false }: PermissionsTableProps) {
  const isRoleSuperAdmin = role === 'Super Admin';
  const isRoleAdmin = role === 'Admin';
  const hasSavedPermissions = !!permissions && Object.keys(permissions).length > 0;
  const isLockedFullAdmin = isSovereignAdmin || isRoleSuperAdmin;
  const isDisabled = disabled || isLockedFullAdmin;

  const parentModuleIdsWithSubModules = useMemo(
    () => modules.filter((mod) => 'subModules' in mod && mod.subModules && mod.subModules.length > 0).map((mod) => mod.id),
    []
  );

  // Collapsed by default so long Settings / Initiative sub-module lists stay compact until expanded
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});

  const toggleModule = (modId: string) => {
    setExpandedModules((prev) => ({ ...prev, [modId]: !prev[modId] }));
  };

  const expandAll = () => {
    const next: Record<string, boolean> = {};
    parentModuleIdsWithSubModules.forEach((id) => {
      next[id] = true;
    });
    setExpandedModules(next);
  };

  const collapseAll = () => {
    setExpandedModules({});
  };

  const anyExpanded = parentModuleIdsWithSubModules.some((id) => expandedModules[id]);

  const handleCheckedChange = (path: string) => (checked: boolean | 'indeterminate') => {
    if (typeof checked === 'boolean') {
      onPermissionChange(path, checked);
    }
  };

  const countEnabledSubModules = (modId: string, subMods: readonly { id: string; permissions: readonly string[] }[]) => {
    if (isLockedFullAdmin || (isRoleAdmin && !hasSavedPermissions)) return subMods.length;
    return subMods.filter((sub) =>
      sub.permissions.some((p) => !!getNestedValue(permissions, `${modId}.${sub.id}.${p}`, false))
    ).length;
  };

  /**
   * Renders a single row in the permissions table.
   */
  const renderRow = (
    label: string,
    path: string,
    level: number = 0,
    allowedPerms: Permission[],
    subModules?: readonly { id: string; name: string; permissions: readonly string[] }[]
  ) => {
    const hasSubModules = level === 0 && !!subModules && subModules.length > 0;
    const isExpanded = hasSubModules && !!expandedModules[path];
    const enabledSubCount = hasSubModules ? countEnabledSubModules(path, subModules) : 0;

    return (
      <TableRow
        key={path}
        className={cn(
          'transition-colors',
          level > 0 ? 'bg-primary/[0.02] border-l-2 border-primary/20' : 'bg-white'
        )}
      >
        <TableCell
          className={cn(
            'font-bold text-primary py-3',
            level > 0 && 'pl-10 text-xs text-muted-foreground font-normal'
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            {hasSubModules ? (
              <button
                type="button"
                onClick={() => toggleModule(path)}
                aria-expanded={isExpanded}
                aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${label} submodules`}
                className="inline-flex items-center gap-2 text-left font-bold text-primary hover:bg-primary/10 px-2 py-1 -ml-2 rounded-lg transition-colors cursor-pointer select-none"
              >
                <span className="p-0.5 rounded-md bg-primary/10 text-primary shrink-0">
                  {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </span>
                <span>{label}</span>
                <Badge
                  variant="secondary"
                  className={cn(
                    'text-[10px] font-bold px-2 py-0 h-5 shrink-0',
                    enabledSubCount > 0 ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'
                  )}
                >
                  {enabledSubCount}/{subModules.length} sub-modules
                </Badge>
              </button>
            ) : level > 0 ? (
              <span className="truncate">↳ {label}</span>
            ) : (
              <span className="pl-6">{label}</span>
            )}
          </div>
        </TableCell>

        {(['create', 'read', 'update', 'delete'] as const).map((p) => {
          const isAllowed = allowedPerms.includes(p);
          const isChecked = isLockedFullAdmin || (isRoleAdmin && !hasSavedPermissions) || !!getNestedValue(permissions, `${path}.${p}`, false);

          return (
            <TableCell key={p} className="text-center py-3">
              {isAllowed ? (
                <Checkbox
                  checked={isChecked}
                  onCheckedChange={handleCheckedChange(`${path}.${p}`)}
                  disabled={isDisabled}
                  className="border-primary/40 data-[state=checked]:bg-primary transition-all active:scale-90"
                />
              ) : (
                <span className="text-[8px] font-black text-muted-foreground/20 capitalize tracking-tighter select-none">N/A</span>
              )}
            </TableCell>
          );
        })}
      </TableRow>
    );
  };

  return (
    <div className="space-y-3 animate-fade-in-up">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-bold text-muted-foreground">
          Click a module with sub-modules (Campaigns, Leads, Settings) to expand or collapse granular permissions.
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={anyExpanded ? collapseAll : expandAll}
            className="h-8 text-[11px] font-bold border-primary/15 text-primary rounded-lg"
          >
            {anyExpanded ? (
              <>
                <ChevronsDownUp className="h-3.5 w-3.5 mr-1.5" />
                Collapse All Sub-Modules
              </>
            ) : (
              <>
                <ChevronsUpDown className="h-3.5 w-3.5 mr-1.5" />
                Expand All Sub-Modules
              </>
            )}
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-primary/10 overflow-hidden shadow-sm bg-white">
        <Table
          className="min-w-[580px]"
          containerClassName="max-h-[420px] sm:max-h-[480px] overflow-x-auto overflow-y-auto [scrollbar-gutter:stable]"
        >
          <TableHeader className="sticky top-0 z-20 bg-[hsl(var(--table-header-bg))] dark:bg-slate-900 shadow-sm">
            <TableRow className="hover:bg-transparent border-b border-primary/15">
              <TableHead className="font-bold text-[hsl(var(--table-header-fg))] dark:text-slate-100 tracking-tight py-3.5 min-w-[260px]">Module / Sub-Module</TableHead>
              <TableHead className="text-center font-bold text-[hsl(var(--table-header-fg))] dark:text-slate-100 tracking-tight py-3.5 w-20">Create</TableHead>
              <TableHead className="text-center font-bold text-[hsl(var(--table-header-fg))] dark:text-slate-100 tracking-tight py-3.5 w-20">Read</TableHead>
              <TableHead className="text-center font-bold text-[hsl(var(--table-header-fg))] dark:text-slate-100 tracking-tight py-3.5 w-20">Update</TableHead>
              <TableHead className="text-center font-bold text-[hsl(var(--table-header-fg))] dark:text-slate-100 tracking-tight py-3.5 w-20">Delete</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {modules.map((mod) => {
              const subMods = 'subModules' in mod && mod.subModules ? mod.subModules : undefined;
              const isExpanded = !!expandedModules[mod.id];

              return (
                <React.Fragment key={mod.id}>
                  {renderRow(mod.name, mod.id, 0, mod.permissions as unknown as Permission[], subMods)}
                  {isExpanded && subMods && subMods.map((subMod: any) =>
                    renderRow(subMod.name, `${mod.id}.${subMod.id}`, 1, subMod.permissions as unknown as Permission[])
                  )}
                </React.Fragment>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
