'use client';

import type { Form, FormsDto } from '@/lib/qualityTypes';
import { useQuality } from './QualityContext';
import { PREMIUM_TIERS } from './qualityLogic';
import { Card, NeedsForms } from './ui';

/** Jak hodnotíme — pravidla hodnocení + formuláře z /quality/forms. */
export function RulesClient() {
  return (
    <NeedsForms>
      <Rules />
    </NeedsForms>
  );
}

function Rules() {
  const { forms } = useQuality();
  const cfg = forms.data as FormsDto;
  return (
    <div className="space-y-5">
      <Card title="Prémiová škála">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {PREMIUM_TIERS.map((t) => (
            <div key={t.pct} className={`rounded-xl border p-3 ${t.pct === 0 ? 'border-rose-200 bg-rose-50' : t.pct === 100 ? 'border-emerald-200 bg-emerald-50' : 'border-gray-200 bg-gray-50'}`}>
              <p className="text-2xl font-bold text-gray-900">{t.label}</p>
              <p className="mt-1 text-sm text-gray-700">{t.rule}</p>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-gray-500">Průměr 80 % a víc bez nabídky v aspoň 80 % hovorů = 75 %. Hovory, kde nabídka nebyla vhodná, se do podílu nepočítají.</p>
      </Card>

      <Card title="Jak se boduje">
        <div className="grid gap-4 md:grid-cols-2">
          <ul className="space-y-1 text-sm text-gray-800">
            <li><span className="font-semibold">Splněno</span> = plné body</li>
            <li><span className="font-semibold">Částečně</span> = polovina bodů</li>
            <li><span className="font-semibold">Nesplněno</span> = 0 bodů</li>
            <li><span className="font-semibold">Plné body – nabídka nevhodná</span> (NA) = plné body, jen u kritérií nabídky jiného brandu / sítí</li>
          </ul>
          <ul className="space-y-1 text-sm text-gray-800">
            <li><span className="font-semibold">Splněno</span> = zazněly všechny body kritéria</li>
            <li><span className="font-semibold">Částečně</span> = chybí jeden bod</li>
            <li><span className="font-semibold">Nesplněno</span> = chybí dva a více bodů</li>
            <li>Hovor pod <span className="font-semibold">{cfg.low} %</span> je slabý (červeně). Nováček ({cfg.noviceDays} dní) je hodnocen mírněji.</li>
          </ul>
        </div>
      </Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <FormTable form={cfg.forms.in} offerCriteria={cfg.offerCriteria} />
        <FormTable form={cfg.forms.out} offerCriteria={cfg.offerCriteria} />
      </div>

      <Card title="Obecná pravidla">
        <ul className="list-disc space-y-1 pl-5 text-sm text-gray-800">
          <li>Oslovení zákazníka jménem je povinné aspoň 1× za hovor.</li>
          <li>Poděkování není povinné.</li>
          <li>Na pořadí jednotlivých bodů nezáleží.</li>
          <li>Hovorová čeština je v pořádku – strhává se jen za opakovaná parazitní slova.</li>
          <li>Prodej termínu se počítá jako prodej.</li>
          <li>AI nevidí zápis do systému – hodnotí jen to, co zazní v hovoru.</li>
          {cfg.combRole && <li>Role „{cfg.combRole}“ = kombinovaný hovor; příchozí kombinovaný hovor se hodnotí podle odchozího (prodejního) formuláře.</li>}
        </ul>
      </Card>

      <Card title="Povinná nabídka jiného brandu nebo sítí">
        <ul className="list-disc space-y-1 pl-5 text-sm text-gray-800">
          <li>V každém hovoru má zaznít nabídka jiného brandu nebo sítí – stačí jedna možnost.</li>
          <li>U Malujemeee se počítá i Efekt rosy.</li>
          <li>
            Dosah brandů: <span className="font-medium">Malujemeee</span> Ostrava, Brno, Olomouc, Praha + 5 km · <span className="font-medium">Pokládameee</span> Ostrava + 10 km ·{' '}
            <span className="font-medium">Žaluzieee</span> všude.
          </li>
          <li>Když nabídka nebyla vhodná (např. zákazník je mimo dosah), kritérium dostane plné body a hovor se do podílu nabídek nepočítá.</li>
          <li>U navolávače, kombinovaného hovoru a odchozích hovorů Malujemeee je nabídka vždy vhodná.</li>
        </ul>
      </Card>
    </div>
  );
}

function FormTable({ form, offerCriteria }: { form: Form; offerCriteria: string[] }) {
  return (
    <Card title={form.name} className="p-0">
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-3 py-2">Kategorie / kritérium</th>
              <th className="px-3 py-2 text-right">Max</th>
            </tr>
          </thead>
          <tbody>
            {form.cats.map((cat) => (
              <CategoryRows key={cat.n} cat={cat} offerCriteria={offerCriteria} />
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function CategoryRows({ cat, offerCriteria }: { cat: Form['cats'][number]; offerCriteria: string[] }) {
  return (
    <>
      <tr className="border-t border-gray-200 bg-gray-50/60">
        <td className="px-3 py-2 font-semibold text-gray-900">
          {cat.n}
          {cat.goal && <span className="block text-xs font-normal text-gray-500">{cat.goal}</span>}
        </td>
        <td className="px-3 py-2 text-right font-semibold text-gray-900">{cat.w} %</td>
      </tr>
      {cat.crit.map((c) => (
        <tr key={c.id} className="border-t border-gray-100 align-top">
          <td className="py-1.5 pl-6 pr-3 text-gray-800">
            {c.n}
            {offerCriteria.includes(c.id) && <span className="ml-1 text-xs text-emerald-700">(nabídka – může být NA)</span>}
            {c.d && <span className="block text-xs text-gray-500">{c.d}</span>}
          </td>
          <td className="px-3 py-1.5 text-right text-gray-700">{c.max} %</td>
        </tr>
      ))}
    </>
  );
}
