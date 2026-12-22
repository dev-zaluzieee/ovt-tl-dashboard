'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { EvaluationDto, FocusAnswer, FocusStateDto } from '@/lib/qualityTypes';
import { useQuality } from './QualityContext';
import { POLL_MS, errorMessage, qualityApi } from './qualityApi';
import { addMonths, currentMonthKey, fmtPct, formatDateCs, isDone, monthKey, monthLabel } from './qualityLogic';
import { BTN_PRIMARY, BTN_SECONDARY, BarList, Card, ErrorBox, INPUT, LABEL, LoadingBox, Spinner } from './ui';

const MAX_QUESTIONS = 15;

/** Zaměření měsíce — vlastní otázky, které AI zodpoví u každého hovoru měsíce. */
export function FocusClient() {
  const router = useRouter();
  const { evaluations, teams } = useQuality();
  const [month, setMonth] = useState(currentMonthKey);
  const [team, setTeam] = useState('');
  const [loaded, setLoaded] = useState<{ month: string; data: FocusStateDto } | null>(null);
  const [loadError, setLoadError] = useState<{ month: string; msg: string } | null>(null);
  const [tick, setTick] = useState(0);
  const [draft, setDraft] = useState<{ key: string; title: string; questions: string } | null>(null);
  const [busy, setBusy] = useState<'save' | 'run' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const months = useMemo(() => {
    const cur = currentMonthKey();
    const s = new Set<string>([cur, addMonths(cur, 1)]);
    for (const e of evaluations.data ?? []) if (/^\d{4}-\d{2}/.test(e.date)) s.add(monthKey(e.date));
    return [...s].sort().reverse();
  }, [evaluations.data]);

  useEffect(() => {
    let cancelled = false;
    qualityApi.focus(month).then(
      (data) => {
        if (!cancelled) setLoaded({ month, data });
      },
      (e: unknown) => {
        if (!cancelled) setLoadError({ month, msg: errorMessage(e, 'Zaměření se nepodařilo načíst.') });
      }
    );
    return () => {
      cancelled = true;
    };
  }, [month, tick]);

  const state = loaded?.month === month ? loaded.data : null;
  const error = loadError?.month === month && !state ? loadError.msg : null;

  useEffect(() => {
    if (!state?.running) return;
    const t = setTimeout(() => setTick((x) => x + 1), POLL_MS);
    return () => clearTimeout(t);
  }, [state]);

  const draftKey = `${month}|${state?.focus?.updatedAt ?? ''}`;
  const form =
    draft && draft.key === draftKey
      ? draft
      : { key: draftKey, title: state?.focus?.title ?? '', questions: (state?.focus?.questions ?? []).map((q) => q.text).join('\n') };
  const questionLines = form.questions
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const dirty = draft != null && draft.key === draftKey;

  const monthEvs = useMemo(
    () => (evaluations.data ?? []).filter((e) => isDone(e) && monthKey(e.date) === month && (!team || e.team === team)),
    [evaluations.data, month, team]
  );

  const save = async () => {
    if (questionLines.length > MAX_QUESTIONS) {
      setActionError(`Maximálně ${MAX_QUESTIONS} otázek.`);
      return;
    }
    setBusy('save');
    setActionError(null);
    try {
      const data = await qualityApi.saveFocus(month, form.title.trim(), questionLines);
      setLoaded({ month, data });
      setDraft(null);
    } catch (e) {
      setActionError(errorMessage(e, 'Zaměření se nepodařilo uložit.'));
    } finally {
      setBusy(null);
    }
  };

  const run = async () => {
    setBusy('run');
    setActionError(null);
    try {
      const data = await qualityApi.runFocus(month);
      setLoaded({ month, data });
    } catch (e) {
      setActionError(errorMessage(e, 'Vyhodnocení se nepodařilo spustit.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className={LABEL} htmlFor="f-month">Měsíc</label>
          <select id="f-month" value={month} onChange={(e) => setMonth(e.target.value)} className={INPUT}>
            {months.map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL} htmlFor="f-team">Statistiky pro tým</label>
          <select id="f-team" value={team} onChange={(e) => setTeam(e.target.value)} className={INPUT}>
            <option value="">Všechny týmy</option>
            {teams.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && <ErrorBox onRetry={() => setTick((x) => x + 1)}>{error}</ErrorBox>}
      {!state && !error && <LoadingBox>Načítám zaměření měsíce…</LoadingBox>}

      {state && (
        <>
          <Card title={`Zaměření – ${monthLabel(month)}`}>
            <div className="space-y-3">
              <div>
                <label className={LABEL} htmlFor="f-title">Název zaměření</label>
                <input id="f-title" value={form.title} onChange={(e) => setDraft({ ...form, title: e.target.value })} className={`${INPUT} w-full`} placeholder="např. Prodej termínu a nabídka sítí" />
              </div>
              <div>
                <label className={LABEL} htmlFor="f-q">Otázky (jedna na řádek, max {MAX_QUESTIONS})</label>
                <textarea
                  id="f-q"
                  value={form.questions}
                  onChange={(e) => setDraft({ ...form, questions: e.target.value })}
                  rows={6}
                  className={`${INPUT} w-full`}
                  placeholder={'Nabídl operátor konkrétní termín zaměření?\nZeptal se operátor na rozměry oken?'}
                />
                <p className={`mt-1 text-xs ${questionLines.length > MAX_QUESTIONS ? 'text-rose-700' : 'text-gray-500'}`}>
                  {questionLines.length} {questionLines.length === 1 ? 'otázka' : questionLines.length >= 2 && questionLines.length <= 4 ? 'otázky' : 'otázek'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => void save()} disabled={busy != null || !dirty} className={BTN_SECONDARY}>
                  {busy === 'save' ? 'Ukládám…' : 'Uložit zaměření'}
                </button>
                <button
                  type="button"
                  onClick={() => void run()}
                  disabled={busy != null || state.running || !state.focus || state.focus.questions.length === 0 || dirty}
                  className={`${BTN_PRIMARY} flex items-center gap-2`}
                  title={dirty ? 'Nejdřív uložte zaměření.' : undefined}
                >
                  {(state.running || busy === 'run') && <Spinner />}
                  {state.running ? 'Vyhodnocuji…' : 'Vyhodnotit hovory měsíce'}
                </button>
                {state.running && state.progress && (
                  <span className="text-sm text-gray-600">
                    {state.progress.done} / {state.progress.total} hovorů
                  </span>
                )}
                {dirty && <span className="text-xs text-amber-700">Neuložené změny.</span>}
              </div>
              {state.running && state.progress && state.progress.total > 0 && (
                <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                  <div className="h-full bg-[#1E8449] transition-all" style={{ width: `${(state.progress.done / state.progress.total) * 100}%` }} />
                </div>
              )}
              {actionError && <ErrorBox>{actionError}</ErrorBox>}
              <p className="text-xs text-gray-500">
                Vyhodnocení projde dokončená hodnocení měsíce, která ještě nemají odpovědi. Změna otázek se projeví u nově vyhodnocených hovorů.
              </p>
            </div>
          </Card>

          {state.focus && state.focus.questions.length > 0 && (
            <div className="space-y-4">
              <p className="text-sm text-gray-600">
                {monthEvs.length} dokončených hodnocení v měsíci{team ? ` (tým ${team})` : ''}.
              </p>
              {state.focus.questions.map((q, i) => (
                <QuestionPanel
                  key={q.id}
                  index={i + 1}
                  text={q.text}
                  evs={monthEvs}
                  answers={state.answers}
                  questionId={q.id}
                  onOpen={(e) => router.push(`/hodnoceni-hovoru/${encodeURIComponent(e.id)}`)}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

interface Tally {
  ano: number;
  ne: number;
  nelze: number;
  none: number;
}

function tally(evs: EvaluationDto[], answers: FocusStateDto['answers'], qid: string): Tally {
  const t: Tally = { ano: 0, ne: 0, nelze: 0, none: 0 };
  for (const e of evs) {
    const a = answers[e.id]?.[qid]?.a;
    if (a === 'ano') t.ano++;
    else if (a === 'ne') t.ne++;
    else if (a === 'nelze') t.nelze++;
    else t.none++;
  }
  return t;
}

function yesPct(t: Tally): number | null {
  return t.ano + t.ne > 0 ? (t.ano / (t.ano + t.ne)) * 100 : null;
}

function QuestionPanel({
  index,
  text,
  evs,
  answers,
  questionId,
  onOpen,
}: {
  index: number;
  text: string;
  evs: EvaluationDto[];
  answers: FocusStateDto['answers'];
  questionId: string;
  onOpen: (e: EvaluationDto) => void;
}) {
  const t = tally(evs, answers, questionId);
  const pct = yesPct(t);
  const groupBy = (key: (e: EvaluationDto) => string) => {
    const map = new Map<string, EvaluationDto[]>();
    for (const e of evs) {
      const k = key(e) || '—';
      map.set(k, [...(map.get(k) ?? []), e]);
    }
    return [...map.entries()]
      .map(([k, list]) => ({ k, t: tally(list, answers, questionId) }))
      .filter((r) => r.t.ano + r.t.ne > 0)
      .map((r) => ({ ...r, pct: yesPct(r.t) ?? 0 }))
      .sort((a, b) => a.pct - b.pct);
  };
  const byTeam = groupBy((e) => e.team);
  const byOp = groupBy((e) => e.operator);
  const noes = evs
    .filter((e) => answers[e.id]?.[questionId]?.a === 'ne')
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 10);

  return (
    <Card>
      <div className="flex flex-wrap items-start gap-4">
        <div className={`text-4xl font-bold tabular-nums ${pct != null && pct < 50 ? 'text-rose-600' : 'text-gray-900'}`}>{pct == null ? '—' : fmtPct(pct)}</div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-gray-900">
            {index}. {text}
          </p>
          <p className="mt-0.5 text-sm text-gray-600">
            ano v {t.ano} z {t.ano + t.ne} hovorů · nelze posoudit {t.nelze}× · nevyhodnoceno {t.none}×
          </p>
        </div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Podle týmu</p>
          <BarList rows={byTeam.map((r) => ({ key: r.k, label: r.k, value: r.pct, danger: r.pct < 50, sub: `ano ${r.t.ano} z ${r.t.ano + r.t.ne}` }))} empty="Zatím bez odpovědí." />
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Podle operátora</p>
          <BarList rows={byOp.map((r) => ({ key: r.k, label: r.k, value: r.pct, danger: r.pct < 50, sub: `ano ${r.t.ano} z ${r.t.ano + r.t.ne}` }))} empty="Zatím bez odpovědí." />
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Hovory s odpovědí „ne“</p>
          {noes.length === 0 ? (
            <p className="text-sm text-gray-500">Žádné.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {noes.map((e) => {
                const a: FocusAnswer | undefined = answers[e.id]?.[questionId];
                return (
                  <li key={e.id}>
                    <button type="button" onClick={() => onOpen(e)} className="block w-full px-1 py-1.5 text-left hover:bg-gray-50">
                      <p className="text-sm">
                        <span className="font-medium text-gray-900">{e.operator || '—'}</span>
                        <span className="text-gray-500"> · {formatDateCs(e.date)}{e.customer ? ` · ${e.customer}` : ''}</span>
                      </p>
                      {a?.quote && <p className="text-xs italic text-gray-600">„{a.quote}“</p>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}
