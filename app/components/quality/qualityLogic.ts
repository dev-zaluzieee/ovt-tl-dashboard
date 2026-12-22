/**
 * Pure logic for "Hodnocení hovorů": score computation (same rules as the
 * player backend), call kinds, offer helpers, formatting, filters, stats
 * aggregation and the premium scale. No React, no fetch.
 */

import type {
  Category,
  CritResult,
  CritStatus,
  Dir,
  EvaluationDto,
  Form,
  FormsDto,
  OfferStatus,
  OperatorDto,
} from '@/lib/qualityTypes';

export const DEFAULT_LOW = 50;

// ---------------------------------------------------------------------------
// Scores
// ---------------------------------------------------------------------------

export const STATUS_LABEL: Record<CritStatus, string> = {
  PASSED: 'Splněno',
  PARTIALLY_PASSED: 'Částečně',
  FAILED: 'Nesplněno',
  NA: 'Plné body – nabídka nevhodná',
};

export const DIR_LABEL: Record<Dir, string> = {
  in: 'Příchozí – servisní',
  out: 'Odchozí – prodejní',
};

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function fmtPct(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return '—';
  return `${round1(n).toLocaleString('cs-CZ')} %`;
}

/** PASSED = max, PARTIALLY_PASSED = max/2, FAILED = 0, NA = max. */
export function critPoints(status: CritStatus | undefined, max: number): number {
  switch (status) {
    case 'PASSED':
    case 'NA':
      return max;
    case 'PARTIALLY_PASSED':
      return max / 2;
    default:
      return 0;
  }
}

export function categoryScore(
  cat: Category,
  results: Record<string, CritResult>
): { got: number; max: number } {
  let got = 0;
  let max = 0;
  for (const c of cat.crit) {
    max += c.max;
    got += critPoints(results[c.id]?.status, c.max);
  }
  return { got, max };
}

/** Total score 0–100 with one decimal. */
export function computeScore(form: Form, results: Record<string, CritResult>): number {
  let got = 0;
  let max = 0;
  for (const cat of form.cats) {
    const s = categoryScore(cat, results);
    got += s.got;
    max += s.max;
  }
  return max > 0 ? round1((got / max) * 100) : 0;
}

export function formOf(forms: FormsDto, ev: Pick<EvaluationDto, 'type'>): Form {
  return forms.forms[ev.type] ?? forms.forms.in;
}

export type ScoreTone = 'low' | 'mid' | 'high';
export function scoreTone(score: number, low = DEFAULT_LOW): ScoreTone {
  if (score < low) return 'low';
  if (score < 80) return 'mid';
  return 'high';
}

export const TONE_CLASSES: Record<ScoreTone, string> = {
  low: 'border-rose-400 bg-rose-50 text-rose-800',
  mid: 'border-amber-400 bg-amber-50 text-amber-900',
  high: 'border-emerald-500 bg-emerald-50 text-emerald-900',
};

// ---------------------------------------------------------------------------
// Call kinds (směr + kombinovaný)
// ---------------------------------------------------------------------------

export type Kind = 'in_n' | 'in_c' | 'out_n' | 'out_c';
export type KindFilter = '' | 'in' | Kind | 'out';

export const KIND_FILTER_OPTIONS: [KindFilter, string][] = [
  ['', 'Typ: vše'],
  ['in', 'Příchozí – vše'],
  ['in_n', 'Příchozí – běžné'],
  ['in_c', 'Příchozí – kombinované'],
  ['out', 'Odchozí – vše'],
  ['out_n', 'Odchozí – běžné'],
  ['out_c', 'Odchozí – kombinované'],
];

export const KIND_LABEL: Record<Kind, string> = {
  in_n: 'Příchozí – běžný',
  in_c: 'Příchozí – kombinovaný',
  out_n: 'Odchozí – běžný',
  out_c: 'Odchozí – kombinovaný',
};

export function isComb(ev: Pick<EvaluationDto, 'role'>, forms: FormsDto | null): boolean {
  const comb = forms?.combRole ?? 'Navolávač + trasování';
  return ev.role === comb;
}

