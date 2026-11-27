import { useState } from "react";
import type { StoredAppointment } from "@/services/appointmentService";
import type { RecurrenceEditChoice } from "@/components/RecurrenceEditDialog";

export function useCalendarSimplePageState() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(
    new Date(),
  );
  const [activeView, setActiveView] = useState("month");
  const [activeTab, setActiveTab] = useState("calendar");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedResource, setSelectedResource] = useState("all");
  const [selectedProject, setSelectedProject] = useState("all");
  const [resourceFilter, setResourceFilter] = useState("all");
  const [showAppointmentDialog, setShowAppointmentDialog] = useState(false);
  const [editingAppointment, setEditingAppointment] =
    useState<StoredAppointment | null>(null);
  const [viewingAppointment, setViewingAppointment] =
    useState<StoredAppointment | null>(null);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [showRecurrenceEditDialog, setShowRecurrenceEditDialog] =
    useState(false);
  const [recurrenceAppointmentToEdit, setRecurrenceAppointmentToEdit] =
    useState<StoredAppointment | null>(null);
  const [recurrenceActionType, setRecurrenceActionType] = useState<
    "edit" | "delete"
  >("edit");

  const projects = [
    {
      id: "PRJ-2024-001",
      name: "Wohnhaus München",
      customer: "Familie Müller",
      status: "active",
      progress: 65,
    },
    {
      id: "PRJ-2024-002",
      name: "Bürogebäude Berlin",
      customer: "TechCorp GmbH",
      status: "active",
      progress: 30,
    },
    {
      id: "PRJ-2024-003",
      name: "Dachsanierung Hamburg",
      customer: "Hausverwaltung Nord",
      status: "planning",
      progress: 10,
    },
    {
      id: "PRJ-2024-004",
      name: "Neubau Einfamilienhaus Dresden",
      customer: "Familie Schmidt",
      status: "quote",
      progress: 5,
    },
  ];

  const staticEvents = [
    {
      id: "EVT-001",
      title: "Baustellenbesichtigung Müller",
      project: "Wohnhaus München",
      projectId: "PRJ-2024-001",
      customer: "Familie Müller",
      type: "site-visit",
      date: new Date(2024, 2, 15, 10, 0),
      endDate: new Date(2024, 2, 15, 12, 0),
      location: "Musterstraße 12, München",
      attendees: ["Hans Müller", "Bauleiter Schmidt"],
      assignedTeam: ["TM-001"],
      assignedEquipment: ["EQ-002"],
      description: "Gemeinsame Begehung des Rohbaus mit dem Kunden",
      status: "confirmed",
      priority: "high",
      isMilestone: false,
      isRecurring: false,
      isMaster: false,
      isOccurrence: false,
      seriesId: null,
      masterId: null,
      recurrencePattern: undefined,
    },
    {
      id: "EVT-002",
      title: "Materiallieferung Beton",
      project: "Bürogebäude Berlin",
      projectId: "PRJ-2024-002",
      customer: "TechCorp GmbH",
      type: "delivery",
      date: new Date(2024, 2, 18, 8, 0),
      endDate: new Date(2024, 2, 18, 12, 0),
      location: "Alexanderplatz 5, Berlin",
      attendees: ["Bauleiter Müller"],
      assignedTeam: ["TM-002"],
      assignedEquipment: ["EQ-001", "EQ-003"],
      description: "Lieferung und Verarbeitung von 80m³ Beton",
      status: "confirmed",
      priority: "high",
      isMilestone: false,
      isRecurring: false,
      isMaster: false,
      isOccurrence: false,
      seriesId: null,
      masterId: null,
      recurrencePattern: undefined,
    },
    {
      id: "MIL-001",
      title: "Rohbau abgeschlossen",
      project: "Wohnhaus München",
      projectId: "PRJ-2024-001",
      customer: "Familie Müller",
      type: "milestone",
      date: new Date(2024, 2, 22, 17, 0),
      endDate: new Date(2024, 2, 22, 17, 0),
      location: "Musterstraße 12, München",
      attendees: ["Bauleiter Schmidt", "Architekt Weber"],
      assignedTeam: ["TM-001", "TM-003"],
      assignedEquipment: [],
      description: "Wichtiger Projektmeilenstein - Rohbau ist fertiggestellt",
      status: "pending",
      priority: "critical",
      isMilestone: true,
      isRecurring: false,
      isMaster: false,
      isOccurrence: false,
      seriesId: null,
      masterId: null,
      recurrencePattern: undefined,
    },
  ];

  const teamMembers = [
    {
      id: "TM-001",
      name: "Bauleiter Schmidt",
      role: "Bauleiter",
      color: "#3b82f6",
      availability: "busy",
      currentProject: "PRJ-2024-001",
      skills: ["Projektmanagement", "Bauüberwachung"],
      hourlyRate: 85,
    },
    {
      id: "TM-002",
      name: "Bauleiter Müller",
      role: "Bauleiter",
      color: "#10b981",
      availability: "available",
      currentProject: null,
      skills: ["Logistik", "Materialplanung"],
      hourlyRate: 80,
    },
    {
      id: "TM-003",
      name: "Architekt Weber",
      role: "Architekt",
      color: "#f59e0b",
      availability: "busy",
      currentProject: "PRJ-2024-001",
      skills: ["CAD", "Statik", "Bauplanung"],
      hourlyRate: 95,
    },
    {
      id: "TM-004",
      name: "Polier Hartmann",
      role: "Polier",
      color: "#ef4444",
      availability: "vacation",
      currentProject: null,
      skills: ["Bauausführung", "Qualitätskontrolle"],
      hourlyRate: 65,
    },
  ];

  const equipment = [
    {
      id: "EQ-001",
      name: "Baukran LIEBHERR 130 EC-B",
      type: "Turmdrehkran",
      category: "machinery",
      status: "in-use",
      location: "Baustelle München",
      assignedProject: "PRJ-2024-001",
      availability: "busy",
      nextMaintenance: "2024-07-15",
    },
    {
      id: "EQ-002",
      name: "Mercedes Sprinter",
      type: "Lieferwagen",
      category: "vehicle",
      status: "available",
      location: "Firmengelände",
      assignedProject: null,
      availability: "available",
      nextMaintenance: "2024-08-01",
    },
    {
      id: "EQ-003",
      name: "Betonmischer SCHWING",
      type: "Betonmischfahrzeug",
      category: "vehicle",
      status: "available",
      location: "Firmengelände",
      assignedProject: null,
      availability: "available",
      nextMaintenance: "2024-06-20",
    },
  ];

  return {
    currentDate,
    setCurrentDate,
    selectedDate,
    setSelectedDate,
    activeView,
    setActiveView,
    activeTab,
    setActiveTab,
    searchTerm,
    setSearchTerm,
    selectedResource,
    setSelectedResource,
    selectedProject,
    setSelectedProject,
    resourceFilter,
    setResourceFilter,
    showAppointmentDialog,
    setShowAppointmentDialog,
    editingAppointment,
    setEditingAppointment,
    viewingAppointment,
    setViewingAppointment,
    showExportDialog,
    setShowExportDialog,
    showRecurrenceEditDialog,
    setShowRecurrenceEditDialog,
    recurrenceAppointmentToEdit,
    setRecurrenceAppointmentToEdit,
    recurrenceActionType,
    setRecurrenceActionType,
    projects,
    staticEvents,
    teamMembers,
    equipment,
  };
}
