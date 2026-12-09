'use client';

import { Fragment, useCallback, useEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import { tlGet } from '@/lib/tl-api';
import { parseReadiness } from '@/lib/tl-parse';
import type { MvtReadiness, ReadinessLevel, ReadinessRow } from '@/lib/types';
import { erpClaimUrl, erpEventUrl, erpOrderUrl } from '@/lib/links';
import { fmtTime, fmtTimeRange, fmtYmd, plural } from '@/lib/format';
import { BLOCKING_TITLE, fmtAmount, OTHER_TITLE, OTHER_TITLE_ALL, buildView, dayLabel, noBlockingStrip, otherRed, type DayGroup, type Tally } from '@/lib/readinessView';
import { useMeta } from '@/app/components/shell/MetaContext';
import { PersonSelect, useUrlParams } from '@/app/components/ui/filters';
import { Alert, Chip, Empty, ErpOrderLink, LoadError, Modal, PageHeader, Skeleton, btnSmall } from '@/app/components/ui/kit';
import { DensityToggle } from '@/app/components/retention/DensityToggle';
import { useListDensity } from '@/app/components/retention/listDensity';
import { useLoad } from '@/app/components/ui/useLoad';

const WINDOWS = [7, 14, 21] as const;
const DEFAULT_DAYS = 7;
const TONE: Record<ReadinessLevel, 'red' | 'amber' | 'gray'> = { chyba: 'red', overit: 'amber', info: 'gray' };
const COLS = 8;
/** Widths of the fixed columns (rem); "Co chybí" takes the rest. Their sum plus 16 rem for that column is the table's minimum width. */
const COL_WIDTHS = ['4rem', '8.5rem', '11rem', '15rem', '11rem', null, '6rem', '5.5rem'] as const;
const TABLE_MIN = 'min-w-[77rem]';

function ExtA({ href, children }: { href: string | null; children: ReactNode }) {
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
      {children}
    </a>
  );
}