export function evKind(ev: Pick<EvaluationDto, 'dir' | 'role'>, forms: FormsDto | null): Kind {
  return `${ev.dir}_${isComb(ev, forms) ? 'c' : 'n'}` as Kind;
}

export function typeLabel(ev: Pick<EvaluationDto, 'dir' | 'role'>, forms: FormsDto | null): string {
  return `${ev.dir === 'out' ? 'Odchozí' : 'Příchozí'}${isComb(ev, forms) ? ' (kombinovaný)' : ''}`;
}

export function matchesKind(ev: EvaluationDto, kind: KindFilter, forms: FormsDto | null): boolean {
  if (!kind) return true;
  if (kind === 'in' || kind === 'out') return ev.dir === kind;
  return evKind(ev, forms) === kind;
}

// ---------------------------------------------------------------------------
// Offer (nabídka jiného brandu / sítí)
// ---------------------------------------------------------------------------

export function offerStatus(ev: Pick<EvaluationDto, 'offer'>): OfferStatus | null {
  return ev.offer?.status ?? null;
}

export const OFFER_LABEL: Record<OfferStatus, string> = {
  made: 'Zazněla',
  missing: 'Chybí',
  not_suitable: 'Nebyla vhodná',
};

export const OFFER_TAG_CLASSES: Record<OfferStatus, string> = {
  made: 'border-gray-300 bg-gray-50 text-gray-800',
  missing: 'border-rose-400 bg-rose-50 text-rose-800',
  not_suitable: 'border-emerald-500 bg-emerald-50 text-emerald-900',
};

export interface OfferCounts {
  /** made + missing (not_suitable doesn't count). */
  total: number;
  ok: number;
  missing: number;
  notSuitable: number;
  /** ok / total in %, null when nothing to count. */
  pct: number | null;
}

export function offerCounts(evs: EvaluationDto[]): OfferCounts {
  let ok = 0;
  let missing = 0;
  let notSuitable = 0;
  for (const e of evs) {
    const s = offerStatus(e);
    if (s === 'made') ok++;
    else if (s === 'missing') missing++;
    else if (s === 'not_suitable') notSuitable++;
  }
  const total = ok + missing;
  return { total, ok, missing, notSuitable, pct: total > 0 ? (ok / total) * 100 : null };
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

/** +420 xxx xxx xxx for Czech numbers, raw otherwise. */
export function formatPhone(raw: string | null | undefined): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  let local: string | null = null;
  if (digits.length === 9) local = digits;
  else if (digits.length === 12 && digits.startsWith('420')) local = digits.slice(3);
  else if (digits.length === 14 && digits.startsWith('00420')) local = digits.slice(5);
  if (!local) return raw;
  return `+420 ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
}

/** YYYY-MM-DD → d. m. yyyy */
export function formatDateCs(ymd: string | null | undefined): string {
  if (!ymd) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  if (!m) return ymd;
  return `${Number(m[3])}. ${Number(m[2])}. ${m[1]}`;
}

export function formatDateTimeCs(iso: string | null | undefined): string {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  return new Intl.DateTimeFormat('cs-CZ', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(t));
}

export function splitLines(s: string | null | undefined): string[] {
  return (s ?? '')
    .split('\n')
    .map((l) => l.replace(/^\s*[-•*]\s*/, '').trim())
    .filter((l) => l.length > 0);
}

export function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n).trimEnd()}…` : s;
}

