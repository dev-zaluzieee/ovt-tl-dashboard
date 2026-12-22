'use client';

import { useState } from 'react';
import type { CoachingDto } from '@/lib/qualityTypes';
import { errorMessage, qualityApi } from './qualityApi';
import { fmtPct, formatDateTimeCs } from './qualityLogic';
import { BTN_SECONDARY, ErrorBox, Spinner } from './ui';

/** Latest coaching per operator (the API may return history). */
export function latestCoachingByOperator(list: CoachingDto[] | null): Map<string, CoachingDto> {
  const map = new Map<string, CoachingDto>();
  for (const c of list ?? []) {
    const prev = map.get(c.operator);
    if (!prev || prev.createdAt < c.createdAt) map.set(c.operator, c);
  }
  return map;
}

export function isCoachingOutdated(c: CoachingDto | undefined, evalCount: number): boolean {
  return !c || evalCount > c.basedOn;
}

/**
 * "Analýza pro TL" — AI coaching summary for one operator + the button that
 * (re)generates it (POST /quality/coaching, synchronous 20–60 s).
 */
export function CoachingBlock({
  operator,
  coaching,
  evalCount,
  onCreated,
  externalBusy = false,
}: {
  operator: string;
  coaching: CoachingDto | undefined;
  /** Number of done evaluations of the operator now — warns when the analysis is older. */
  evalCount: number;
  onCreated: (c: CoachingDto) => void;
  /** Set while a team-wide run is generating this operator's analysis. */
  externalBusy?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const working = busy || externalBusy;

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      onCreated(await qualityApi.createCoaching(operator));
    } catch (e) {
      setError(errorMessage(e, 'Analýzu se nepodařilo vytvořit.'));
    } finally {
      setBusy(false);
    }
  };

  const newer = coaching ? evalCount - coaching.basedOn : 0;

  return (
    <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-sky-900">Analýza pro TL</p>
        <button type="button" onClick={() => void run()} disabled={working || evalCount === 0} className={`${BTN_SECONDARY} flex items-center gap-2 py-1 text-xs`} title={evalCount === 0 ? 'Operátor zatím nemá žádné hodnocení.' : undefined}>
          {working && <Spinner />}
          {working ? 'Píšu… (20–60 s)' : coaching ? 'Aktualizovat analýzu pro TL' : 'Analýza pro TL'}
        </button>
      </div>
      {error && (
        <div className="mt-2">
          <ErrorBox>{error}</ErrorBox>
        </div>
      )}
      {!coaching && !working && <p className="mt-2 text-sm text-gray-600">Analýza zatím nebyla vytvořena.</p>}
      {coaching && (
        <div className="mt-2 space-y-3 text-sm text-gray-800">
          {coaching.summary && <p>{coaching.summary}</p>}
          {coaching.progress && (
            <p className="text-gray-700">
              <span className="font-semibold">Vývoj: </span>
              {coaching.progress}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {coaching.strengths.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-emerald-800">Daří se</p>
                <ul className="list-disc space-y-0.5 pl-5">
                  {coaching.strengths.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
            )}
            {coaching.weaknesses.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-rose-800">Oblasti pro zlepšení</p>
                <ul className="list-disc space-y-0.5 pl-5">
                  {coaching.weaknesses.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          {coaching.focus.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-600">Na co se zaměřit</p>
              <ol className="space-y-2">
                {coaching.focus.map((f, i) => (
                  <li key={i} className="rounded-lg border border-gray-200 bg-white p-2">
                    <p className="flex flex-wrap items-center gap-2 font-semibold text-gray-900">
                      <span className="text-gray-400">{i + 1}.</span>
                      {f.area}
                      {f.points && <span className="rounded-md bg-sky-100 px-1.5 py-0.5 text-[11px] font-semibold text-sky-900">{f.points}</span>}
                    </p>
                    {f.why && (
                      <p className="mt-1 text-gray-700">
                        <span className="font-medium">Proč: </span>
                        {f.why}
                      </p>
                    )}
                    {f.how && (
                      <p className="mt-0.5 text-gray-700">
                        <span className="font-medium">Jak: </span>
                        {f.how}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
          <p className="text-xs text-gray-500">
            Vytvořeno {formatDateTimeCs(coaching.createdAt)} z {coaching.basedOn} hodnocení (⌀ {fmtPct(coaching.avg)}).
            {newer > 0 && <span className="ml-1 font-semibold text-amber-700">Od té doby přibylo {newer} hodnocení – zvažte aktualizaci.</span>}
          </p>
        </div>
      )}
    </div>
  );
}
