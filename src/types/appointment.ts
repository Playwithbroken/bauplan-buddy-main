import type { RecurrencePattern } from "@/services/recurrenceService";
import type { EmailRecipient } from "@/types/email";

export interface AppointmentFormData {
  title: string;
  description: string;
  type: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  projectId: string;
  attendees: string[];
  teamMembers: string[];
  equipment: string[];
  priority: string;
  customerNotification: boolean;
  reminderTime: string;
  recurrencePattern?: RecurrencePattern;
  isRecurring?: boolean;
  emailNotifications: {
    enabled: boolean;
    sendInvitations: boolean;
    sendReminders: boolean;
    recipients: EmailRecipient[];
    customMessage?: string;
  };
}

export type { StoredAppointment as Appointment } from "@/services/appointmentService";
