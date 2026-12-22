'use client';

import { useMemo, useState } from 'react';
import type { CoachingDto, FormsDto, OperatorDto, OperatorStatsDto } from '@/lib/qualityTypes';
import { CoachingBlock, isCoachingOutdated, latestCoachingByOperator } from './CoachingBlock';
import { useQuality } from './QualityContext';
import { errorMessage, qualityApi } from './qualityApi';
import { fmtPct, formatDateCs, monthLabel, round1 } from './qualityLogic';
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, BarList, Card, ErrorBox, INPUT, LABEL, LoadingBox, NeedsForms, Spinner, Tag } from './ui';
import { useLoad } from './useLoad';

const loadStats = () => qualityApi.operatorStats();
const loadCoaching = () => qualityApi.coaching();
const loadUnassigned = () => qualityApi.unassignedOperators();

export function TeamsClient() {
  return (
    <NeedsForms>
      <Teams />
    </NeedsForms>
  );
}

function Teams() {
  const { forms, operators, evaluations, teams } = useQuality();
  const cfg = forms.data as FormsDto;
  const stats = useLoad(loadStats);
  const coaching = useLoad(loadCoaching);
  const unassigned = useLoad(loadUnassigned);
  const [coachingOverride, setCoachingOverride] = useState<Record<string, CoachingDto>>({});
  const [tab, setTab] = useState<string | null>(null);
  const [teamRun, setTeamRun] = useState<{ current: string | null; done: number; total: number; errors: string[] } | null>(null);

  const ops = useMemo(() => operators.data ?? [], [operators.data]);
  const statsByName = useMemo(() => new Map((stats.data ?? []).map((s) => [s.name, s])), [stats.data]);
  const coachMap = useMemo(() => {
    const m = latestCoachingByOperator(coaching.data);
    for (const [k, v] of Object.entries(coachingOverride)) m.set(k, v);
    return m;
  }, [coaching.data, coachingOverride]);
  const unassignedNames = useMemo(() => (unassigned.data ?? []).filter((n) => !ops.some((o) => o.name === n)), [unassigned.data, ops]);

  const activeTeam = tab && teams.includes(tab) ? tab : teams[0];
  const members = ops.filter((o) => o.team === activeTeam).sort((a, b) => a.name.localeCompare(b.name, 'cs'));
  const isNone = activeTeam === cfg.noneTeam;

  const refreshAll = () => {
    operators.reload();
    stats.reload();
    unassigned.reload();
    coaching.reload();
    evaluations.reload();
  };

  const setCoaching = (c: CoachingDto) => setCoachingOverride((m) => ({ ...m, [c.operator]: c }));

  const runTeam = async () => {
    const names = [...members.map((m) => m.name), ...(isNone ? unassignedNames : [])].filter((n) => {
      const count = statsByName.get(n)?.count ?? 0;
      return count > 0 && isCoachingOutdated(coachMap.get(n), count);
    });
    if (names.length === 0) {
      setTeamRun({ current: null, done: 0, total: 0, errors: [] });
      return;
    }
    const errors: string[] = [];
    for (let i = 0; i < names.length; i++) {
      setTeamRun({ current: names[i], done: i, total: names.length, errors: [...errors] });
      try {
        setCoaching(await qualityApi.createCoaching(names[i]));
      } catch (e) {
        errors.push(`${names[i]}: ${errorMessage(e)}`);
      }
    }
    setTeamRun({ current: null, done: names.length, total: names.length, errors });
  };

  if (operators.error && !operators.data) return <ErrorBox onRetry={operators.reload}>Soupisku se nepodařilo načíst: {operators.error}</ErrorBox>;
  if (!operators.data) return <LoadingBox>Načítám soupisku operátorů…</LoadingBox>;

  return (
    <div className="space-y-5">
      <AddOperatorForm teams={teams} defaultTeam={activeTeam} onAdded={refreshAll} />

      {stats.error && <ErrorBox onRetry={stats.reload}>Statistiky operátorů se nepodařilo načíst: {stats.error}</ErrorBox>}
      {coaching.error && <ErrorBox onRetry={coaching.reload}>Analýzy pro TL se nepodařilo načíst: {coaching.error}</ErrorBox>}

      <div className="-mx-4 overflow-x-auto px-4">
        <div className="flex min-w-max gap-1" role="tablist" aria-label="Týmy">
          {teams.map((t) => {
            const count = ops.filter((o) => o.team === t).length + (t === cfg.noneTeam ? unassignedNames.length : 0);
            const alert = t === cfg.noneTeam && unassignedNames.length > 0;
            const active = t === activeTeam;
            return (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t)}
                className={`flex items-center gap-2 rounded-t-lg border px-3 py-1.5 text-sm font-semibold ${active ? 'border-gray-300 border-b-white bg-white text-[#1E8449]' : 'border-transparent bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
              >
                {t}
                <span className={`rounded-full px-1.5 text-[11px] ${alert ? 'bg-rose-600 text-white' : 'bg-gray-200 text-gray-700'}`}>{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      <Card
        title={
          <span>
            Tým {activeTeam}
            {cfg.teamNotes[activeTeam] && <span className="ml-2 text-sm font-normal text-gray-500">– {cfg.teamNotes[activeTeam]}</span>}
          </span>
        }
        right={
          <button type="button" onClick={() => void runTeam()} disabled={teamRun?.current != null || stats.loading} className={`${BTN_SECONDARY} flex items-center gap-2`}>
            {teamRun?.current != null && <Spinner />}
            {teamRun?.current != null ? `Píšu analýzu: ${teamRun.current} (${teamRun.done + 1}/${teamRun.total})` : 'Analýza pro celý tým'}
          </button>
        }
      >
        {teamRun && teamRun.current == null && (
          <p className="mb-3 text-sm text-gray-600">
            {teamRun.total === 0 ? 'Všechny analýzy v týmu jsou aktuální.' : `Hotovo: ${teamRun.total - teamRun.errors.length} z ${teamRun.total} analýz.`}
            {teamRun.errors.length > 0 && <span className="block text-rose-700">{teamRun.errors.join(' · ')}</span>}
          </p>
        )}
        {members.length === 0 && !(isNone && unassignedNames.length > 0) && <p className="text-sm text-gray-500">V týmu zatím nikdo není.</p>}
        <div className="space-y-4">
          {members.map((op) => (
            <MemberCard
              key={`${op.id}|${op.name}|${op.team}|${op.novice}|${op.noviceSince}|${op.homeOffice}`}
              op={op}
              teams={teams}
              stats={statsByName.get(op.name)}
              coaching={coachMap.get(op.name)}
              busyExternally={teamRun?.current === op.name}
              onCoaching={setCoaching}
              onChanged={refreshAll}
            />
          ))}
          {isNone && unassignedNames.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-semibold text-rose-700">Operátoři z hodnocení, kteří nejsou v soupisce ({unassignedNames.length})</p>
              <div className="space-y-3">
                {unassignedNames.map((name) => (
                  <UnassignedRow key={name} name={name} teams={teams.filter((t) => t !== cfg.noneTeam)} stats={statsByName.get(name)} onAssigned={refreshAll} />
                ))}
              </div>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

function AddOperatorForm({ teams, defaultTeam, onAdded }: { teams: string[]; defaultTeam: string; onAdded: () => void }) {
  const [name, setName] = useState('');
  const [team, setTeam] = useState<string | null>(null);
  const [novice, setNovice] = useState(false);
  const [ho, setHo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const effTeam = team ?? defaultTeam;

  const add = async () => {
    if (!name.trim()) {
      setError('Vyplňte jméno.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await qualityApi.createOperator({ name: name.trim(), team: effTeam, novice, homeOffice: ho });
      setName('');
      setNovice(false);
      setHo(false);
      onAdded();
    } catch (e) {
      setError(errorMessage(e, 'Operátora se nepodařilo přidat.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Přidat operátora">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[200px] flex-1">
          <label className={LABEL} htmlFor="op-name">Jméno</label>
          <input id="op-name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void add()} className={`${INPUT} w-full`} placeholder="Jméno a příjmení (jak je v Daktele)" />
        </div>
        <div>
          <label className={LABEL} htmlFor="op-team">Tým</label>
          <select id="op-team" value={effTeam} onChange={(e) => setTeam(e.target.value)} className={INPUT}>
            {teams.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-1.5 pb-2 text-sm text-gray-700">
          <input type="checkbox" checked={novice} onChange={(e) => setNovice(e.target.checked)} /> Nováček
        </label>
        <label className="flex items-center gap-1.5 pb-2 text-sm text-gray-700">
          <input type="checkbox" checked={ho} onChange={(e) => setHo(e.target.checked)} /> Home office
        </label>
        <button type="button" onClick={() => void add()} disabled={busy} className={BTN_PRIMARY}>
          {busy ? 'Přidávám…' : 'Přidat'}
        </button>
      </div>
      {error && (
        <div className="mt-3">
          <ErrorBox>{error}</ErrorBox>
        </div>
      )}
    </Card>
  );
}

function StatsLine({ stats }: { stats: OperatorStatsDto | undefined }) {
  if (!stats || stats.count === 0) return <p className="text-sm text-gray-500">Zatím bez hodnocení.</p>;
  const offerPct = stats.offerTotal > 0 ? (stats.offerOk / stats.offerTotal) * 100 : null;
  return (
    <p className="text-sm text-gray-700">
      {stats.count} hodnocení · ⌀ <span className="font-semibold">{fmtPct(stats.avg)}</span> · nabídka {fmtPct(offerPct)}
      {stats.offerMissing > 0 && <span className="font-semibold text-rose-700"> (chybí {stats.offerMissing}×)</span>}
    </p>
  );
}

function StatsDetail({ stats }: { stats: OperatorStatsDto | undefined }) {
  if (!stats || stats.count === 0) return null;
  const lost = stats.lost.filter((l) => l.lost > 0).slice(0, 3);
  const m = stats.month;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">Nejvíc bodů ztrácí</p>
        <BarList
          empty="Neztrácí body."
          rows={lost.map((l) => ({
            key: l.id,
            label: (
              <span>
                {l.n} <span className="text-xs text-gray-400">({l.t === 'in' ? 'příchozí' : 'odchozí'})</span>
              </span>
            ),
            value: l.max > 0 ? (l.lost / l.max) * 100 : 0,
            valueLabel: `−${round1(l.lost).toLocaleString('cs-CZ')} b./hovor`,
            danger: true,
            sub: `nesplněno ${l.fail}× · částečně ${l.part}× · max ${l.max} %`,
          }))}
        />
      </div>
      {m && (
        <div
          className={`rounded-lg border p-2 text-sm ${m.diff > 0 ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : m.diff < 0 ? 'border-rose-300 bg-rose-50 text-rose-900' : 'border-gray-200 bg-gray-50 text-gray-800'}`}
        >
          <p className="font-semibold">
            {m.diff > 0
              ? `ZLEPŠENÍ oproti minulému měsíci: +${fmtPct(m.diff)}`
              : m.diff < 0
                ? `Zhoršení oproti minulému měsíci: −${fmtPct(Math.abs(m.diff))}`
                : 'Beze změny oproti minulému měsíci'}
          </p>
          <p className="mt-0.5 text-xs opacity-80">
            {monthLabel(m.cur.k)}: ⌀ {fmtPct(m.cur.avg)} ({m.cur.c}×{m.cur.op != null ? `, nabídka ${fmtPct(m.cur.op)}` : ''}) · {monthLabel(m.prev.k)}: ⌀ {fmtPct(m.prev.avg)} ({m.prev.c}×
            {m.prev.op != null ? `, nabídka ${fmtPct(m.prev.op)}` : ''})
          </p>
          {m.up.length > 0 && (
            <p className="mt-1 text-xs">
              <span className="font-semibold">Zlepšil(a) se: </span>
              {m.up.map((u) => `${u.n} (+${round1(u.d)})`).join(', ')}
            </p>
          )}
          {m.down.length > 0 && (
            <p className="mt-0.5 text-xs">
              <span className="font-semibold">Zhoršil(a) se: </span>
              {m.down.map((u) => `${u.n} (${round1(u.d)})`).join(', ')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function MemberCard({
  op,
  teams,
  stats,
  coaching,
  busyExternally,
  onCoaching,
  onChanged,
}: {
  op: OperatorDto;
  teams: string[];
  stats: OperatorStatsDto | undefined;
  coaching: CoachingDto | undefined;
  busyExternally: boolean;
  onCoaching: (c: CoachingDto) => void;
  onChanged: () => void;
}) {
  const [name, setName] = useState(op.name);
  const [team, setTeam] = useState(op.team);
  const [novice, setNovice] = useState(op.novice);
  const [noviceSince, setNoviceSince] = useState(op.noviceSince);
  const [ho, setHo] = useState(op.homeOffice);
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!name.trim()) {
      setError('Jméno nesmí být prázdné.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await qualityApi.patchOperator(op.id, {
        name: name.trim() !== op.name ? name.trim() : undefined,
        team,
        novice,
        noviceSince: novice ? noviceSince : undefined,
        homeOffice: ho,
      });
      setBusy(false);
      onChanged();
    } catch (e) {
      setError(errorMessage(e, 'Změny se nepodařilo uložit.'));
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await qualityApi.deleteOperator(op.id);
      onChanged();
    } catch (e) {
      setError(errorMessage(e, 'Operátora se nepodařilo odebrat.'));
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-gray-200 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold text-gray-900">{op.name}</p>
        {op.isNoviceNow && <Tag className="border-amber-400 bg-amber-50 text-amber-900">Nováček{op.noviceUntil ? ` do ${formatDateCs(op.noviceUntil)}` : ''}</Tag>}
        {op.homeOffice && <Tag className="border-sky-300 bg-sky-50 text-sky-900">HO</Tag>}
      </div>
      <div className="mt-1">
        <StatsLine stats={stats} />
      </div>
      <div className="mt-3 space-y-3">
        <StatsDetail stats={stats} />
        <CoachingBlock operator={op.name} coaching={coaching} evalCount={stats?.count ?? 0} onCreated={onCoaching} externalBusy={busyExternally} />
      </div>
      <details className="mt-3">
        <summary className="cursor-pointer text-xs font-medium text-gray-500 hover:text-gray-700">Upravit člena</summary>
        <div className="mt-2 flex flex-wrap items-end gap-3 rounded-lg bg-gray-50 p-3">
          <div className="min-w-[180px] flex-1">
            <label className={LABEL}>Jméno</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className={`${INPUT} w-full`} />
          </div>
          <div>
            <label className={LABEL}>Tým</label>
            <select value={team} onChange={(e) => setTeam(e.target.value)} className={INPUT}>
              {teams.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-1.5 pb-2 text-sm text-gray-700">
            <input type="checkbox" checked={novice} onChange={(e) => setNovice(e.target.checked)} /> Nováček
          </label>
          {novice && (
            <div>
              <label className={LABEL}>od</label>
              <input type="date" value={noviceSince} onChange={(e) => setNoviceSince(e.target.value)} className={INPUT} />
            </div>
          )}
          <label className="flex items-center gap-1.5 pb-2 text-sm text-gray-700">
            <input type="checkbox" checked={ho} onChange={(e) => setHo(e.target.checked)} /> Home office
          </label>
          <button type="button" onClick={() => void save()} disabled={busy} className={BTN_PRIMARY}>
            {busy ? 'Ukládám…' : 'Uložit'}
          </button>
          {confirmRemove ? (
            <span className="flex items-center gap-2 text-sm text-rose-900">
              Odebrat ze soupisky? (hodnocení zůstanou)
              <button type="button" onClick={() => void remove()} disabled={busy} className="rounded bg-rose-600 px-2 py-0.5 text-xs font-semibold text-white hover:bg-rose-700">
                Ano, odebrat
              </button>
              <button type="button" onClick={() => setConfirmRemove(false)} className="text-xs underline">
                Ne
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmRemove(true)} className={BTN_DANGER}>
              Odebrat
            </button>
          )}
        </div>
        {name.trim() !== op.name && <p className="mt-1 text-xs text-amber-700">Přejmenování přepíše jméno i ve všech hodnoceních.</p>}
        {error && (
          <div className="mt-2">
            <ErrorBox>{error}</ErrorBox>
          </div>
        )}
      </details>
    </div>
  );
}

function UnassignedRow({ name, teams, stats, onAssigned }: { name: string; teams: string[]; stats: OperatorStatsDto | undefined; onAssigned: () => void }) {
  const [team, setTeam] = useState(teams[0] ?? '');
  const [novice, setNovice] = useState(false);
  const [ho, setHo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const assign = async () => {
    setBusy(true);
    setError(null);
    try {
      await qualityApi.createOperator({ name, team, novice, homeOffice: ho });
      onAssigned();
    } catch (e) {
      setError(errorMessage(e, 'Přiřazení se nezdařilo.'));
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-gray-900">{name}</p>
          <StatsLine stats={stats} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={team} onChange={(e) => setTeam(e.target.value)} className={INPUT} aria-label="Tým">
            {teams.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1 text-sm text-gray-700">
            <input type="checkbox" checked={novice} onChange={(e) => setNovice(e.target.checked)} /> Nováček
          </label>
          <label className="flex items-center gap-1 text-sm text-gray-700">
            <input type="checkbox" checked={ho} onChange={(e) => setHo(e.target.checked)} /> HO
          </label>
          <button type="button" onClick={() => void assign()} disabled={busy || !team} className={BTN_PRIMARY}>
            {busy ? 'Přiřazuji…' : 'Přiřadit'}
          </button>
        </div>
      </div>
      {error && (
        <div className="mt-2">
          <ErrorBox>{error}</ErrorBox>
        </div>
      )}
    </div>
  );
}
