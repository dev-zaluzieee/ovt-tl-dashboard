'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { CoachingDto, EvaluationDto, FormsDto } from '@/lib/qualityTypes';
import { CoachingBlock, latestCoachingByOperator } from './CoachingBlock';
import { useQuality } from './QualityContext';
import { qualityApi } from './qualityApi';
import {
  KIND_LABEL,
  applyFilters,
  average,
  evKind,
  fmtPct,
  formatDateCs,
  groupStats,
  isDone,
  offerCounts,
  premiumScale,
  truncate,
  weakestCriteria,
  weeklyTrend,
  type GroupRow,
  type Kind,
} from './qualityLogic';
import { BarList, Card, EmptyBox, ErrorBox, FilterBar, LoadingBox, NeedsForms, type BarRow } from './ui';
import { useLoad } from './useLoad';

const loadCoaching = () => qualityApi.coaching();

export function StatsClient() {
  return (
    <NeedsForms>
      <Stats />
    </NeedsForms>
  );
}

function offerSub(g: GroupRow): string {
  const parts = [`${g.count} ${g.count === 1 ? 'hovor' : g.count < 5 ? 'hovory' : 'hovorů'}`];
  if (g.offer.total > 0) parts.push(`nabídka ${fmtPct(g.offer.pct)}`);
  if (g.offer.missing > 0) parts.push(`chybí ${g.offer.missing}×`);
  return parts.join(' · ');
}

