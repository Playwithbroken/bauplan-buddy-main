import type { WorkspaceItem } from "@/domain/workspace";

export const APPOINTMENT_STATUSES = ["Geplant", "Erledigt", "Abgesagt"] as const;

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export function getAppointmentSummary(appointments: WorkspaceItem[]) {
  return {
    planned: appointments.filter((item) => item.status === "Geplant").length,
    completed: appointments.filter((item) => item.status === "Erledigt").length,
    canceled: appointments.filter((item) => item.status === "Abgesagt").length,
    linked: appointments.filter((item) => item.projectId || item.customerId).length,
  };
}