const MONTHS_CS = [
  'leden', 'únor', 'březen', 'duben', 'květen', 'červen',
  'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec',
];
export function monthLabel(key: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(key);
  if (!m) return key;
  return `${MONTHS_CS[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}

export const STAGE_LABEL: Record<string, string> = {
  transcribing: 'přepisuji hovor',
  extracting: 'zjišťuji údaje z přepisu',
  evaluating: 'hodnotím podle formuláře',
};

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

function ymdOf(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayYmd(): string {
  return ymdOf(new Date());
}

export function daysAgoYmd(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return ymdOf(d);
}

export function monthKey(ymd: string): string {
  return ymd.slice(0, 7);
}

export function addMonths(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function currentMonthKey(): string {
  return todayYmd().slice(0, 7);
}

/** Monday (YYYY-MM-DD) of the ISO week containing the given date. */
export function isoWeekMonday(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const shift = (dt.getUTCDay() + 6) % 7;
  dt.setUTCDate(dt.getUTCDate() - shift);
  return dt.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Roster / teams
// ---------------------------------------------------------------------------

export function rosterByName(ops: OperatorDto[]): Map<string, OperatorDto> {
  return new Map(ops.map((o) => [o.name, o]));
}

/** defaultTeams + teams used by the roster, noneTeam always last. */
export function teamsList(forms: FormsDto | null, ops: OperatorDto[]): string[] {
  const none = forms?.noneTeam ?? 'Nepřiřazení';
  const out: string[] = [];
  for (const t of [...(forms?.defaultTeams ?? []), ...ops.map((o) => o.team)]) {
    if (t && t !== none && !out.includes(t)) out.push(t);
  }
  out.push(none);
  return out;
}

export function operatorNames(ops: OperatorDto[], evs: EvaluationDto[]): string[] {
  const s = new Set<string>();
  for (const o of ops) if (o.name) s.add(o.name);
  for (const e of evs) if (e.operator) s.add(e.operator);
  return [...s].sort((a, b) => a.localeCompare(b, 'cs'));
}

// ---------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------

export interface QualityFilters {
  team: string;
  exp: '' | 'novice' | 'senior';
  operator: string;
  kind: KindFilter;
  brand: string;
  offer: '' | OfferStatus;
  /** '' = celé období, otherwise number of days. */
  period: '' | '7' | '30' | '90';
}

export const EMPTY_FILTERS: QualityFilters = {
  team: '',
  exp: '',
  operator: '',
  kind: '',
  brand: '',
  offer: '',
  period: '',
};

export function applyFilters(
  evs: EvaluationDto[],
  f: QualityFilters,
  forms: FormsDto | null,
  roster: Map<string, OperatorDto>
): EvaluationDto[] {
  const since = f.period ? daysAgoYmd(Number(f.period)) : '';
  return evs.filter((e) => {
    if (f.team && e.team !== f.team) return false;
    if (f.exp) {
      const novice = roster.get(e.operator)?.isNoviceNow ?? false;
      if (f.exp === 'novice' ? !novice : novice) return false;
    }
    if (f.operator && e.operator !== f.operator) return false;
    if (!matchesKind(e, f.kind, forms)) return false;
    if (f.brand && e.brand !== f.brand) return false;
    if (f.offer && offerStatus(e) !== f.offer) return false;
    if (since && e.date < since) return false;
    return true;
  });
}

export function isDone(e: EvaluationDto): boolean {
  return e.status === 'done';
}

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

export function average(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

export interface GroupRow {
  key: string;
  count: number;
  avg: number;
  offer: OfferCounts;
}

export function groupStats(evs: EvaluationDto[], keyFn: (e: EvaluationDto) => string): GroupRow[] {
  const map = new Map<string, EvaluationDto[]>();
  for (const e of evs) {
    const k = keyFn(e) || '—';
    const arr = map.get(k);
    if (arr) arr.push(e);
    else map.set(k, [e]);
  }
  return [...map.entries()].map(([key, list]) => ({
    key,
    count: list.length,
    avg: average(list.map((e) => e.score)) ?? 0,
    offer: offerCounts(list),
  }));
}

export interface WeekRow {
  week: string;
  count: number;
  avg: number;
}

/** Last 12 ISO weeks (by Monday) that have evaluations, oldest first. */
export function weeklyTrend(evs: EvaluationDto[], weeks = 12): WeekRow[] {
  const rows = groupStats(
    evs.filter((e) => /^\d{4}-\d{2}-\d{2}/.test(e.date)),
    (e) => isoWeekMonday(e.date.slice(0, 10))
  )
    .map((g) => ({ week: g.key, count: g.count, avg: g.avg }))
    .sort((a, b) => a.week.localeCompare(b.week));
  return rows.slice(-weeks);
}

export interface CritStat {
  id: string;
  n: string;
  formName: string;
  dir: Dir;
  pct: number;
  fail: number;
  part: number;
  count: number;
}

/** % of possible points per criterion (NA excluded), weakest first. */
export function weakestCriteria(evs: EvaluationDto[], forms: FormsDto, limit = 8): CritStat[] {
  const acc = new Map<string, CritStat & { got: number; max: number }>();
  for (const e of evs) {
    const form = formOf(forms, e);
    for (const cat of form.cats) {
      for (const c of cat.crit) {
        const r = e.results?.[c.id];
        if (!r || r.status === 'NA') continue;
        let row = acc.get(c.id);
        if (!row) {
          row = { id: c.id, n: c.n, formName: form.name, dir: e.type, pct: 0, fail: 0, part: 0, count: 0, got: 0, max: 0 };
          acc.set(c.id, row);
        }
        row.count++;
        row.max += c.max;
        row.got += critPoints(r.status, c.max);
        if (r.status === 'FAILED') row.fail++;
        if (r.status === 'PARTIALLY_PASSED') row.part++;
      }
    }
  }
  return [...acc.values()]
    .map(({ got, max, ...rest }) => ({ ...rest, pct: max > 0 ? (got / max) * 100 : 100 }))
    .sort((a, b) => a.pct - b.pct || b.fail - a.fail)
    .slice(0, limit);
}

// ---------------------------------------------------------------------------
// Premium scale (prémiová škála)
// ---------------------------------------------------------------------------

export interface PremiumTier {
  pct: 0 | 50 | 75 | 100;
  label: string;
}

export const PREMIUM_TIERS: (PremiumTier & { rule: string })[] = [
  { pct: 0, label: '0 %', rule: 'průměr pod 50 %' },
  { pct: 50, label: '50 %', rule: 'průměr 50–65 %' },
  { pct: 75, label: '75 %', rule: 'průměr 65–80 %' },
  { pct: 100, label: '100 %', rule: 'průměr 80 % a víc a nabídka jiného brandu / sítí v ≥ 80 % hovorů' },
];

/**
 * <50 → 0 %, 50–65 → 50 %, 65–80 → 75 %, ≥80 and offer in ≥80 % of calls → 100 %
 * (≥80 with a lower offer rate stays at 75 %). When no call counts toward the
 * offer rate (all "nevhodná"), the offer condition is treated as met.
 */
export function premiumScale(avg: number, offerPct: number | null): PremiumTier & { reason: string } {
  if (avg < 50) return { pct: 0, label: '0 %', reason: 'průměr pod 50 %' };
  if (avg < 65) return { pct: 50, label: '50 %', reason: 'průměr 50–65 %' };
  if (avg < 80) return { pct: 75, label: '75 %', reason: 'průměr 65–80 %' };
  if (offerPct == null || offerPct >= 80) {
    return { pct: 100, label: '100 %', reason: 'průměr 80 %+ a nabídka v ≥ 80 % hovorů' };
  }
  return {
    pct: 75,
    label: '75 %',
    reason: `průměr 80 %+, ale nabídka jen v ${fmtPct(offerPct)} hovorů (potřeba ≥ 80 %)`,
  };
}

// ---------------------------------------------------------------------------
// CSV (Kopírovat do Excelu)
// ---------------------------------------------------------------------------

function csvCell(v: string | number): string {
  const s = String(v ?? '');
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function evaluationsCsv(evs: EvaluationDto[], forms: FormsDto | null): string {
  const head = [
    'Datum', 'Operátor', 'Tým', 'Zákazník', 'Telefon', 'Typ', 'Značka', 'Role',
    'ID hovoru', 'Skóre %', 'Nabídka', 'Co bylo nabídnuto', 'Shrnutí', 'Co zlepšit',
  ];
  const rows = evs.map((e) => {
    const os = offerStatus(e);
    return [
      formatDateCs(e.date),
      e.operator,
      e.team,
      e.customer,
      formatPhone(e.phone),
      typeLabel(e, forms),
      e.brand,
      e.role,
      e.externalCallId ?? '',
      e.status === 'done' ? String(e.score).replace('.', ',') : '',
      os ? OFFER_LABEL[os] : '',
      e.offer?.what ?? '',
      e.summary,
      splitLines(e.improvements).join(' | '),
    ]
      .map(csvCell)
      .join(';');
  });
  return [head.join(';'), ...rows].join('\n');
}
