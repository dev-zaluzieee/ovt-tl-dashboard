'use client';

import Link from 'next/link';
import type { EvaluationDto, OfferStatus } from '@/lib/qualityTypes';
import { useQuality } from './QualityContext';
import {
  DEFAULT_LOW,
  KIND_FILTER_OPTIONS,
  OFFER_LABEL,
  OFFER_TAG_CLASSES,
  STAGE_LABEL,
  TONE_CLASSES,
  fmtPct,
  operatorNames,
  scoreTone,
  type KindFilter,
  type QualityFilters,
} from './qualityLogic';

export const BTN_PRIMARY =
  'rounded-md bg-[#1E8449] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[#186a3b] disabled:cursor-not-allowed disabled:opacity-50';
export const BTN_SECONDARY =
  'rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50';
export const BTN_DANGER =
  'rounded-md border border-rose-300 bg-white px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50';
export const INPUT =
  'rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm focus:border-[#1E8449] focus:outline-none focus:ring-1 focus:ring-[#1E8449]';
export const LABEL = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500';

export function Card({
  title,
  right,
  children,
  className = '',
}: {
  title?: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-2xl border border-gray-200 bg-white p-4 shadow-sm ${className}`}>
      {(title || right) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-base font-semibold text-gray-900">{title}</h2>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Tag({ children, className = 'border-gray-300 bg-gray-50 text-gray-700', title }: { children: React.ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={`inline-block whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${className}`}>
      {children}
    </span>
  );
}

export function ErrorBox({ children, onRetry }: { children: React.ReactNode; onRetry?: () => void }) {
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900" role="alert">
      <span>{children}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="ml-3 rounded-md border border-red-300 bg-white px-2 py-0.5 text-xs font-medium text-red-800 hover:bg-red-50">
          Zkusit znovu
        </button>
      )}
    </div>
  );
}

export function LoadingBox({ children = 'Načítám…' }: { children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 px-4 py-4 text-sm text-gray-700" aria-busy="true">
      <Spinner />
      {children}
    </div>
  );
}

export function Spinner() {
  return <span className="inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-gray-300 border-t-[#1E8449]" />;
}

export function EmptyBox({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center text-gray-600 shadow-sm">
      <p className="font-medium text-gray-900">{title}</p>
      {children && <div className="mt-2 text-sm">{children}</div>}
    </div>
  );
}

export function ScoreBadge({ score, low = DEFAULT_LOW, href, title }: { score: number; low?: number; href?: string; title?: string }) {
  const cls = `inline-block whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-bold ${TONE_CLASSES[scoreTone(score, low)]}`;
  if (href) {
    return (
      <Link href={href} className={`${cls} hover:underline`} title={title}>
        {fmtPct(score)}
      </Link>
    );
  }
  return (
    <span className={cls} title={title}>
      {fmtPct(score)}
    </span>
  );
}

export function OfferTag({ status }: { status: OfferStatus | null }) {
  if (!status) return <span className="text-gray-400">—</span>;
  return <Tag className={OFFER_TAG_CLASSES[status]}>{OFFER_LABEL[status]}</Tag>;
}

export function StatusTag({ ev }: { ev: Pick<EvaluationDto, 'status' | 'stage' | 'errorMessage'> }) {
  if (ev.status === 'processing') {
    return (
      <Tag className="border-amber-400 bg-amber-50 text-amber-900" title={ev.stage ? STAGE_LABEL[ev.stage] ?? ev.stage : undefined}>
        Zpracovává se{ev.stage ? ` – ${STAGE_LABEL[ev.stage] ?? ev.stage}` : ''}
      </Tag>
    );
  }
  if (ev.status === 'error') {
    return (
      <Tag className="border-rose-400 bg-rose-50 text-rose-800" title={ev.errorMessage ?? undefined}>
        Chyba
      </Tag>
    );
  }
  if (ev.status === 'skipped') {
    return (
      <Tag className="border-gray-300 bg-gray-50 text-gray-600" title={ev.errorMessage ?? undefined}>
        Nehodnoceno – interní hovor
      </Tag>
    );
  }
  return null;
}

export interface BarRow {
  key: string;
  label: React.ReactNode;
  /** 0–100 */
  value: number;
  valueLabel?: string;
  sub?: React.ReactNode;
  danger?: boolean;
  onClick?: () => void;
}

export function BarList({ rows, empty = 'Žádná data.' }: { rows: BarRow[]; empty?: string }) {
  if (rows.length === 0) return <p className="text-sm text-gray-500">{empty}</p>;
  return (
    <ul className="space-y-2">
      {rows.map((r) => {
        const inner = (
          <>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="min-w-0 truncate text-gray-800">{r.label}</span>
              <span className={`shrink-0 font-semibold ${r.danger ? 'text-rose-700' : 'text-gray-900'}`}>{r.valueLabel ?? fmtPct(r.value)}</span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100">
              <div className={`h-full rounded-full ${r.danger ? 'bg-rose-500' : 'bg-[#1E8449]'}`} style={{ width: `${Math.max(0, Math.min(100, r.value))}%` }} />
            </div>
            {r.sub && <div className="mt-0.5 text-xs text-gray-500">{r.sub}</div>}
          </>
        );
        return (
          <li key={r.key}>
            {r.onClick ? (
              <button type="button" onClick={r.onClick} className="block w-full rounded-md text-left hover:bg-gray-50">
                {inner}
              </button>
            ) : (
              inner
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function Segmented<V extends string>({
  options,
  value,
  onChange,
  size = 'sm',
}: {
  options: { value: V; label: string; activeClass: string }[];
  value: V | null | undefined;
  onChange: (v: V) => void;
  size?: 'sm' | 'xs';
}) {
  const pad = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';
  return (
    <div className="inline-flex flex-wrap overflow-hidden rounded-md border border-gray-300" role="radiogroup">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={`${pad} border-r border-gray-300 font-semibold last:border-r-0 ${active ? o.activeClass : 'bg-white text-gray-600 hover:bg-gray-50'}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Shared filter row for Uložená hodnocení + Statistiky. */
export function FilterBar({
  filters,
  onChange,
  showPeriod = false,
}: {
  filters: QualityFilters;
  onChange: (f: QualityFilters) => void;
  showPeriod?: boolean;
}) {
  const { forms, operators, evaluations, teams } = useQuality();
  const ops = operatorNames(operators.data ?? [], evaluations.data ?? []);
  const set = <K extends keyof QualityFilters>(k: K, v: QualityFilters[K]) => onChange({ ...filters, [k]: v });
  const sel = `${INPUT} py-1`;
  const active = Object.values(filters).some((v) => v !== '');
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select value={filters.team} onChange={(e) => set('team', e.target.value)} className={sel} aria-label="Tým">
        <option value="">Tým: všechny</option>
        {teams.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>
      <select value={filters.exp} onChange={(e) => set('exp', e.target.value as QualityFilters['exp'])} className={sel} aria-label="Zkušenost">
        <option value="">Zkušenost: všichni</option>
        <option value="novice">Nováčci</option>
        <option value="senior">Senioři</option>
      </select>
      <select value={filters.operator} onChange={(e) => set('operator', e.target.value)} className={sel} aria-label="Operátor">
        <option value="">Operátor: všichni</option>
        {ops.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
      <select value={filters.kind} onChange={(e) => set('kind', e.target.value as KindFilter)} className={sel} aria-label="Typ hovoru">
        {KIND_FILTER_OPTIONS.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <select value={filters.brand} onChange={(e) => set('brand', e.target.value)} className={sel} aria-label="Značka">
        <option value="">Značka: všechny</option>
        {(forms.data?.brands ?? []).map((b) => (
          <option key={b} value={b}>
            {b}
          </option>
        ))}
      </select>
      <select value={filters.offer} onChange={(e) => set('offer', e.target.value as QualityFilters['offer'])} className={sel} aria-label="Nabídka">
        <option value="">Nabídka: vše</option>
        <option value="missing">Jen chybí</option>
        <option value="made">Jen zazněla</option>
        <option value="not_suitable">Jen nevhodná</option>
      </select>
      {showPeriod && (
        <select value={filters.period} onChange={(e) => set('period', e.target.value as QualityFilters['period'])} className={sel} aria-label="Období">
          <option value="">Období: celé</option>
          <option value="7">Posledních 7 dní</option>
          <option value="30">Posledních 30 dní</option>
          <option value="90">Posledních 90 dní</option>
        </select>
      )}
      {active && (
        <button type="button" onClick={() => onChange({ ...filters, team: '', exp: '', operator: '', kind: '', brand: '', offer: '', period: '' })} className="text-xs font-medium text-gray-500 underline hover:text-gray-700">
          Zrušit filtry
        </button>
      )}
    </div>
  );
}

/** Gate for pages that need forms config: renders loading / error until ready. */
export function NeedsForms({ children }: { children: React.ReactNode }) {
  const { forms } = useQuality();
  if (forms.error && !forms.data) return <ErrorBox onRetry={forms.reload}>Nepodařilo se načíst nastavení hodnocení: {forms.error}</ErrorBox>;
  if (!forms.data) return <LoadingBox>Načítám nastavení hodnocení…</LoadingBox>;
  return <>{children}</>;
}