function Stats() {
  const router = useRouter();
  const { forms, evaluations, roster, filters, setFilters } = useQuality();
  const cfg = forms.data as FormsDto;
  const low = cfg.low;
  const coaching = useLoad(filters.operator ? loadCoaching : null);
  const [coachingOverride, setCoachingOverride] = useState<Record<string, CoachingDto>>({});

  const evs = useMemo(
    () => applyFilters((evaluations.data ?? []).filter(isDone), filters, cfg, roster),
    [evaluations.data, filters, cfg, roster]
  );

  if (evaluations.error && !evaluations.data) {
    return <ErrorBox onRetry={evaluations.reload}>Hodnocení se nepodařilo načíst: {evaluations.error}</ErrorBox>;
  }
  if (!evaluations.data) return <LoadingBox>Načítám hodnocení…</LoadingBox>;

  const open = (e: EvaluationDto) => router.push(`/hodnoceni-hovoru/${encodeURIComponent(e.id)}`);
  const avg = average(evs.map((e) => e.score));
  const offer = offerCounts(evs);
  const below = evs.filter((e) => e.score < low);
  const who = filters.operator || (filters.team ? `Tým ${filters.team}` : 'Všichni');

  const byKind: BarRow[] = groupStats(evs, (e) => evKind(e, cfg))
    .sort((a, b) => a.avg - b.avg)
    .map((g) => ({ key: g.key, label: KIND_LABEL[g.key as Kind] ?? g.key, value: g.avg, danger: g.avg < low, sub: offerSub(g) }));

  const byTeam: BarRow[] = groupStats(evs, (e) => e.team)
    .sort((a, b) => a.avg - b.avg)
    .map((g) => ({ key: g.key, label: g.key, value: g.avg, danger: g.avg < low, sub: offerSub(g) }));

  const byOperator: BarRow[] = groupStats(evs, (e) => e.operator)
    .sort((a, b) => a.avg - b.avg)
    .map((g) => ({
      key: g.key,
      label: g.key,
      value: g.avg,
      danger: g.avg < low,
      sub: offerSub(g),
      onClick: () => setFilters({ ...filters, operator: g.key === '—' ? '' : g.key }),
    }));

  const offerRows = (rows: GroupRow[]): BarRow[] =>
    rows
      .filter((g) => g.offer.total > 0)
      .sort((a, b) => (a.offer.pct ?? 100) - (b.offer.pct ?? 100))
      .map((g) => ({
        key: g.key,
        label: g.key,
        value: g.offer.pct ?? 0,
        danger: g.offer.missing > 0,
        sub: `zazněla ${g.offer.ok} z ${g.offer.total}${g.offer.missing ? ` · chybí ${g.offer.missing}×` : ''}${g.offer.notSuitable ? ` · nevhodná ${g.offer.notSuitable}×` : ''}`,
      }));
  const offerByOperator = filters.operator ? [] : offerRows(groupStats(evs, (e) => e.operator));
  const offerByBrand = offerRows(groupStats(evs, (e) => e.brand));

  const missingOffer = evs
    .filter((e) => e.offer?.status === 'missing')
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 10);
  const weakest = [...below].sort((a, b) => a.score - b.score).slice(0, 10);
  const weeks = weeklyTrend(evs);
  const crits = weakestCriteria(evs, cfg, 8);
  const showPremium = Boolean(filters.operator || filters.team);
  const premium = avg != null ? premiumScale(avg, offer.pct) : null;

  const coachMap = latestCoachingByOperator(coaching.data);
  const opCoaching = filters.operator ? coachingOverride[filters.operator] ?? coachMap.get(filters.operator) : undefined;
  const opEvalCount = filters.operator ? (evaluations.data ?? []).filter((e) => isDone(e) && e.operator === filters.operator).length : 0;

  return (
    <div className="space-y-5">
      <FilterBar filters={filters} onChange={setFilters} showPeriod />

      {evs.length === 0 ? (
        <EmptyBox title="Žádná data">Pro zvolené filtry nejsou žádná dokončená hodnocení.</EmptyBox>
      ) : (
        <>
          <p className="text-lg font-semibold text-gray-900">
            {who}: průměr {fmtPct(avg)}, nabídka chybí v {offer.missing} z {evs.length} hovorů
          </p>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Počet hodnocení" value={String(evs.length)} />
            <Kpi label="Průměrné skóre" value={fmtPct(avg)} danger={avg != null && avg < low} />
            <Kpi
              label="Hovory s nabídkou"
              value={fmtPct(offer.pct)}
              danger={offer.missing > 0}
              sub={`${offer.ok} z ${offer.total}${offer.notSuitable ? ` · ${offer.notSuitable}× nebyla vhodná (nepočítá se)` : ''}`}
            />
            <Kpi label={`Hovory pod ${low} %`} value={fmtPct((below.length / evs.length) * 100)} danger={below.length > 0} sub={`${below.length} z ${evs.length}`} />
          </div>

          {showPremium && premium && (
            <Card title={`Prémiová škála – ${who}`}>
              <div className="flex flex-wrap items-center gap-4">
                <div className={`text-4xl font-bold ${premium.pct === 0 ? 'text-rose-600' : premium.pct === 100 ? 'text-[#1E8449]' : 'text-gray-900'}`}>{premium.label}</div>
                <p className="text-sm text-gray-700">
                  prémie – {premium.reason}.
                  <span className="block text-xs text-gray-500">Počítáno z {evs.length} hodnocení ve zvoleném období.</span>
                </p>
              </div>
            </Card>
          )}

          {filters.operator && (
            <div>
              {coaching.error && !coaching.data && <ErrorBox onRetry={coaching.reload}>Analýzy se nepodařilo načíst: {coaching.error}</ErrorBox>}
              {coaching.loading && !coaching.data ? (
                <LoadingBox>Načítám analýzu pro TL…</LoadingBox>
              ) : (
                <CoachingBlock
                  operator={filters.operator}
                  coaching={opCoaching}
                  evalCount={opEvalCount}
                  onCreated={(c) => setCoachingOverride((m) => ({ ...m, [c.operator]: c }))}
                />
              )}
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Podle typu hovoru">
              <BarList rows={byKind} />
            </Card>
            {!filters.team && !filters.operator && (
              <Card title="Týmy">
                <BarList rows={byTeam} />
              </Card>
            )}
            {!filters.operator && (
              <Card title="Průměr podle operátora">
                <BarList rows={byOperator} />
              </Card>
            )}
            <Card title="Nabídka jiného brandu / sítí">
              {!filters.operator && (
                <>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Podle operátora</p>
                  <BarList rows={offerByOperator} empty="Žádné hovory s posuzovanou nabídkou." />
                  <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-gray-500">Podle značky</p>
                </>
              )}
              <BarList rows={offerByBrand} empty="Žádné hovory s posuzovanou nabídkou." />
            </Card>
            <Card title="Hovory bez nabídky">
              <EvalList evs={missingOffer} onOpen={open} empty="Ve všech hovorech nabídka zazněla nebo nebyla vhodná." />
            </Card>
            <Card title={`Nejslabší hovory (pod ${low} %)`}>
              <EvalList evs={weakest} onOpen={open} empty="Žádný hovor pod hranicí." showScore />
            </Card>
            <Card title="Vývoj po týdnech">
              {weeks.length < 2 ? <p className="text-sm text-gray-500">Graf potřebuje hodnocení aspoň ze 2 týdnů.</p> : <WeekChart weeks={weeks} low={low} />}
            </Card>
            <Card title="Nejslabší kritéria">
              <BarList
                rows={crits.map((c) => ({
                  key: c.id,
                  label: (
                    <span>
                      {c.n} <span className="text-xs text-gray-400">({c.dir === 'in' ? 'příchozí' : 'odchozí'})</span>
                    </span>
                  ),
                  value: c.pct,
                  danger: c.pct < low,
                  sub: `nesplněno ${c.fail}× · částečně ${c.part}× · z ${c.count} hovorů`,
                }))}
              />
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function Kpi({ label, value, sub, danger = false }: { label: string; value: string; sub?: string; danger?: boolean }) {
  return (
    <div className={`rounded-2xl border p-4 shadow-sm ${danger ? 'border-rose-300 bg-rose-50' : 'border-gray-200 bg-white'}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${danger ? 'text-rose-700' : 'text-gray-900'}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-gray-600">{sub}</p>}
    </div>
  );
}

function EvalList({ evs, onOpen, empty, showScore = false }: { evs: EvaluationDto[]; onOpen: (e: EvaluationDto) => void; empty: string; showScore?: boolean }) {
  if (evs.length === 0) return <p className="text-sm text-gray-500">{empty}</p>;
  return (
    <ul className="divide-y divide-gray-100">
      {evs.map((e) => (
        <li key={e.id}>
          <button type="button" onClick={() => onOpen(e)} className="block w-full px-1 py-2 text-left hover:bg-gray-50">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="min-w-0 truncate font-medium text-gray-900">
                {e.operator || '—'} <span className="font-normal text-gray-500">→ {e.customer || 'zákazník'}</span>
              </span>
              <span className={`shrink-0 text-xs ${showScore ? 'font-bold text-rose-700' : 'text-gray-500'}`}>{showScore ? fmtPct(e.score) : formatDateCs(e.date)}</span>
            </div>
            <p className="text-xs text-gray-500">
              {showScore ? `${formatDateCs(e.date)} · ` : ''}
              {e.brand}
              {e.summary ? ` · ${truncate(e.summary, 120)}` : ''}
            </p>
          </button>
        </li>
      ))}
    </ul>
  );
}

function WeekChart({ weeks, low }: { weeks: { week: string; count: number; avg: number }[]; low: number }) {
  return (
    <div className="flex h-48 items-end gap-1.5 overflow-x-auto pb-1">
      {weeks.map((w) => (
        <div key={w.week} className="flex h-full min-w-[34px] flex-1 flex-col items-center justify-end" title={`Týden od ${formatDateCs(w.week)}: ⌀ ${fmtPct(w.avg)} z ${w.count} hodnocení`}>
          <span className="mb-1 text-[10px] font-semibold text-gray-700">{Math.round(w.avg)}</span>
          <div className="flex w-full flex-1 items-end">
            <div className={`w-full rounded-t ${w.avg < low ? 'bg-rose-500' : 'bg-[#1E8449]'}`} style={{ height: `${Math.max(2, Math.min(100, w.avg))}%` }} />
          </div>
          <span className="mt-1 whitespace-nowrap text-[10px] text-gray-500">{formatDateCs(w.week).replace(/ \d{4}$/, '')}</span>
          <span className="text-[9px] text-gray-400">{w.count}×</span>
        </div>
      ))}
    </div>
  );
}
