'use client';

import { tlGet } from '@/lib/tl-api';
import { parseReadiness } from '@/lib/tl-parse';
import type { MvtReadiness } from '@/lib/types';
import { readinessCountOf, type ReadinessCount } from '@/lib/readinessView';
import { useLoad } from '@/app/components/ui/useLoad';

export type { ReadinessCount };

/**
 * The count of the nav mark and of the tile: its OWN fetch (the light `summary=1` answer, no rows) with its own catch, so a failure (old backend, ERP
 * slow, breaker open) is `null` here and can never block or break another page. `null` = nothing to show (never a false "all fine").
 */
export function useReadinessCount(): ReadinessCount | null {
  const { data } = useLoad<MvtReadiness | null>(
    'readiness-summary',
    async (signal) => {
      try {
        return parseReadiness(await tlGet('mvt/readiness', { summary: 1 }, signal));
      } catch {
        return null;
      }
    },
    { refreshMs: 120_000 },
  );
  return readinessCountOf(data ?? null);
}
