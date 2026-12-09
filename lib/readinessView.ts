/**
 * Připravenost montáží: the pure part of the page (filtering, the two sections, tallies, tile and nav-mark texts). No React, no
 * clock, so `scripts/contract-check.mjs` can run it on the recorded answers.
 *
 * Rules that matter:
 *   - `blocking` of the answer is null for an older backend: then NO top section and never a statement that nothing blocks.
 *   - Backend `chyba` numbers INCLUDE the blocking rows; wherever "s chybou N" stands beside a blocking count, N = chyba - blocking.
 *   - The server sends the rows sorted (day, blocking first, amount, start); this module keeps that order and only splits it.
 */

import type { MvtReadiness, ReadinessRow } from './types';

/** "8 000 Kč", "3 400,50 Kč": the formatting of the backend's money sentence (cs-CZ, no rounding of haléře, whole amounts without decimals). */
export function fmtAmount(n: number): string {
  return `${new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n)} Kč`;
}

/** The customer of a row; an empty or whitespace-only name counts as missing ("—"). */
export const customerName = (r: ReadinessRow): string => (r.event.customer.name ?? '').trim() || '—';

export const BLOCKING_TITLE = 'Nepůjde otevřít nebo uzavřít';
export const OTHER_TITLE = 'Ostatní chyby v podkladech';
export const OTHER_TITLE_ALL = 'Ostatní nálezy';

const WEEKDAYS = ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'];

