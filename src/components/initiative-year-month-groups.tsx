'use client';

import React, { useMemo, useState, useEffect, useRef } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import { Calendar as CalendarIcon } from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';

export interface YearMonthGroupItem {
  id: string;
  startDate?: string;
  createdAt?: any;
  targetAmount?: number;
  collected?: number;
}

interface InitiativeYearMonthGroupsProps<T extends YearMonthGroupItem> {
  items: T[];
  itemLabel: string;
  renderCard: (item: T, index: number) => React.ReactNode;
}

function resolveItemDate(item: YearMonthGroupItem): Date | null {
  if (item.startDate) {
    const parsed = parseISO(item.startDate);
    if (isValid(parsed)) return parsed;
  }
  const rawCreated = item.createdAt;
  if (!rawCreated) return null;
  if (typeof rawCreated?.toDate === 'function') {
    const d = rawCreated.toDate();
    return isValid(d) ? d : null;
  }
  if (typeof rawCreated?._seconds === 'number') {
    const d = new Date(rawCreated._seconds * 1000);
    return isValid(d) ? d : null;
  }
  if (typeof rawCreated === 'string') {
    const d = new Date(rawCreated);
    return isValid(d) ? d : null;
  }
  return null;
}

/**
 * Groups completed campaigns or leads inside collapsible Year accordions
 * with Month sub-headers sorted newest-first.
 */
