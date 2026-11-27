import type { ProjectBufferPlan, ProjectRisk, WorkspaceItem } from "@/domain/workspace";

export const emptyProjectBufferPlan: ProjectBufferPlan = {
  phaseDays: 0,
  deliveryDays: 0,
  projectDays: 0,
  capacityHours: 0,
  managementReserveDays: 0,
};

const dayMs = 86_400_000;
function calendarDelay(planned?: string, actual?: string) {
  if (!planned || !actual || actual <= planned) return 0;
  return Math.max(0, Math.ceil((new Date(`${actual}T12:00:00Z`).getTime() - new Date(`${planned}T12:00:00Z`).getTime()) / dayMs));
}

export function phaseNeedsDelayAction(phase: { plannedStart: string; plannedEnd: string; actualStart?: string; actualEnd?: string; status: string }) {
  return phase.status === "Blockiert" || calendarDelay(phase.plannedStart, phase.actualStart) > 0 || calendarDelay(phase.plannedEnd, phase.actualEnd) > 0;
}

export function assessProjectRisk(project: WorkspaceItem) {
  const buffers = project.projectBuffers ?? emptyProjectBufferPlan;
  const openRisks = (project.projectRisks ?? []).filter((risk) => risk.status !== "Erledigt");
  const phaseDelayDays = (project.projectPhases ?? []).reduce(
    (sum, phase) => sum + Math.max(calendarDelay(phase.plannedStart, phase.actualStart), calendarDelay(phase.plannedEnd, phase.actualEnd)), 0,
  );
  const riskDays = (categories: ProjectRisk["category"][]) => openRisks
    .filter((risk) => categories.includes(risk.category))
    .reduce((sum, risk) => sum + risk.impactDays, 0);
  const deliveryExposureDays = riskDays(["delivery"]);
  const projectExposureDays = riskDays(["technical", "weather", "external"]);
  const capacityExposureHours = openRisks
    .filter((risk) => risk.category === "capacity")
    .reduce((sum, risk) => sum + risk.impactHours, 0);
  const phaseRemaining = buffers.phaseDays - phaseDelayDays;
  const deliveryRemaining = buffers.deliveryDays - deliveryExposureDays;
  const projectRemaining = buffers.projectDays - projectExposureDays;
  const capacityRemaining = buffers.capacityHours - capacityExposureHours;
  const uncoveredDays = Math.max(0, -phaseRemaining) + Math.max(0, -deliveryRemaining) + Math.max(0, -projectRemaining);
  const reserveRemaining = buffers.managementReserveDays - uncoveredDays;
  const warnings = [
    ...(phaseRemaining < 0 ? [`Phasenpuffer um ${Math.abs(phaseRemaining)} Tage ueberzogen.`] : []),
    ...(deliveryRemaining < 0 ? [`Lieferpuffer um ${Math.abs(deliveryRemaining)} Tage ueberzogen.`] : []),
    ...(projectRemaining < 0 ? [`Projektpuffer um ${Math.abs(projectRemaining)} Tage ueberzogen.`] : []),
    ...(capacityRemaining < 0 ? [`Kapazitaetspuffer um ${Math.abs(capacityRemaining)} Stunden ueberzogen.`] : []),
    ...(reserveRemaining < 0 ? ["Endtermin gefaehrdet: Auch die Managementreserve reicht nicht aus."] : []),
    ...openRisks.filter((risk) => risk.level === "Kritisch").map((risk) => `Kritisches Risiko: ${risk.title}`),
  ];
  return { phaseDelayDays, deliveryExposureDays, projectExposureDays, capacityExposureHours, phaseRemaining, deliveryRemaining, projectRemaining, capacityRemaining, managementReserveDays: buffers.managementReserveDays, reserveRemaining, warnings, endDateAtRisk: reserveRemaining < 0 };
}
