'use client';

import React from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Check, ChevronDown, Filter } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface MultiSelectFilterProps {
  title: string;
  options: readonly string[];
  selected: string[];
  onChange: (val: string[]) => void;
  triggerClassName?: string;
  contentClassName?: string;
  allLabel?: string;
  emptyText?: string;
}

/**
 * Shared searchable multi-select filter popover supporting mouse click, mobile tap, and keyboard selection.
 */
export function MultiSelectFilter({
  title,
  options,
  selected,
  onChange,
  triggerClassName,
  contentClassName,
  allLabel,
  emptyText = 'No results found.',
}: MultiSelectFilterProps) {
  const handleToggle = (opt: string) => {
    const next = selected.includes(opt)
      ? selected.filter((s) => s !== opt)
      : [...selected, opt];
    onChange(next);
  };

  const resolvedAllLabel = allLabel || `All ${title}s`;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn(
            'h-9 text-xs border-primary/10 text-primary rounded-[10px] bg-white font-bold transition-all hover:border-primary/30 min-w-[130px] justify-between shadow-sm touch-manipulation group',
            triggerClassName
          )}
        >
          <div className="flex items-center gap-2 truncate">
            <Filter
              className={cn(
                'h-3 w-3 shrink-0 transition-transform group-hover:rotate-12',
                selected.length > 0 ? 'text-primary opacity-100' : 'opacity-40'
              )}
            />
            <span className="truncate">
              {selected.length === 0
                ? resolvedAllLabel
                : `${selected.length} ${title}${selected.length > 1 ? 's' : ''}`}
            </span>
          </div>
          <ChevronDown className="h-3.5 w-3.5 opacity-50 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className={cn(
          'w-[220px] p-0 rounded-2xl shadow-dropdown border-primary/10 overflow-hidden',
          contentClassName
        )}
        align="start"
      >
        <Command className="w-full">
          <CommandInput
            placeholder={`Search ${title}...`}
            className="h-10 text-xs font-normal px-3 outline-none w-full border-b"
          />
          <CommandList className="max-h-[300px] overflow-y-auto overscroll-contain p-1.5 touch-auto">
            <CommandEmpty className="py-4 text-center text-xs text-muted-foreground font-normal">
              {emptyText}
            </CommandEmpty>
            <CommandGroup>
              <CommandItem
                value={`all_${title}`}
                onSelect={() => onChange([])}
                className="flex items-center gap-2.5 px-2.5 py-2.5 min-h-[40px] sm:min-h-[34px] rounded-xl hover:bg-primary/5 cursor-pointer font-bold text-xs mb-1 select-none touch-manipulation"
              >
                <div
                  className={cn(
                    'flex h-4 w-4 shrink-0 items-center justify-center rounded border border-primary transition-colors pointer-events-none',
                    selected.length === 0 ? 'bg-primary text-white' : 'bg-transparent'
                  )}
                >
                  {selected.length === 0 && <Check className="h-3 w-3 stroke-[3]" />}
                </div>
                <span className="flex-1 truncate pointer-events-none">{resolvedAllLabel}</span>
              </CommandItem>

              <div className="h-px bg-primary/5 my-1" />

              {options.map((opt) => {
                const isChecked = selected.includes(opt);
                return (
                  <CommandItem
                    key={opt}
                    value={opt}
                    onSelect={() => handleToggle(opt)}
                    className="flex items-center gap-2.5 px-2.5 py-2.5 min-h-[40px] sm:min-h-[34px] rounded-xl hover:bg-primary/5 cursor-pointer font-medium text-xs select-none touch-manipulation"
                  >
                    <div
                      className={cn(
                        'flex h-4 w-4 shrink-0 items-center justify-center rounded border border-primary transition-colors pointer-events-none',
                        isChecked ? 'bg-primary text-white' : 'bg-transparent'
                      )}
                    >
                      {isChecked && <Check className="h-3 w-3 stroke-[3]" />}
                    </div>
                    <span className="flex-1 truncate pointer-events-none">{opt}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
          {selected.length > 0 && (
            <div className="p-1.5 border-t bg-primary/[0.02]">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onChange([])}
                className="w-full h-9 text-[10px] font-bold text-primary hover:bg-primary/10 rounded-xl touch-manipulation"
              >
                Clear All Selections
              </Button>
            </div>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