/** The fix text; `#123` of an order the hint names becomes a link to that order in the ERP. */
function FixText({ text, orderIds }: { text: string; orderIds: number[] }) {
  const parts = text.split(/(#\d+)/g);
  return (
    <>
      {parts.map((p, i) => {
        const m = /^#(\d+)$/.exec(p);
        if (m && orderIds.includes(Number(m[1]))) return <ErpOrderLink key={i} orderId={Number(m[1])} />;
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </>
  );
}

const customerOf = (r: ReadinessRow): string => r.event.customer.name ?? '—';
const peopleOf = (r: ReadinessRow): string => r.event.people.map((p) => p.name).filter(Boolean).join(', ');

/** Connected to the dialog's title: "Servis · Čt 10. 12. 08:00–09:30". */
const dialogTitle = (r: ReadinessRow): string => `${r.event.typeLabel} · ${dayLabel(r.event.day)} ${fmtTimeRange(r.event.startsAt, r.event.endsAt)}`;

/** Připravenost montáží: upcoming visits whose data is not enough for the fitter. Read only; one visit per line, detail in a dialog. */
export function MvtReadinessClient() {
  const { meta } = useMeta();
  const { get, set } = useUrlParams();
  const [density, setDensity] = useListDensity();
  const dayChoice = get('day');
  const daysParam = Number(get('days'));
  const days = (WINDOWS as readonly number[]).includes(daysParam) ? daysParam : DEFAULT_DAYS;
  const person = get('person');
  const all = get('level') === 'vse';
  const eventRaw = get('event');
  const eventId = Number(eventRaw) || null;
  const rowH = density === 'compact' ? 'h-8' : 'h-10';
  const padX = 'px-3 py-0';

  const { data, error, loading, reload } = useLoad<MvtReadiness>(`readiness-${days}`, async (signal) => parseReadiness(await tlGet('mvt/readiness', { days }, signal)));
  const base = meta?.erpWebBaseUrl;

  // ---- the dialog: stable close callback (the Modal re-focuses itself whenever `onClose` changes), focus back to the row's button ----
  const setRef = useRef(set);
  const openIdRef = useRef<number | null>(null);
  const buttons = useRef(new Map<number, HTMLButtonElement>());
  useEffect(() => {
    setRef.current = set;
  }, [set]);
  useEffect(() => {
    openIdRef.current = eventId;
  }, [eventId]);
  const closeDialog = useCallback(() => {
    const id = openIdRef.current;
    setRef.current({ event: null });
    if (id !== null) window.setTimeout(() => buttons.current.get(id)?.focus(), 0);
  }, []);
  const openEvent = useCallback((id: number) => setRef.current({ event: String(id) }), []);

  // the page behind the dialog must not scroll: lock the body while a dialog is open, keep the layout (scrollbar width), restore on close / unmount
  const dialogOpen = !!(data && data.available && eventId !== null && data.rows.some((r) => r.event.id === eventId));
  useEffect(() => {
    if (!dialogOpen) return;
    const b = document.body;
    const prev = { overflow: b.style.overflow, paddingRight: b.style.paddingRight };
    const bar = window.innerWidth - document.documentElement.clientWidth;
    b.style.overflow = 'hidden';
    if (bar > 0) b.style.paddingRight = `${(parseFloat(getComputedStyle(b).paddingRight) || 0) + bar}px`;
    return () => {
      b.style.overflow = prev.overflow;
      b.style.paddingRight = prev.paddingRight;
    };
  }, [dialogOpen]);

  const view = data && data.available ? buildView(data, { person, all, day: dayChoice }) : null;
  // the id is looked up in ALL rows of the answer (a filter hides a row, it does not close its dialog)
  const openRow = data && data.available && eventId !== null ? (data.rows.find((r) => r.event.id === eventId) ?? null) : null;
  const dataReady = !!data && data.available && !loading;
  useEffect(() => {
    // the row is gone (repaired and refreshed) or the id is unknown: no dialog, no stale parameter
    if (dataReady && eventRaw !== '' && !openRow) setRef.current({ event: null });
  }, [dataReady, eventRaw, openRow]);

  const filtered = !!person;
  const isNew = !!data && data.blocking !== null;

  function dayTitleText(d: ({ day: string; checked: number } & Tally) | undefined, day: string): string {
    if (!d) return dayLabel(day);
    return `${dayLabel(day)} ${person ? '' : `zkontrolováno ${d.checked} ${plural(d.checked, 'návštěva', 'návštěvy', 'návštěv')} · `}${isNew ? `blokuje ${d.blocking} · s chybou ${otherRed(d)}` : `s chybou ${d.chyba}`} · k ověření ${d.overit}`;
  }

  function dayTitle(d: ({ day: string; checked: number } & Tally) | undefined, day: string): ReactNode {
    return (
      <>
        {dayLabel(day)}
        {d ? (
          <span className="ml-2 font-normal text-gray-500">
            {person ? '' : `zkontrolováno ${d.checked} ${plural(d.checked, 'návštěva', 'návštěvy', 'návštěv')} · `}
            {isNew ? `blokuje ${d.blocking} · s chybou ${otherRed(d)}` : `s chybou ${d.chyba}`} · k ověření {d.overit}
          </span>
        ) : null}
      </>
    );
  }

  function dataRow(r: ReadinessRow, blockingSection: boolean) {
    const e = r.event;
    const first = r.findings[0];
    const more = r.findings.slice(1);
    const people = peopleOf(r);
    const cust = [customerOf(r), e.customer.city].filter(Boolean).join(' · ');
    const click = (ev: MouseEvent<HTMLTableRowElement>) => {
      if ((ev.target as HTMLElement).closest('a,button')) return;
      if (window.getSelection()?.toString()) return; // the office copies names and numbers
      openEvent(e.id);
    };
    return (
      <tr key={e.id} className={`${rowH} cursor-pointer hover:bg-gray-50`} onClick={click}>
        <td className={`${padX} whitespace-nowrap tabular-nums ${blockingSection ? 'shadow-[inset_3px_0_0_0_#ef4444]' : ''}`}>{fmtTime(e.startsAt)}</td>
        <td className={`${padX} truncate`}>
          <Chip tone="slate" truncate title={e.typeLabel}>
            {e.typeLabel}
          </Chip>
        </td>
        <td className={`${padX} truncate whitespace-nowrap`} title={people || undefined}>
          {people || <span className="text-red-700">bez montéra</span>}
        </td>
        <td className={`${padX} truncate whitespace-nowrap`} title={cust}>
          <span className="font-medium text-gray-900">{customerOf(r)}</span>
          {e.customer.city ? <span className="text-gray-500"> · {e.customer.city}</span> : null}
        </td>
        <td className={`${padX} truncate whitespace-nowrap`} title={[e.orderId ? `#${e.orderId}` : '', e.complaintId ? `R#${e.complaintId}` : ''].filter(Boolean).join(' ') || undefined}>
          {e.orderId || e.complaintId ? (
            <>
              {e.orderId ? <ErpOrderLink orderId={e.orderId} /> : null}
              {e.complaintId ? <span className="ml-1 text-xs text-gray-500">R#{e.complaintId}</span> : null}
            </>
          ) : (
            <span className="text-gray-400">—</span>
          )}
        </td>
        <td className={`${padX} overflow-hidden whitespace-nowrap`}>
          {first ? (
            <div className="flex min-w-0 flex-nowrap items-center gap-1">
              <Chip tone={TONE[first.level]} title={first.fix ? `${first.label}\n${first.fix}` : first.label} truncate>
                {first.label}
              </Chip>
              {more.length > 0 && (
                <span className="shrink-0" title={more.map((f) => f.label).join('\n')}>
                  <Chip tone="gray">+{more.length}</Chip>
                </span>
              )}
            </div>
          ) : null}
        </td>
        <td className={`${padX} whitespace-nowrap text-right tabular-nums`}>{e.amountDue !== null && e.amountDue > 0 ? fmtAmount(e.amountDue) : '—'}</td>
        <td className={`${padX} whitespace-nowrap text-right`}>
          <button
            type="button"
            className={btnSmall}
            ref={(el) => {
              if (el) buttons.current.set(e.id, el);
              else buttons.current.delete(e.id);
            }}
            aria-label={`Detail: ${e.typeLabel} ${fmtTime(e.startsAt)} ${customerOf(r)}`}
            onClick={() => openEvent(e.id)}
          >
            Detail
          </button>
        </td>
      </tr>
    );
  }

  function sectionRows(title: string, groups: DayGroup[], count: number, blockingSection: boolean, tallies: Array<{ day: string; checked: number } & Tally>) {
    const head = isNew ? (
      <tr className={`${rowH} bg-gray-200`}>
        <td colSpan={COLS} className={`${padX} truncate whitespace-nowrap text-xs font-semibold uppercase tracking-wide ${blockingSection ? 'text-red-800' : 'text-gray-700'}`} title={`${title} · ${count}`}>
          {title} · {count}
        </td>
      </tr>
    ) : null;
    return (
      <>
        {head}
        {groups.map((g) => {
          const t = tallies.find((x) => x.day === g.day);
          return (
            <Fragment key={`${title}-${g.day}`}>
              <tr className={`${rowH} bg-gray-100`}>
                <td colSpan={COLS} className={`${padX} truncate whitespace-nowrap text-xs font-semibold text-gray-700`} title={dayTitleText(t, g.day)}>
                  {dayTitle(t, g.day)}
                </td>
              </tr>
              {g.rows.map((r) => dataRow(r, blockingSection))}
            </Fragment>
          );
        })}
      </>
    );
  }

  function table(v: NonNullable<typeof view>) {
    const blockCount = v.blockingGroups ? v.blockingGroups.reduce((s, g) => s + g.rows.length, 0) : 0;
    const otherCount = v.otherGroups.reduce((s, g) => s + g.rows.length, 0);
    const th = `${padX} whitespace-nowrap`;
    return (
      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className={`w-full table-fixed text-sm ${TABLE_MIN}`}>
          <colgroup>
            {COL_WIDTHS.map((w, i) => (
              <col key={i} style={w ? { width: w } : undefined} />
            ))}
          </colgroup>
          <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
            <tr className={rowH}>
              <th className={th}>Čas</th>
              <th className={th}>Druh</th>
              <th className={th}>Montér</th>
              <th className={th}>Zákazník</th>
              <th className={th}>Zakázka</th>
              <th className={th}>Co chybí</th>
              <th className={`${th} text-right`}>K úhradě</th>
              <th className={th}>
                <span className="sr-only">Detail</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {v.blockingGroups && blockCount > 0 && sectionRows(data?.blocking?.label ?? BLOCKING_TITLE, v.blockingGroups, blockCount, true, v.days)}
            {otherCount > 0 && sectionRows(all ? OTHER_TITLE_ALL : OTHER_TITLE, v.otherGroups, otherCount, false, v.days)}
          </tbody>
        </table>
      </div>
    );
  }

  function detail(r: ReadinessRow, v: NonNullable<typeof view>) {
    const e = r.event;
    const ids = r.hint ? r.hint.otherOrderIds : [];
    const idx = v.ordered.findIndex((x) => x.event.id === e.id);
    const prev = idx > 0 ? v.ordered[idx - 1] : null;
    const next = idx >= 0 && idx < v.ordered.length - 1 ? v.ordered[idx + 1] : null;
    const kind = r.blocks && data?.blocking ? data.blocking.kinds[r.blocks] : null;
    const claimVisit = e.type !== 'montaz';
    const addr = [e.customer.street, [e.customer.zipcode, e.customer.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const row = (label: string, content: ReactNode) => (
      <>
        <dt className="text-gray-500">{label}</dt>
        <dd className="min-w-0 text-gray-900">{content}</dd>
      </>
    );
    return (
      <Modal title={dialogTitle(r)} onClose={closeDialog} wide>
        <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-2 text-sm">
          {kind && row('Blokuje', <span className="font-medium text-red-700">{kind}</span>)}
          {row(
            'Zákazník',
            <>
              <p>{customerOf(r)}</p>
              {addr ? <p className="text-gray-600">{addr}</p> : null}
            </>,
          )}
          {row(
            'Montér',
            e.people.length === 0 ? (
              <span className="text-red-700">bez montéra</span>
            ) : (
              e.people.map((p) => (
                <p key={p.id}>
                  {p.name ?? `#${p.id}`}
                  <span className="text-gray-500"> ({p.source === 'assignment' ? 'přiřazen na zakázce' : 'vlastník'})</span>
                </p>
              ))
            ),
          )}
          {row(
            'Zakázka',
            e.orderId ? (
              <>
                <ErpOrderLink orderId={e.orderId} />
                {e.orderStatusLabel ? ` · ${e.orderStatusLabel}` : ''}
              </>
            ) : (
              '—'
            ),
          )}
          {(claimVisit || e.complaintId) && row('Reklamace', e.complaintId ? <ExtA href={erpClaimUrl(base, e.complaintId)}>{`R#${e.complaintId}`}</ExtA> : 'nepřiřazena')}
          {e.amountDue !== null && e.amountDue > 0 && row('K úhradě', fmtAmount(e.amountDue))}
          {e.note && row('Poznámka', e.note)}
          {(e.migrated || e.origin === 'zakazka') && row('Původ', [e.migrated ? 'převzato ze starého systému' : '', e.origin === 'zakazka' ? 'servis ze zakázky' : ''].filter(Boolean).join(' · '))}
          {row(
            'Nálezy',
            <ul className="space-y-2">
              {r.findings.map((f) => (
                <li key={f.code}>
                  <Chip tone={TONE[f.level]}>{f.label}</Chip>
                  {f.fix ? (
                    <p className="mt-1 text-xs text-gray-700">
                      <FixText text={f.fix} orderIds={ids} />
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>,
          )}
          {(erpEventUrl(base, e.id, e.day) || erpOrderUrl(base, e.orderId) || erpClaimUrl(base, e.complaintId)) && row(
            'Odkazy',
            <span className="inline-flex flex-wrap gap-x-3">
              <ExtA href={erpEventUrl(base, e.id, e.day)}>Událost v ERP</ExtA>
              <ExtA href={erpOrderUrl(base, e.orderId)}>Zakázka v ERP</ExtA>
              <ExtA href={erpClaimUrl(base, e.complaintId)}>Reklamace v ERP</ExtA>
            </span>,
          )}
        </dl>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className={`${btnSmall} ${prev ? '' : 'opacity-50'}`} aria-disabled={!prev} onClick={() => prev && openEvent(prev.event.id)}>
            Předchozí
          </button>
          <button type="button" className={`${btnSmall} ${next ? '' : 'opacity-50'}`} aria-disabled={!next} onClick={() => next && openEvent(next.event.id)}>
            Další
          </button>
        </div>
      </Modal>
    );
  }

  function body() {
    if (!data) return null;
    if (!data.available || !view) {
      return (
        <Alert tone="amber">
          <p>Kontrolu připravenosti se teď nepodařilo načíst, zkuste to za chvíli.</p>
          <button type="button" className={`${btnSmall} mt-2`} onClick={reload}>
            Zkusit znovu
          </button>
        </Alert>
      );
    }
    const strip = noBlockingStrip(data, view, filtered);
    const bs = view.blockingSummary;
    const counts = data.counts;
    const blockingTotal = data.blocking ? data.blocking.total : null;
    return (
      <div className={`space-y-4 ${loading ? 'opacity-60' : ''}`}>
        {data.testMode && <Alert tone="amber">Zkušební provoz: kontrolují se jen události vytvořené ručně v ERP, ostatní návštěvy se tu nezobrazují.</Alert>}
        {data.capped && <Alert tone="amber">Období má víc návštěv, než se kontroluje najednou. Zvolte kratší období.</Alert>}
        {data.checked === 0 ? (
          <Alert tone="gray">V období není žádná návštěva ke kontrole.</Alert>
        ) : (
          <>
            <div className="flex flex-wrap gap-2" aria-label="Dny">
              <Chip tone="slate" active={view.day === ''} onClick={() => set({ day: null })}>
                Vše · {view.totalAll}
              </Chip>
              {view.days
                .filter((d) => (person ? view.countOf(d) > 0 : d.checked > 0))
                .map((d) => (
                  <Chip
                    key={d.day}
                    tone={view.countOf(d) > 0 ? (d.chyba > 0 ? 'red' : 'amber') : 'emerald'}
                    active={view.day === d.day}
                    onClick={() => set({ day: view.day === d.day ? null : d.day })}
                    title={`Zkontrolováno ${d.checked}${isNew ? ` · nepůjde otevřít nebo uzavřít ${d.blocking} · s chybou ${otherRed(d)}` : ` · s chybou ${d.chyba}`} · k ověření ${d.overit}`}
                  >
                    {dayLabel(d.day)} · {view.countOf(d)}
                  </Chip>
                ))}
            </div>
            {strip && <Alert tone={strip.tone}>{strip.text}</Alert>}
            {bs && bs.total > 0 && (
              <p className="text-sm text-gray-800">
                <span className="font-semibold text-red-700">{data.blocking?.label ?? BLOCKING_TITLE}:</span> {bs.total} {plural(bs.total, 'návštěva', 'návštěvy', 'návštěv')} {view.day === '' ? ` (dnes ${bs.today}, zítra ${bs.tomorrow})` : ''}
                {bs.amountDue > 0 ? ` · k úhradě na nich ${fmtAmount(bs.amountDue)}` : ''} · Ostatní chyby: {bs.other}
              </p>
            )}
            {view.total === 0 ? (
              <Empty title={filtered || view.day ? 'Žádná návštěva neodpovídá filtru.' : 'Žádná návštěva s chybou.'}>
                Zkontrolováno {data.checked} {plural(data.checked, 'návštěva', 'návštěvy', 'návštěv')} od {fmtYmd(data.from)} do {fmtYmd(data.to)}.
                {!all && counts && counts.overit + counts.info > 0 ? ' Další návštěvy k ověření a informace zobrazíte volbou nahoře.' : ''}
              </Empty>
            ) : (
              table(view)
            )}
          </>
        )}
        <p className="text-xs text-gray-400">
          Zkontrolováno {data.checked} {plural(data.checked, 'návštěva', 'návštěvy', 'návštěv')} od {fmtYmd(data.from)} do {fmtYmd(data.to)}
          {counts ? `${blockingTotal !== null ? ` · nepůjde otevřít nebo uzavřít ${blockingTotal}` : ''} · s chybou ${blockingTotal !== null ? otherRed({ chyba: counts.chyba, blocking: blockingTotal }) : counts.chyba} · k ověření ${counts.overit} · informace ${counts.info}` : ''}. Data jsou nejvýše minutu stará; tlačítko Obnovit je načte znovu.
        </p>
      </div>
    );
  }

  // this page only: wide enough for the whole 77rem table in a 1280 px window with a classic scrollbar (the shared container steps to 64rem there)
  return (
    <main className="mx-auto w-full max-w-[96rem] px-3 py-8">
      <PageHeader title="Montéři (MVT): Připravenost montáží" subtitle="Naplánované návštěvy, ke kterým montér v aplikaci nedostane vše potřebné. Opravte v ERP před dnem návštěvy. Jen ke čtení." />
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-medium text-gray-700">Období</span>
            {WINDOWS.map((w) => (
              <Chip key={w} tone="slate" active={days === w} onClick={() => set({ days: w === DEFAULT_DAYS ? null : String(w) })}>
                {w === DEFAULT_DAYS ? 'Týden' : `${w} dní`}
              </Chip>
            ))}
          </div>
          <PersonSelect side="mvt" value={person} onChange={(v) => set({ person: v })} />
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={all} onChange={(e) => set({ level: e.target.checked ? 'vse' : null })} />
            i k ověření a informace
          </label>
          <DensityToggle density={density} onChange={setDensity} />
          <button type="button" className={btnSmall} onClick={reload}>
            Obnovit
          </button>
        </div>
        {error && <LoadError error={error} onRetry={reload} />}
        {!data && !error && <Skeleton />}
        {body()}
      </div>
      {openRow && view ? detail(openRow, view) : null}
    </main>
  );
}
