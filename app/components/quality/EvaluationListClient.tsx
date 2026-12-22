'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuality } from './QualityContext';
import { applyFilters, evaluationsCsv, formatDateCs, formatPhone, offerStatus, truncate, typeLabel } from './qualityLogic';
import { BTN_SECONDARY, Card, EmptyBox, ErrorBox, FilterBar, LoadingBox, OfferTag, ScoreBadge, StatusTag } from './ui';

/** Uložená hodnocení — filtrovatelná tabulka + export do Excelu (CSV se středníky). */
export function EvaluationListClient() {
  const router = useRouter();
  const { forms, evaluations, roster, filters, setFilters } = useQuality();
  const [copied, setCopied] = useState<string | null>(null);

  const rows = useMemo(
    () => applyFilters(evaluations.data ?? [], filters, forms.data, roster),
    [evaluations.data, filters, forms.data, roster]
  );
  const low = forms.data?.low;

  const copy = async () => {
    const csv = evaluationsCsv(rows, forms.data);
    try {
      await navigator.clipboard.writeText(csv);
      setCopied(`Zkopírováno ${rows.length} řádků – vložte do Excelu.`);
    } catch {
      setCopied('Schránka není dostupná – prohlížeč kopírování zablokoval.');
    }
  };

  if (evaluations.error && !evaluations.data) {
    return <ErrorBox onRetry={evaluations.reload}>Hodnocení se nepodařilo načíst: {evaluations.error}</ErrorBox>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterBar filters={filters} onChange={setFilters} />
        <div className="flex items-center gap-2">
          <button type="button" onClick={evaluations.reload} disabled={evaluations.loading} className={BTN_SECONDARY}>
            {evaluations.loading ? 'Načítám…' : 'Obnovit'}
          </button>
          <button type="button" onClick={() => void copy()} disabled={rows.length === 0} className={BTN_SECONDARY}>
            Kopírovat do Excelu
          </button>
        </div>
      </div>
      {copied && <p className="text-xs text-gray-600">{copied}</p>}

      {!evaluations.data && <LoadingBox>Načítám hodnocení…</LoadingBox>}

      {evaluations.data && rows.length === 0 && (
        <EmptyBox title="Žádná hodnocení">
          {evaluations.data.length === 0 ? 'Zatím nebyl ohodnocen žádný hovor.' : 'Žádné hodnocení nesplňuje filtry.'}
        </EmptyBox>
      )}

      {rows.length > 0 && (
        <Card className="p-0">
          <p className="border-b border-gray-100 px-4 py-2 text-sm text-gray-600">
            {rows.length} hodnocení
            {evaluations.data && rows.length !== evaluations.data.length ? ` z ${evaluations.data.length}` : ''}
          </p>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-3 py-2">Skóre</th>
                  <th className="px-3 py-2">Datum</th>
                  <th className="px-3 py-2">Operátor</th>
                  <th className="px-3 py-2">Tým</th>
                  <th className="px-3 py-2">Zákazník</th>
                  <th className="px-3 py-2">Telefon</th>
                  <th className="px-3 py-2">Typ</th>
                  <th className="px-3 py-2">Značka</th>
                  <th className="px-3 py-2">Nabídka</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((e) => (
                  <tr
                    key={e.id}
                    onClick={() => router.push(`/hodnoceni-hovoru/${encodeURIComponent(e.id)}`)}
                    className="cursor-pointer align-top hover:bg-gray-50"
                  >
                    <td className="min-w-[220px] max-w-md px-3 py-2">
                      {e.status === 'done' ? <ScoreBadge score={e.score} low={low} /> : <StatusTag ev={e} />}
                      {e.summary && <p className="mt-1 text-xs text-gray-500">{truncate(e.summary, 220)}</p>}
                      {e.status === 'error' && e.errorMessage && <p className="mt-1 text-xs text-rose-700">{truncate(e.errorMessage, 220)}</p>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-gray-700">{formatDateCs(e.date)}</td>
                    <td className="whitespace-nowrap px-3 py-2 font-medium text-gray-900">{e.operator || '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-gray-700">{e.team || '—'}</td>
                    <td className="px-3 py-2 text-gray-700">{e.customer || '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-gray-700">{formatPhone(e.phone) || '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-gray-700">{typeLabel(e, forms.data)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-gray-700">{e.brand || '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2">
                      <OfferTag status={offerStatus(e)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
