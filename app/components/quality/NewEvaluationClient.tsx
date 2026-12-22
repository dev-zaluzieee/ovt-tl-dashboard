'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { CreateEvaluationBody, Dir } from '@/lib/qualityTypes';
import { useQuality } from './QualityContext';
import { errorMessage, qualityApi } from './qualityApi';
import { DIR_LABEL } from './qualityLogic';
import { BTN_PRIMARY, Card, ErrorBox, INPUT, LABEL, NeedsForms, Spinner } from './ui';

/** Nové hodnocení — vložený přepis (nebo .txt) → POST /quality/evaluations → detail. */
export function NewEvaluationClient() {
  return (
    <NeedsForms>
      <NewEvaluationForm />
    </NeedsForms>
  );
}

function NewEvaluationForm() {
  const router = useRouter();
  const { forms, operators, roster, evaluations } = useQuality();
  const cfg = forms.data!;
  const [transcript, setTranscript] = useState('');
  const [dir, setDir] = useState<Dir>('in');
  const [brand, setBrand] = useState('');
  const [role, setRole] = useState('');
  const [operator, setOperator] = useState('');
  const [customer, setCustomer] = useState('');
  const [phone, setPhone] = useState('');
  const [date, setDate] = useState('');
  const [externalCallId, setExternalCallId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const op = roster.get(operator.trim());
  const roleOptions = cfg.roles[dir] ?? [];

  const onFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setTranscript(String(reader.result ?? ''));
    reader.onerror = () => setError('Soubor se nepodařilo načíst.');
    reader.readAsText(file, 'utf-8');
  };

  const submit = async () => {
    if (transcript.trim().length < 20) {
      setError('Vložte přepis hovoru.');
      return;
    }
    setSubmitting(true);
    setError(null);
    const body: CreateEvaluationBody = { transcript: transcript.trim(), dir };
    if (brand) body.brand = brand;
    if (role) body.role = role;
    if (operator.trim()) body.operator = operator.trim();
    if (customer.trim()) body.customer = customer.trim();
    if (phone.trim()) body.phone = phone.trim();
    if (date) body.date = date;
    if (externalCallId.trim()) body.externalCallId = externalCallId.trim();
    try {
      const ev = await qualityApi.createEvaluation(body);
      evaluations.reload();
      // Detail polls while the evaluation is processing and shows the result.
      router.push(`/hodnoceni-hovoru/${encodeURIComponent(ev.id)}`);
    } catch (e) {
      setError(errorMessage(e, 'Hodnocení se nepodařilo spustit.'));
      setSubmitting(false);
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
      <Card title="Přepis hovoru">
        <textarea
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          rows={18}
          placeholder="Sem vložte přepis hovoru (operátor / zákazník)…"
          className={`${INPUT} w-full font-mono text-xs leading-relaxed`}
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
          <label className="cursor-pointer rounded-md border border-gray-300 bg-white px-2 py-1 font-medium text-gray-700 hover:bg-gray-50">
            Nahrát .txt
            <input type="file" accept=".txt,text/plain" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          <span>{transcript.length.toLocaleString('cs-CZ')} znaků</span>
        </div>
      </Card>

      <Card title="Údaje o hovoru">
        <p className="mb-3 text-xs text-gray-500">Všechna pole jsou nepovinná — co chybí, AI zjistí z přepisu.</p>
        <div className="space-y-3">
          <div>
            <label className={LABEL} htmlFor="q-dir">Typ hovoru</label>
            <select
              id="q-dir"
              value={dir}
              onChange={(e) => {
                setDir(e.target.value as Dir);
                setRole('');
              }}
              className={`${INPUT} w-full`}
            >
              <option value="in">{DIR_LABEL.in}</option>
              <option value="out">{DIR_LABEL.out}</option>
            </select>
          </div>
          <div>
            <label className={LABEL} htmlFor="q-brand">Značka</label>
            <select id="q-brand" value={brand} onChange={(e) => setBrand(e.target.value)} className={`${INPUT} w-full`}>
              <option value="">— zjistit z přepisu —</option>
              {cfg.brands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={LABEL} htmlFor="q-role">Role</label>
            <select id="q-role" value={role} onChange={(e) => setRole(e.target.value)} className={`${INPUT} w-full`}>
              {roleOptions.length === 0 && <option value="">—</option>}
              {roleOptions.map(([v, l]) => (
                <option key={v || '_'} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={LABEL} htmlFor="q-op">Operátor</label>
            <input id="q-op" list="q-operators" value={operator} onChange={(e) => setOperator(e.target.value)} className={`${INPUT} w-full`} placeholder="Jméno operátora" />
            <datalist id="q-operators">
              {(operators.data ?? []).map((o) => (
                <option key={o.id} value={o.name}>
                  {o.team}
                </option>
              ))}
            </datalist>
            {op && (
              <p className="mt-1 text-xs text-gray-600">
                Tým {op.team}
                {op.isNoviceNow && <span className="ml-1 font-semibold text-amber-700">· nováček – mírnější hodnocení</span>}
              </p>
            )}
          </div>
          <div>
            <label className={LABEL} htmlFor="q-cust">Zákazník</label>
            <input id="q-cust" value={customer} onChange={(e) => setCustomer(e.target.value)} className={`${INPUT} w-full`} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={LABEL} htmlFor="q-phone">Telefon</label>
              <input id="q-phone" value={phone} onChange={(e) => setPhone(e.target.value)} className={`${INPUT} w-full`} inputMode="tel" />
            </div>
            <div>
              <label className={LABEL} htmlFor="q-date">Datum</label>
              <input id="q-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${INPUT} w-full`} />
            </div>
          </div>
          <div>
            <label className={LABEL} htmlFor="q-ext">ID hovoru</label>
            <input id="q-ext" value={externalCallId} onChange={(e) => setExternalCallId(e.target.value)} className={`${INPUT} w-full`} placeholder="ID z Daktely" />
          </div>
          {error && <ErrorBox>{error}</ErrorBox>}
          <button type="button" onClick={() => void submit()} disabled={submitting} className={`${BTN_PRIMARY} flex w-full items-center justify-center gap-2 py-2`}>
            {submitting && <Spinner />}
            {submitting ? 'Odesílám…' : 'Vyhodnotit pomocí AI'}
          </button>
        </div>
      </Card>
    </div>
  );
}
