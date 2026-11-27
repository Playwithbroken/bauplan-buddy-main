import { useState } from 'react';
import { ManagementEvidencePanel } from '@/components/dashboard/ManagementEvidencePanel';

export default function CentralProjectRevenueView({ projectId, organizationId }: { projectId: string; organizationId: string }) {
  const currentYear = Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Europe/Berlin' }).format(new Date()));
  const [year, setYear] = useState(currentYear);
  return <section aria-label="Ausgangsrechnungen des Bauvorhabens" className="space-y-4">
    <label className="flex flex-wrap items-center gap-2 text-sm font-medium">
      Rechnungsjahr
      <select value={year} onChange={event => setYear(Number(event.target.value))}
        className="min-h-11 rounded-md border bg-background px-3">
        {Array.from({ length: currentYear - 1999 }, (_, index) => currentYear - index).map(value => <option key={value}>{value}</option>)}
      </select>
    </label>
    <ManagementEvidencePanel key={year} organizationId={organizationId} projectId={projectId} year={year} kind="billed" />
  </section>;
}