export function InitiativeYearMonthGroups<T extends YearMonthGroupItem>({
  items,
  itemLabel,
  renderCard,
}: InitiativeYearMonthGroupsProps<T>) {
  const yearGroups = useMemo(() => {
    const byYear: Record<
      string,
      {
        yearKey: string;
        sortYear: number;
        totalCount: number;
        totalTarget: number;
        totalCollected: number;
        months: Record<
          string,
          { monthKey: string; monthLabel: string; sortMonth: number; totalTarget: number; totalCollected: number; items: T[] }
        >;
      }
    > = {};

    items.forEach((item) => {
      const d = resolveItemDate(item);
      const yearKey = d ? format(d, 'yyyy') : 'Undated';
      const sortYear = d ? d.getFullYear() : -1;
      const monthIdx = d ? d.getMonth() : -1;
      const monthKey = d ? format(d, 'yyyy-MM') : 'undated';
      const monthLabel = d ? format(d, 'MMMM yyyy') : 'Undated';

      if (!byYear[yearKey]) {
        byYear[yearKey] = {
          yearKey,
          sortYear,
          totalCount: 0,
          totalTarget: 0,
          totalCollected: 0,
          months: {},
        };
      }
      const yearBucket = byYear[yearKey];
      yearBucket.totalCount += 1;
      yearBucket.totalTarget += Number(item.targetAmount) || 0;
      yearBucket.totalCollected += Number(item.collected) || 0;

      if (!yearBucket.months[monthKey]) {
        yearBucket.months[monthKey] = {
          monthKey,
          monthLabel,
          sortMonth: monthIdx,
          totalTarget: 0,
          totalCollected: 0,
          items: [],
        };
      }
      const monthBucket = yearBucket.months[monthKey];
      monthBucket.totalTarget += Number(item.targetAmount) || 0;
      monthBucket.totalCollected += Number(item.collected) || 0;
      monthBucket.items.push(item);
    });

    return Object.values(byYear)
      .sort((a, b) => b.sortYear - a.sortYear)
      .map((y) => ({
        ...y,
        sortedMonths: Object.values(y.months).sort((a, b) => b.sortMonth - a.sortMonth),
      }));
  }, [items]);

  const yearKeysSignature = useMemo(
    () => yearGroups.map((y) => y.yearKey).join(','),
    [yearGroups]
  );

  const monthKeysSignature = useMemo(
    () => yearGroups.map((y) => y.sortedMonths.map((m) => m.monthKey).join(',')).join('|'),
    [yearGroups]
  );

  const [expandedYears, setExpandedYears] = useState<string[]>(() =>
    yearGroups.length > 0 ? [yearGroups[0].yearKey] : []
  );
  const [expandedMonths, setExpandedMonths] = useState<string[]>(() =>
    yearGroups.map((y) => y.sortedMonths[0]?.monthKey).filter(Boolean) as string[]
  );
  const lastKeysSigRef = useRef<string>(yearKeysSignature);
  const lastMonthKeysSigRef = useRef<string>(monthKeysSignature);

  useEffect(() => {
    if (yearKeysSignature === lastKeysSigRef.current) return;
    lastKeysSigRef.current = yearKeysSignature;
    if (yearGroups.length === 0) {
      setExpandedYears([]);
      return;
    }
    const validKeys = new Set(yearGroups.map((y) => y.yearKey));
    setExpandedYears((prev) =>
      prev.some((k) => validKeys.has(k)) ? prev : [yearGroups[0].yearKey]
    );
  }, [yearKeysSignature, yearGroups]);

  useEffect(() => {
    if (monthKeysSignature === lastMonthKeysSigRef.current) return;
    lastMonthKeysSigRef.current = monthKeysSignature;
    if (yearGroups.length === 0) {
      setExpandedMonths([]);
      return;
    }
    const allValidMonths = new Set(
      yearGroups.flatMap((y) => y.sortedMonths.map((m) => m.monthKey))
    );
    const defaultLatestMonths = yearGroups
      .map((y) => y.sortedMonths[0]?.monthKey)
      .filter(Boolean) as string[];
    setExpandedMonths((prev) =>
      prev.some((k) => allValidMonths.has(k)) ? prev : defaultLatestMonths
    );
  }, [monthKeysSignature, yearGroups]);

  return (
    <Accordion
      type="multiple"
      value={expandedYears}
      onValueChange={setExpandedYears}
      className="space-y-4"
    >
      {yearGroups.map((yearGroup) => {
        const countLabel = `${yearGroup.totalCount} ${itemLabel}${yearGroup.totalCount === 1 ? '' : 's'}`;
        return (
          <AccordionItem
            key={yearGroup.yearKey}
            value={yearGroup.yearKey}
            className="border border-primary/10 rounded-xl bg-primary/[0.015] px-4 overflow-hidden"
          >
            <AccordionTrigger className="hover:no-underline py-3.5 group">
              <div className="flex items-center justify-between w-full pr-3 flex-wrap gap-2">
                <div className="flex items-center gap-2.5">
                  <CalendarIcon className="h-4 w-4 text-primary/70" />
                  <span className="text-base font-extrabold text-primary tracking-tight">
                    {yearGroup.yearKey}
                  </span>
                  <Badge variant="secondary" className="text-[10px] font-bold bg-primary/10 text-primary">
                    {countLabel}
                  </Badge>
                </div>
                <span className="text-[11px] font-mono font-bold text-muted-foreground">
                  Goal Funded: ₹{yearGroup.totalCollected.toLocaleString('en-IN')} / ₹{yearGroup.totalTarget.toLocaleString('en-IN')}
                </span>
              </div>
            </AccordionTrigger>
            <AccordionContent className="pt-2 pb-5">
              <Accordion
                type="multiple"
                value={expandedMonths}
                onValueChange={setExpandedMonths}
                className="space-y-3"
              >
                {yearGroup.sortedMonths.map((monthGroup) => (
                  <AccordionItem
                    key={monthGroup.monthKey}
                    value={monthGroup.monthKey}
                    className="border border-primary/10 rounded-lg bg-white/80 px-3 overflow-hidden"
                  >
                    <AccordionTrigger className="hover:no-underline py-2.5">
                      <div className="flex items-center justify-between w-full pr-3 flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold uppercase tracking-wider text-primary">
                            {monthGroup.monthLabel}
                          </span>
                          <Badge variant="outline" className="text-[10px] h-5 px-2 font-bold border-primary/20 text-primary">
                            {monthGroup.items.length} {itemLabel}{monthGroup.items.length === 1 ? '' : 's'}
                          </Badge>
                        </div>
                        <span className="text-[11px] font-mono font-bold text-muted-foreground">
                          Goal Funded: ₹{monthGroup.totalCollected.toLocaleString('en-IN')} / ₹{monthGroup.totalTarget.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent className="pt-2 pb-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {monthGroup.items.map((item, idx) => renderCard(item, idx))}
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </AccordionContent>
          </AccordionItem>
        );
      })}
    </Accordion>
  );
}
