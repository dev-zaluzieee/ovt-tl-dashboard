'use client';

import { badgeText } from '@/lib/readinessView';
import { useReadinessCount } from './useReadinessCount';

/** Red count of visits with an error in the data TODAY or TOMORROW, next to the navigation entry. Always shown from 1 (no limit); hidden at 0 and on any failure. */
export function ReadinessBadge() {
  const b = useReadinessCount();
  const text = badgeText(b);
  if (!b || !text) return null;
  return (
    <span className="ml-1.5 rounded-full bg-red-600 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white" title={text} aria-label={text}>
      {b.urgent}
    </span>
  );
}
