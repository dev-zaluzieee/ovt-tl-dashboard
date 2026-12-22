'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type {
  CritResult,
  CritStatus,
  Dir,
  EvaluationDto,
  FormsDto,
  Offer,
  OfferStatus,
} from '@/lib/qualityTypes';
import { useQuality } from './QualityContext';
import { POLL_MS, errorMessage, qualityApi } from './qualityApi';
import {
  DIR_LABEL,
  STAGE_LABEL,
  categoryScore,
  computeScore,
  fmtPct,
  formOf,
  formatDateCs,
  formatPhone,
  round1,
} from './qualityLogic';
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, Card, ErrorBox, INPUT, LABEL, LoadingBox, NeedsForms, Segmented, Spinner, Tag } from './ui';

export const CRIT_OPTIONS: { value: CritStatus; label: string; activeClass: string }[] = [
  { value: 'PASSED', label: 'Splněno', activeClass: 'bg-gray-800 text-white' },
  { value: 'PARTIALLY_PASSED', label: 'Částečně', activeClass: 'bg-gray-400 text-white' },
  { value: 'FAILED', label: 'Nesplněno', activeClass: 'bg-rose-600 text-white' },
];
const NA_OPTION = { value: 'NA' as CritStatus, label: 'Plné body – nabídka nevhodná', activeClass: 'bg-emerald-600 text-white' };

const OFFER_OPTIONS: { value: OfferStatus; label: string; activeClass: string }[] = [
  { value: 'made', label: 'Zazněla', activeClass: 'bg-gray-800 text-white' },
  { value: 'missing', label: 'Chybí', activeClass: 'bg-rose-600 text-white' },
  { value: 'not_suitable', label: 'Nebyla vhodná', activeClass: 'bg-emerald-600 text-white' },
];

interface Draft {
  /** ev.updatedAt the draft was started from — a newer server version discards it. */
  base: string;
  results: Record<string, CritResult>;
  offer: Offer | null;
  summary: string;
  strengths: string;
  improvements: string;
}

function draftFrom(ev: EvaluationDto): Draft {
  return {
    base: ev.updatedAt,
    results: ev.results ?? {},
    offer: ev.offer,
    summary: ev.summary ?? '',
    strengths: ev.strengths ?? '',
    improvements: ev.improvements ?? '',
  };
}

export function EvaluationDetailClient({ id }: { id: string }) {
  return (
    <NeedsForms>
      <Detail id={id} />
    </NeedsForms>
  );
}

function Detail({ id }: { id: string }) {
  const { forms } = useQuality();
  const cfg = forms.data!;
  const [ev, setEv] = useState<EvaluationDto | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    qualityApi.getEvaluation(id).then(
      (d) => {
        if (cancelled) return;
        setEv(d);
        setLoadError(null);
      },
      (e: unknown) => {
        if (!cancelled) setLoadError(errorMessage(e, 'Hodnocení se nepodařilo načíst.'));
      }
    );
    return () => {
      cancelled = true;
    };
  }, [id, tick]);

  // Poll while the AI is still working.
  useEffect(() => {
    if (ev?.status !== 'processing') return;
    const t = setTimeout(() => setTick((x) => x + 1), POLL_MS);
    return () => clearTimeout(t);
  }, [ev]);

  if (loadError && !ev) return <ErrorBox onRetry={() => setTick((x) => x + 1)}>{loadError}</ErrorBox>;
  if (!ev) return <LoadingBox>Načítám hodnocení…</LoadingBox>;

  return <DetailBody key={ev.id} ev={ev} cfg={cfg} onUpdate={(next) => setEv((prev) => ({ ...next, transcript: next.transcript ?? prev?.transcript }))} />;
}