export function dayLabel(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const wd = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${wd} ${d}. ${m}.`;
}

export interface Tally {
  chyba: number;
  overit: number;
  info: number;
  blocking: number;
}

/** "s chybou" beside a blocking count: the red rows that are not blocking. */
export const otherRed = (t: { chyba: number; blocking: number }): number => Math.max(0, t.chyba - t.blocking);

export interface DayGroup {
  day: string;
  rows: ReadinessRow[];
}

export interface ReadinessViewOptions {
  /** ERP user id as a string (the URL value); '' = everyone. */
  person: string;
  /** The checkbox "i k ověření a informace". */
  all: boolean;
  /** Day chip; '' or a day that is not in the answer = all days. */
  day: string;
}

export interface ReadinessView {
  /** The day actually applied ('' = all). */
  day: string;
  /** Rows of the chosen person (all levels, all days). */
  ofPerson: ReadinessRow[];
  /** Day chips with the tallies of the person's rows (or the answer's `byDay`). */
  days: Array<{ day: string; checked: number } & Tally>;
  /** The top section: blocking rows only; empty and `null` for an older backend. */
  blockingGroups: DayGroup[] | null;
  /** The second section. */
  otherGroups: DayGroup[];
  /** Rows in display order (top section first), after every filter: the order of Předchozí / Další. */
  ordered: ReadinessRow[];
  /** Window summary of the person's blocking rows. */
  blockingSummary: { total: number; amountDue: number; today: number; tomorrow: number; other: number } | null;
  /** Count shown on "Vše" and on a day chip. */
  countOf: (d: Tally) => number;
  /** Rows shown after the person and checkbox filters, over ALL days (the "Vše" chip). */
  totalAll: number;
  /** Rows shown after every filter, incl. the day chip. */
  total: number;
}

function groupByDay(rows: ReadinessRow[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const r of rows) {
    const g = groups[groups.length - 1];
    if (g && g.day === r.event.day) g.rows.push(r);
    else groups.push({ day: r.event.day, rows: [r] });
  }
  return groups;
}

export function buildView(data: MvtReadiness, o: ReadinessViewOptions): ReadinessView {
  const isNew = data.blocking !== null;
  const ofPerson = data.rows.filter((r) => !o.person || r.event.people.some((p) => String(p.id) === o.person));
  const day = data.byDay.some((d) => d.day === o.day) ? o.day : '';
  const tally = (d: string): Tally => {
    const t: Tally = { chyba: 0, overit: 0, info: 0, blocking: 0 };
    for (const r of ofPerson) {
      if (r.event.day !== d) continue;
      t[r.level]++;
      if (r.blocking) t.blocking++;
    }
    return t;
  };
  const days = data.byDay.map((d) => (o.person ? { day: d.day, checked: d.checked, ...tally(d.day) } : { day: d.day, checked: d.checked, chyba: d.chyba, overit: d.overit, info: d.info, blocking: d.blocking }));
  const byDay = (r: ReadinessRow): boolean => !day || r.event.day === day;
  const blockRows = isNew ? ofPerson.filter((r) => r.blocking && byDay(r)) : [];
  const otherRows = ofPerson.filter((r) => !(isNew && r.blocking) && (o.all || r.level === 'chyba') && byDay(r));
  const blockingGroups = isNew ? groupByDay(blockRows) : null;
  const otherGroups = groupByDay(otherRows);
  const blockAll = isNew ? ofPerson.filter((r) => r.blocking && byDay(r)) : [];
  const blockingSummary = isNew
    ? {
        total: blockAll.length,
        amountDue: Math.round(blockAll.reduce((s, r) => s + (r.event.amountDue !== null && r.event.amountDue > 0 ? r.event.amountDue : 0), 0) * 100) / 100,
        today: day ? 0 : blockAll.filter((r) => r.event.day === data.today).length,
        tomorrow: day ? 0 : blockAll.filter((r) => data.tomorrow !== null && r.event.day === data.tomorrow.day).length,
        other: ofPerson.filter((r) => !r.blocking && r.level === 'chyba' && byDay(r)).length,
      }
    : null;
  const countOf = (d: Tally): number => (o.all ? d.chyba + d.overit + d.info : d.chyba);
  return { day, ofPerson, days, blockingGroups, otherGroups, ordered: [...blockRows, ...otherRows], blockingSummary, countOf, totalAll: ofPerson.filter((r) => (isNew && r.blocking) || o.all || r.level === 'chyba').length, total: blockRows.length + otherRows.length };
}

/**
 * The green strip of an empty top section. Only for a NEW backend, an answer that is not cut (`capped`), something checked, and no person
 * or day filter; with a filter the neutral text without a count; null = nothing to say (never an overclaim).
 */
export function noBlockingStrip(data: MvtReadiness, v: ReadinessView, filtered: boolean): { tone: 'green' | 'gray'; text: string } | null {
  if (data.blocking === null || data.blocking.total !== 0 || data.capped || data.checked === 0) return null;
  if (v.blockingGroups === null || v.blockingGroups.length > 0) return null;
  if (filtered || v.day !== '') return { tone: 'gray', text: 'V tomto výběru není žádná návštěva, která nepůjde otevřít nebo uzavřít.' };
  return { tone: 'green', text: `Žádná návštěva s nálezem, který brání otevření nebo uzavření v aplikaci. Zkontrolováno ${data.checked} ${pl(data.checked, 'návštěva', 'návštěvy', 'návštěv')}.` };
}

// ---- tile and nav mark ----

export interface ReadinessCount {
  /** Visits with a RED finding today or tomorrow (the nav mark; no gate; blocking ones included). */
  urgent: number;
  /** Blocking rows of today + tomorrow; null = older backend. */
  urgentBlocking: number | null;
  /** Red visits of today + 7 days (blocking ones included), and whether the release gate lets the tile show the other ones. */
  red7: number;
  gate: boolean;
  checked: number;
  todayRed: number;
  tomorrowRed: number;
  /** Blocking rows of today + 7 days; null = older backend (then the tile and the tooltip are exactly as before). */
  blocking: number | null;
  todayBlocking: number;
  tomorrowBlocking: number;
}

/** Null = nothing to show (unavailable, nothing checked, no `urgent`): never a false "all fine". */
export function readinessCountOf(data: MvtReadiness | null): ReadinessCount | null {
  if (!data || !data.available || data.checked === 0 || !data.urgent) return null;
  const blocking = data.blocking ? data.blocking.total : null;
  return {
    urgent: data.urgent.red,
    urgentBlocking: blocking === null ? null : data.urgent.blocking,
    red7: data.badge ? data.badge.red : data.counts?.chyba ?? 0,
    gate: !!data.badge && data.badge.show,
    checked: data.checked,
    todayRed: data.urgent.today.chyba,
    tomorrowRed: data.urgent.tomorrow.chyba,
    blocking,
    todayBlocking: data.urgent.today.blocking ?? 0,
    tomorrowBlocking: data.urgent.tomorrow.blocking ?? 0,
  };
}

function pl(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  if (n >= 2 && n <= 4) return few;
  return many;
}

export interface TileText {
  /** Red border. */
  alert: boolean;
  /** Old backend, or the green text: one paragraph. */
  lines: string[];
}

/** The tile on `/mvt`. Null = not shown. An older backend (`blocking === null`) gets exactly the former text and gate. */
export function tileText(b: ReadinessCount | null): TileText | null {
  if (!b) return null;
  if (b.blocking === null) {
    if (!b.gate) return null;
    const urgent = b.urgent > 0 ? ` Dnes a zítra: ${b.urgent} (dnes ${b.todayRed}, zítra ${b.tomorrowRed}).` : '';
    return {
      alert: b.red7 > 0,
      lines: [
        b.red7 > 0
          ? `${b.red7} ${pl(b.red7, 'návštěva', 'návštěvy', 'návštěv')} s chybou dnes a v příštích 7 dnech. Montér k nim v aplikaci nedostane vše potřebné.${urgent}`
          : `Žádná z ${b.checked} naplánovaných návštěv dnes a v příštích 7 dnech nemá chybu v datech.`,
      ],
    };
  }
  const lines: string[] = [];
  if (b.blocking > 0) lines.push(`Nepůjde otevřít nebo uzavřít: ${b.blocking} ${pl(b.blocking, 'návštěva', 'návštěvy', 'návštěv')} dnes a v příštích 7 dnech (dnes ${b.todayBlocking}, zítra ${b.tomorrowBlocking}).`);
  const other = Math.max(0, b.red7 - b.blocking);
  if (b.blocking === 0 && b.gate && other > 0) {
    return { alert: true, lines: [`${other} ${pl(other, 'návštěva', 'návštěvy', 'návštěv')} s chybou dnes a v příštích 7 dnech. Montér k nim v aplikaci nedostane vše potřebné.`] };
  }
  if (b.gate && other > 0) lines.push(`Další chyby v podkladech: ${other}.`);
  if (lines.length === 0) {
    if (!b.gate) return null;
    return { alert: false, lines: [`Žádná z ${b.checked} naplánovaných návštěv dnes a v příštích 7 dnech nemá chybu v datech.`] };
  }
  return { alert: b.blocking > 0, lines };
}

/** Tooltip and aria-label of the nav mark; null = no mark. */
export function badgeText(b: ReadinessCount | null): string | null {
  if (!b || b.urgent < 1) return null;
  if (b.urgentBlocking === null || b.urgentBlocking < 1) return `${b.urgent} návštěv dnes a zítra s chybou v podkladech`; // the former text, verbatim
  return `${b.urgent} ${pl(b.urgent, 'návštěva', 'návštěvy', 'návštěv')} dnes a zítra s chybou, z toho ${b.urgentBlocking} nepůjde otevřít nebo uzavřít`;
}
