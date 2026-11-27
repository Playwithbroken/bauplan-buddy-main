import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { LayoutWithSidebar } from '@/components/LayoutWithSidebar';
import PersonalAgenda from '@/components/dashboard/PersonalAgenda';
import { Button } from '@/components/ui/button';
export default function CentralCalendar() {
  const { user } = useAuth(); const location = useLocation();
  const projectId = typeof location.state?.projectId === 'string' ? location.state.projectId : undefined;
  return <LayoutWithSidebar breadcrumbItems={[{ label: 'Termine' }]}><main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
    <header><h1 className="text-2xl font-semibold">Zentrale Terminplanung</h1><p className="mt-2 text-sm text-muted-foreground">Persönliche Tagesagenda, Mitarbeiterzuordnung und nachvollziehbarer Terminstatus.</p></header>
    {user?.organizationId && user.status === 'ACTIVE' && ['ADMIN', 'MANAGER'].includes(user.role) && <Button asChild variant="outline"><Link to="/week-plan">Wochenplan öffnen</Link></Button>}
    {user?.organizationId && ['ADMIN', 'MANAGER', 'USER'].includes(user.role) ? <PersonalAgenda full initialProjectId={projectId} /> : <p>Für diesen Bereich ist ein aktives Firmenkonto mit Terminberechtigung erforderlich.</p>}
  </main></LayoutWithSidebar>;
}