function DetailBody({ ev, cfg, onUpdate }: { ev: EvaluationDto; cfg: FormsDto; onUpdate: (ev: EvaluationDto) => void }) {
  const router = useRouter();
  const { evaluations } = useQuality();
  const [draftState, setDraftState] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<'reeval' | 'delete' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [reeval, setReeval] = useState<{ dir: Dir; brand: string; role: string } | null>(null);

  const draft = draftState && draftState.base === ev.updatedAt ? draftState : draftFrom(ev);
  const dirty = draftState != null && draftState.base === ev.updatedAt;
  const form = formOf(cfg, ev);
  const score = ev.status === 'done' ? computeScore(form, draft.results) : ev.score;
  const reevalOpts = reeval ?? { dir: ev.dir, brand: ev.brand, role: ev.role };

  const update = (patch: Partial<Omit<Draft, 'base'>>) => {
    setDraftState({ ...draft, ...patch, base: ev.updatedAt });
    setSavedAt(null);
  };

  const setCrit = (critId: string, patch: Partial<CritResult>) => {
    const prev = draft.results[critId] ?? { status: 'FAILED' as CritStatus, quote: '', comment: '' };
    update({ results: { ...draft.results, [critId]: { ...prev, ...patch } } });
  };

  const setOfferStatus = (status: OfferStatus) => {
    const base = draft.offer ?? { status, made: false, what: '', quote: '', comment: '' };
    const results = { ...draft.results };
    // Same rule as the backend: not_suitable → offer criteria get NA (full points), back → FAILED.
    for (const cat of form.cats) {
      for (const c of cat.crit) {
        if (!cfg.offerCriteria.includes(c.id)) continue;
        const r = results[c.id] ?? { status: 'FAILED' as CritStatus, quote: '', comment: '' };
        if (status === 'not_suitable') results[c.id] = { ...r, status: 'NA' };
        else if (r.status === 'NA') results[c.id] = { ...r, status: 'FAILED' };
      }
    }
    update({ offer: { ...base, status, made: status === 'made' }, results });
  };

  const save = async () => {
    setSaving(true);
    setActionError(null);
    try {
      const next = await qualityApi.patchEvaluation(ev.id, {
        results: draft.results,
        offer: draft.offer,
        summary: draft.summary,
        strengths: draft.strengths,
        improvements: draft.improvements,
      });
      setDraftState(null);
      onUpdate(next);
      setSavedAt(new Date().toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' }));
      evaluations.reload();
    } catch (e) {
      setActionError(errorMessage(e, 'Uložení se nezdařilo.'));
    } finally {
      setSaving(false);
    }
  };

  const reevaluate = async () => {
    if (dirty && !window.confirm('Máte neuložené změny. Přehodnocením se zahodí. Pokračovat?')) return;
    setBusy('reeval');
    setActionError(null);
    try {
      const next = await qualityApi.reevaluate(ev.id, {
        dir: reevalOpts.dir,
        brand: reevalOpts.brand || undefined,
        role: reevalOpts.role,
      });
      setDraftState(null);
      setReeval(null);
      onUpdate(next);
      evaluations.reload();
    } catch (e) {
      setActionError(errorMessage(e, 'Přehodnocení se nepodařilo spustit.'));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy('delete');
    setActionError(null);
    try {
      await qualityApi.deleteEvaluation(ev.id);
      evaluations.reload();
      router.push('/hodnoceni-hovoru/seznam');
    } catch (e) {
      setActionError(errorMessage(e, 'Smazání se nezdařilo.'));
      setBusy(null);
    }
  };

  const low = cfg.low;
  const roleOptions = cfg.roles[reevalOpts.dir] ?? [];
  const meta: React.ReactNode[] = [];
  if (ev.customer) meta.push(ev.customer);
  if (ev.phone) meta.push(formatPhone(ev.phone));
  meta.push(form.name);
  if (ev.brand) meta.push(ev.brand);
  if (ev.role) meta.push(ev.role);
  if (ev.date) meta.push(formatDateCs(ev.date));
  if (ev.externalCallId) meta.push(`ID ${ev.externalCallId}`);

  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      {ev.status === 'done' && (
        <button type="button" onClick={() => void save()} disabled={!dirty || saving} className={BTN_PRIMARY}>
          {saving ? 'Ukládám…' : 'Uložit změny'}
        </button>
      )}
      <details className="relative">
        <summary className={`${BTN_SECONDARY} cursor-pointer list-none`}>Přehodnotit AI</summary>
        <div className="absolute right-0 z-20 mt-1 w-72 space-y-2 rounded-lg border border-gray-200 bg-white p-3 shadow-lg">
          <div>
            <label className={LABEL}>Typ hovoru</label>
            <select value={reevalOpts.dir} onChange={(e) => setReeval({ ...reevalOpts, dir: e.target.value as Dir, role: '' })} className={`${INPUT} w-full`}>
              <option value="in">{DIR_LABEL.in}</option>
              <option value="out">{DIR_LABEL.out}</option>
            </select>
          </div>
          <div>
            <label className={LABEL}>Značka</label>
            <select value={reevalOpts.brand} onChange={(e) => setReeval({ ...reevalOpts, brand: e.target.value })} className={`${INPUT} w-full`}>
              <option value="">— zjistit z přepisu —</option>
              {cfg.brands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={LABEL}>Role</label>
            <select value={reevalOpts.role} onChange={(e) => setReeval({ ...reevalOpts, role: e.target.value })} className={`${INPUT} w-full`}>
              {roleOptions.map(([v, l]) => (
                <option key={v || '_'} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <button type="button" onClick={() => void reevaluate()} disabled={busy != null || ev.status === 'processing'} className={`${BTN_PRIMARY} w-full`}>
            {busy === 'reeval' ? 'Spouštím…' : 'Přehodnotit'}
          </button>
        </div>
      </details>
      {confirmDelete ? (
        <span className="flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-sm text-rose-900">
          Opravdu smazat?
          <button type="button" onClick={() => void remove()} disabled={busy != null} className="rounded bg-rose-600 px-2 py-0.5 text-xs font-semibold text-white hover:bg-rose-700">
            {busy === 'delete' ? 'Mažu…' : 'Ano, smazat'}
          </button>
          <button type="button" onClick={() => setConfirmDelete(false)} className="text-xs underline">
            Ne
          </button>
        </span>
      ) : (
        <button type="button" onClick={() => setConfirmDelete(true)} className={BTN_DANGER}>
          Smazat
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <Link href="/hodnoceni-hovoru/seznam" className="text-sm text-gray-600 hover:text-[#1E8449]">
        ← Uložená hodnocení
      </Link>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            {ev.status === 'done' ? (
              <div className={`text-5xl font-bold tabular-nums ${score < low ? 'text-rose-600' : 'text-gray-900'}`}>{fmtPct(score)}</div>
            ) : (
              <div className="text-5xl font-bold text-gray-300">—</div>
            )}
            <div className="min-w-0">
              <p className="font-semibold text-gray-900">
                {ev.operator || 'Neznámý operátor'}
                {ev.team && <span className="font-normal text-gray-500"> (Tým {ev.team})</span>}
                {ev.novice && (
                  <Tag className="ml-2 border-amber-400 bg-amber-50 text-amber-900" title="Nováček – mírnější hodnocení">
                    Nováček
                  </Tag>
                )}
              </p>
              <p className="mt-0.5 text-sm text-gray-600">→ {meta.join(' · ')}</p>
              {ev.status === 'done' && round1(score) !== round1(ev.score) && (
                <p className="mt-0.5 text-xs text-amber-700">Uložené skóre {fmtPct(ev.score)} – po uložení {fmtPct(score)}</p>
              )}
            </div>
          </div>
          {actions}
        </div>
        {dirty && <p className="mt-2 text-xs font-medium text-amber-700">Máte neuložené změny.</p>}
        {savedAt && !dirty && <p className="mt-2 text-xs text-emerald-700">Uloženo v {savedAt}.</p>}
        {actionError && (
          <div className="mt-3">
            <ErrorBox>{actionError}</ErrorBox>
          </div>
        )}
      </Card>

      {ev.status === 'processing' && (
        <LoadingBox>
          AI hodnotí hovor{ev.stage ? ` – ${STAGE_LABEL[ev.stage] ?? ev.stage}` : ''}… obvykle to trvá do minuty. Stránka se obnoví sama.
        </LoadingBox>
      )}
      {ev.status === 'skipped' && (
        <LoadingBox>
          {ev.errorMessage || 'Nehodnoceno – interní hovor nebo hovor bez zákazníka.'} Pokud to nesedí, použijte „Přehodnotit AI“.
        </LoadingBox>
      )}
      {ev.status === 'error' && (
        <ErrorBox>
          Hodnocení selhalo: {ev.errorMessage || 'neznámá chyba'}. Zkuste „Přehodnotit AI“.
        </ErrorBox>
      )}

      {ev.status === 'done' && (
        <>
          <OfferBox offer={draft.offer} onStatus={setOfferStatus} />

          <div className="grid gap-4 md:grid-cols-3">
            <TextBlock label="Shrnutí" value={draft.summary} onChange={(v) => update({ summary: v })} />
            <TextBlock label="Silné stránky" value={draft.strengths} onChange={(v) => update({ strengths: v })} />
            <TextBlock label="Co zlepšit" value={draft.improvements} onChange={(v) => update({ improvements: v })} />
          </div>

          {form.cats.map((cat) => {
            const s = categoryScore(cat, draft.results);
            return (
              <Card
                key={cat.n}
                title={
                  <span>
                    {cat.n}
                    {cat.goal && <span className="ml-2 text-xs font-normal text-gray-500">{cat.goal}</span>}
                  </span>
                }
                right={
                  <span className="text-sm font-semibold tabular-nums text-gray-700">
                    {round1(s.got).toLocaleString('cs-CZ')} / {round1(s.max).toLocaleString('cs-CZ')}
                  </span>
                }
              >
                <ul className="divide-y divide-gray-100">
                  {cat.crit.map((c) => {
                    const r = draft.results[c.id];
                    const isOffer = cfg.offerCriteria.includes(c.id);
                    return (
                      <li key={c.id} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-gray-900">
                              {c.n} <span className="ml-1 text-xs font-normal text-gray-500">max {c.max} %</span>
                            </p>
                            {c.d && <p className="mt-0.5 text-xs text-gray-500">{c.d}</p>}
                          </div>
                          <Segmented size="xs" options={isOffer ? [...CRIT_OPTIONS, NA_OPTION] : CRIT_OPTIONS} value={r?.status} onChange={(v) => setCrit(c.id, { status: v })} />
                        </div>
                        {r?.quote && <blockquote className="mt-2 border-l-4 border-gray-300 pl-3 text-sm italic text-gray-700">„{r.quote}“</blockquote>}
                        <textarea
                          value={r?.comment ?? ''}
                          onChange={(e) => setCrit(c.id, { comment: e.target.value })}
                          rows={2}
                          placeholder="Komentář"
                          className={`${INPUT} mt-2 w-full text-xs`}
                        />
                      </li>
                    );
                  })}
                </ul>
              </Card>
            );
          })}
        </>
      )}

      {ev.transcript && (
        <details className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
          <summary className="cursor-pointer text-sm font-semibold text-gray-900">Přepis hovoru</summary>
          <pre className="mt-3 max-h-[60vh] overflow-y-auto whitespace-pre-wrap rounded-lg bg-gray-50 p-3 font-mono text-xs leading-relaxed text-gray-700">{ev.transcript}</pre>
        </details>
      )}

      {ev.status === 'processing' && (
        <p className="flex items-center gap-2 text-xs text-gray-400">
          <Spinner /> Kontroluji stav každé 3 s…
        </p>
      )}
    </div>
  );
}

function TextBlock({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <label className={LABEL}>{label}</label>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={6} className={`${INPUT} w-full text-sm`} />
    </div>
  );
}

function OfferBox({ offer, onStatus }: { offer: Offer | null; onStatus: (s: OfferStatus) => void }) {
  const status = offer?.status ?? null;
  const tone =
    status === 'missing'
      ? 'border-rose-300 bg-rose-50 text-rose-900'
      : status === 'not_suitable'
        ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
        : 'border-gray-200 bg-gray-50 text-gray-900';
  const title =
    status === 'missing'
      ? 'CHYBÍ nabídka jiného brandu nebo sítí'
      : status === 'not_suitable'
        ? 'Nabídka nebyla, ale nebyla vhodná'
        : status === 'made'
          ? 'Nabídka jiného brandu / sítí zazněla'
          : 'Nabídka jiného brandu / sítí nebyla posouzena';
  return (
    <div className={`rounded-2xl border p-4 ${tone}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{title}</p>
          {offer?.what && <p className="mt-1 text-sm">Nabídnuto: {offer.what}</p>}
          {offer?.quote && <blockquote className="mt-2 border-l-4 border-current/30 pl-3 text-sm italic opacity-90">„{offer.quote}“</blockquote>}
          {offer?.comment && <p className="mt-1 text-sm opacity-80">{offer.comment}</p>}
        </div>
        <Segmented options={OFFER_OPTIONS} value={status} onChange={onStatus} />
      </div>
    </div>
  );
}
