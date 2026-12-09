'use client';

import Link from 'next/link';
import { tileText } from '@/lib/readinessView';
import { useReadinessCount } from './useReadinessCount';

/**
 * Tile on the MVT overview. Line 1 (new backend): the visits that cannot be opened or closed, NO gate. Line 2: the other red rows, behind the
 * release gate. An older backend gets exactly the former text and gate. Nothing when there is nothing safe to say.
 */
export function ReadinessTile() {
  const t = tileText(useReadinessCount());
  if (!t) return null;
  return (
    <Link href="/mvt/pripravenost" className={`block rounded-xl border bg-white p-4 shadow-sm transition hover:shadow ${t.alert ? 'border-red-300' : 'border-emerald-200'}`}>
      <p className="font-semibold text-gray-900">Připravenost montáží</p>
      {t.lines.map((l, i) => (
        <p key={i} className="mt-1 text-sm text-gray-700">
          {l}
        </p>
      ))}
    </Link>
  );
}
