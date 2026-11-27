import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import CentralProjectTasks from '@/components/project/CentralProjectTasks';
import { DialogSafetyProvider } from '@/components/ui/dialog-safety';
import { useAuth } from '@/contexts/AuthContext';
import { taskIdentifier } from '@/services/api/projectTasks.api';
import { readWeekPlanReturn } from '@/domain/weekPlanNavigation';

export default function CentralProjectPlan() {
  const { projectId } = useParams();
  const { user } = useAuth();
  const [params] = useSearchParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const validId = taskIdentifier(projectId) ? projectId : '';

  if (!validId || !user?.organizationId || user.status !== 'ACTIVE' || !['ADMIN', 'MANAGER', 'USER'].includes(user.role)) {
    return <p role="alert" className="p-4">Der Projektplan ist für dieses Konto nicht verfügbar.</p>;
  }

  const selected = params.getAll('task');
  const targetTaskId = selected.length === 1 && taskIdentifier(selected[0]) ? selected[0] : undefined;
  const weekPlan = ['ADMIN', 'MANAGER'].includes(user.role) ? readWeekPlanReturn(state, user.organizationId, user.id) : null;
  const backToWeek = weekPlan ? () => navigate(weekPlan.separateWindow ? `/week-plan/window/${weekPlan.start}` : '/week-plan',
    { state: { weekPlan }, replace: true }) : undefined;
  return <main id="main-content" className="dialog-container min-h-screen space-y-4 bg-background p-3 text-foreground sm:p-6">
    <DialogSafetyProvider open>
      {() => <CentralProjectTasks projectId={validId} separateWindow targetTaskId={targetTaskId} onBackToWeek={backToWeek} />}
    </DialogSafetyProvider>
  </main>;
}
