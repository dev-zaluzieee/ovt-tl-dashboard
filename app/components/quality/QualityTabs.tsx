'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const BASE = '/hodnoceni-hovoru';

const TABS: { href: string; label: string }[] = [
  { href: BASE, label: 'Nové hodnocení' },
  { href: `${BASE}/seznam`, label: 'Uložená hodnocení' },
  { href: `${BASE}/statistiky`, label: 'Statistiky' },
  { href: `${BASE}/tymy`, label: 'Týmy' },
  { href: `${BASE}/zamereni`, label: 'Zaměření měsíce' },
  { href: `${BASE}/pravidla`, label: 'Jak hodnotíme' },
];

const SUB_PAGES = new Set(TABS.map((t) => t.href));

function isActive(pathname: string, href: string): boolean {
  if (href === BASE) return pathname === BASE;
  // Evaluation detail (/hodnoceni-hovoru/<id>) belongs to "Uložená hodnocení".
  if (href === `${BASE}/seznam` && pathname.startsWith(`${BASE}/`) && !SUB_PAGES.has(pathname)) return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function QualityTabs() {
  const pathname = usePathname();
  return (
    <nav className="-mx-4 mb-5 overflow-x-auto border-b border-gray-200 px-4" aria-label="Hodnocení hovorů">
      <ul className="flex min-w-max gap-1">
        {TABS.map((t) => {
          const active = isActive(pathname, t.href);
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                className={`-mb-px inline-block border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                  active ? 'border-[#1E8449] text-[#1E8449]' : 'border-transparent text-gray-600 hover:text-gray-900'
                }`}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
