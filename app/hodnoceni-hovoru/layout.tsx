import { AppLayout } from '@/app/components/shell/AppLayout';
import { QualityProvider } from '../components/quality/QualityContext';
import { QualityTabs } from '../components/quality/QualityTabs';

/**
 * Hodnocení hovorů — AI hodnocení kvality hovorů podle formuláře
 * (příchozí / odchozí) + kontrola nabídky jiného brandu nebo sítí.
 * Data z player backendu (modul quality) přes /api/calls/quality/*.
 */
export default function QualityLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppLayout>
      <main className="container mx-auto px-4 py-6">
        <div className="mb-4">
          <h1 className="text-3xl font-bold text-[#1E8449]">Hodnocení hovorů</h1>
          <p className="mt-2 text-gray-600">
            AI hodnotí přepis hovoru podle formuláře a kontroluje nabídku jiného brandu nebo sítí.
          </p>
        </div>
        <QualityProvider>
          <QualityTabs />
          {children}
        </QualityProvider>
      </main>
    </AppLayout>
  );
}
