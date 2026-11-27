import { useState } from "react";
import {
  useCalendar,
  useCreateEvent,
  useUpdateEvent,
  useDeleteEvent,
  useTeamMembers,
  useOptimisticEvents,
} from "@/hooks/useCalendar";
import { useDragAndDrop } from "@/hooks/useDragAndDrop";
import type {
  CalendarEvent,
  CreateEventData,
  EventStatus,
  EventType,
} from "@/types/calendar";
import { toast } from "@/hooks/use-toast";
import type { DragItem, DropTarget } from "@/types/dragAndDrop";
import type { StoredAppointment } from "@/services/appointmentService";

export function useCalendarPageState() {
  const [activeTab, setActiveTab] = useState("calendar");
  const [isEventDialogOpen, setIsEventDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [newEventData, setNewEventData] = useState<Partial<CreateEventData>>(
    {},
  );

  const calendar = useCalendar();
  const dragAndDrop = useDragAndDrop();
  const { data: teamMembers = [] } = useTeamMembers();
  const createEventMutation = useCreateEvent();
  const updateEventMutation = useUpdateEvent();
  const deleteEventMutation = useDeleteEvent();
  const { addOptimisticEvent, updateOptimisticEvent, removeOptimisticEvent } =
    useOptimisticEvents();

  const handleCreateEvent = async () => {
    if (!newEventData.title || !newEventData.date || !newEventData.endDate) {
      toast({
        variant: "destructive",
        title: "Fehler",
        description: "Bitte füllen Sie alle erforderlichen Felder aus.",
      });
      return;
    }

    const tempId = `temp-${Date.now()}`;
    const optimisticEvent: CalendarEvent = {
      id: tempId,
      title: newEventData.title,
      description: newEventData.description || "",
      type: newEventData.type || "meeting",
      status: newEventData.status || "pending",
      date: new Date(newEventData.date),
      endDate: new Date(newEventData.endDate),
      location: newEventData.location || "",
      attendees: newEventData.attendees || [],
      project: "",
      projectId: newEventData.projectId,
      customer: "",
      customerId: newEventData.customerId,
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: "current-user",
    };

    addOptimisticEvent(optimisticEvent);

    try {
      await createEventMutation.mutateAsync(newEventData as CreateEventData);
      setNewEventData({});
      setIsEventDialogOpen(false);
      removeOptimisticEvent(tempId);
    } catch {
      removeOptimisticEvent(tempId);
    }
  };

  const handleUpdateEvent = async (eventData: Partial<CalendarEvent>) => {
    if (!editingEvent) return;

    updateOptimisticEvent(editingEvent.id, eventData);

    try {
      await updateEventMutation.mutateAsync({
        id: editingEvent.id,
        ...eventData,
      });
      setEditingEvent(null);
    } catch {
      updateOptimisticEvent(editingEvent.id, editingEvent);
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    const eventToDelete = calendar.events.find((event) => event.id === eventId);
    if (!eventToDelete) return;

    removeOptimisticEvent(eventId);

    try {
      await deleteEventMutation.mutateAsync(eventId);
    } catch {
      addOptimisticEvent(eventToDelete);
    }
  };

  const handleEditEvent = (appointment: StoredAppointment | CalendarEvent) => {
    let event: CalendarEvent;

    if ("startTime" in appointment) {
      const stored = appointment as StoredAppointment;
      const startDateTime = new Date(`${stored.date}T${stored.startTime}`);
      const endDateTime = new Date(`${stored.date}T${stored.endTime}`);

      event = {
        id: stored.id,
        title: stored.title,
        description: stored.description,
        type: stored.type as EventType,
        status: (stored.status || "pending") as EventStatus,
        date: startDateTime,
        endDate: endDateTime,
        location: stored.location || "",
        attendees: stored.attendees || [],
        projectId: stored.projectId,
        customerId: stored.customerId,
        createdAt: new Date(stored.createdAt),
        updatedAt: new Date(stored.updatedAt),
        createdBy: stored.createdBy || "system",
        project: "",
        customer: "",
      };
    } else {
      event = appointment;
    }

    setEditingEvent(event);
  };

  const handleDragStart = (item: DragItem) => {
    dragAndDrop.startDrag(item);
  };

  const handleDragEnd = async (item: DragItem, target?: DropTarget) => {
    if (target) {
      await dragAndDrop.endDrag(target);
    } else {
      dragAndDrop.cancelDrag();
    }
  };

  return {
    activeTab,
    setActiveTab,
    isEventDialogOpen,
    setIsEventDialogOpen,
    searchTerm,
    setSearchTerm,
    editingEvent,
    setEditingEvent,
    newEventData,
    setNewEventData,
    teamMembers,
    createEventMutation,
    updateEventMutation,
    deleteEventMutation,
    dragDropState: dragAndDrop.state,
    updateDrag: dragAndDrop.updateDrag,
    calendar,
    handleCreateEvent,
    handleUpdateEvent,
    handleDeleteEvent,
    handleEditEvent,
    handleDragStart,
    handleDragEnd,
  };
}
