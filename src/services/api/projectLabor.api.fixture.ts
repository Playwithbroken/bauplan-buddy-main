import type { ProjectLaborReport } from './projectLabor.api';
export function laborFixture(): ProjectLaborReport {
  return { schemaVersion: 2, source: 'central_project_labor', scope: 'PROJECT', organizationId: 'org-a',
    project: { id: 'p1', name: 'Laborprojekt', number: 'P1' }, generatedAt: '2026-10-04T10:00:00.000Z', asOfDate: '2026-10-04',
    approvedMinutes: 485, pendingMinutes: 60, approvedLaborCost: '286.96', currency: 'EUR', entries: [
      { id: 't1', projectId: 'p1', taskId: null, employeeId: 'e1', employeeName: 'Labor Monteur', workDate: '2026-10-03', minutes: 485,
        activity: 'Geländer montiert', status: 'APPROVED', version: 2, createdAt: '2026-10-03T10:00:00Z', approvedAt: '2026-10-04T09:00:00Z',
        cancelledAt: null, cancellationReason: null, hourlyCostRate: '35.50', laborCost: '286.96', currency: 'EUR' },
      { id: 't2', projectId: 'p1', taskId: null, employeeId: 'e1', employeeName: 'Labor Monteur', workDate: '2026-10-02', minutes: 60,
        activity: 'Offene Nacharbeit', status: 'PENDING', version: 1, createdAt: '2026-10-03T10:00:00Z', approvedAt: null,
        cancelledAt: null, cancellationReason: null, hourlyCostRate: null, laborCost: null, currency: null },
    ] };
}
