import { useCallback, useEffect, useMemo, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import DeliveryNoteService, {
  type DeliveryNote,
} from "@/services/deliveryNoteService";

const sortByCreatedAtDesc = (notes: DeliveryNote[]) =>
  [...notes].sort(
    (left, right) =>
      new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
  );

export function useDeliveryNotesPageState() {
  const { toast } = useToast();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [deliveryNotes, setDeliveryNotes] = useState<DeliveryNote[]>([]);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const selectedNote = useMemo(
    () => deliveryNotes.find((note) => note.id === selectedNoteId) ?? null,
    [deliveryNotes, selectedNoteId]
  );

  const loadDeliveryNotes = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const notes = await Promise.resolve(
        DeliveryNoteService.getAllDeliveryNotes()
      );
      setDeliveryNotes(sortByCreatedAtDesc(notes));
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Lieferscheine konnten nicht geladen werden.";
      setLoadError(message);
      toast({
        title: "Laden fehlgeschlagen",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadDeliveryNotes();
  }, [loadDeliveryNotes]);

  useEffect(() => {
    if (deliveryNotes.length === 0) {
      setSelectedNoteId(null);
      return;
    }

    const exists = deliveryNotes.some((note) => note.id === selectedNoteId);
    if (!exists) {
      setSelectedNoteId(deliveryNotes[0].id);
    }
  }, [deliveryNotes, selectedNoteId]);

  const handleDeliveryNoteSaved = useCallback(
    (note: DeliveryNote) => {
      setDeliveryNotes((current) => {
        const index = current.findIndex((existing) => existing.id === note.id);
        if (index === -1) {
          return sortByCreatedAtDesc([note, ...current]);
        }

        const updated = [...current];
        updated[index] = note;
        return sortByCreatedAtDesc(updated);
      });
      setSelectedNoteId(note.id);
      setIsDialogOpen(false);
      setLoadError(null);
      toast({
        title: "Lieferschein gespeichert",
        description: "Der Lieferschein wurde erfolgreich aktualisiert.",
      });
    },
    [toast]
  );

  const openCreateDeliveryNote = useCallback(() => {
    setIsDialogOpen(true);
  }, []);

  const handleSelectDeliveryNote = useCallback((note: DeliveryNote | null) => {
    setSelectedNoteId(note?.id ?? null);
  }, []);

  const handleDownloadPdf = useCallback(async () => {
    if (!selectedNote) {
      toast({
        title: "Keine Auswahl",
        description:
          "Waehlen Sie einen Lieferschein aus der Liste, um den Export zu starten.",
        variant: "destructive",
      });
      return;
    }

    try {
      const pdfBlob = await DeliveryNoteService.generatePDF(selectedNote);
      const filename = `${selectedNote.number || "liefer_schein"}.pdf`;
      const url = URL.createObjectURL(pdfBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast({
        title: "PDF gespeichert",
        description: `Die Datei ${filename} wurde heruntergeladen.`,
      });
    } catch (error) {
      toast({
        title: "Export fehlgeschlagen",
        description:
          error instanceof Error
            ? error.message
            : "Das PDF konnte nicht erstellt werden.",
        variant: "destructive",
      });
    }
  }, [selectedNote, toast]);

  const handlePrintSelected = useCallback(async () => {
    if (!selectedNote) {
      toast({
        title: "Keine Auswahl",
        description:
          "Waehlen Sie einen Lieferschein aus der Liste, um den Druck zu starten.",
        variant: "destructive",
      });
      return;
    }

    try {
      const pdfBlob = await DeliveryNoteService.generatePDF(selectedNote);
      const url = URL.createObjectURL(pdfBlob);
      const printWindow = window.open(url);

      if (!printWindow) {
        URL.revokeObjectURL(url);
        toast({
          title: "Druck nicht moeglich",
          description: "Bitte erlauben Sie Pop-ups, um den Druck zu starten.",
          variant: "destructive",
        });
        return;
      }

      const triggerPrint = () => {
        printWindow.focus();
        printWindow.print();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      };

      if (printWindow.document.readyState === "complete") {
        triggerPrint();
      } else {
        printWindow.addEventListener("load", triggerPrint, { once: true });
      }
    } catch (error) {
      toast({
        title: "Druck fehlgeschlagen",
        description:
          error instanceof Error
            ? error.message
            : "Das PDF konnte nicht erzeugt werden.",
        variant: "destructive",
      });
    }
  }, [selectedNote, toast]);

  return {
    isDialogOpen,
    setIsDialogOpen,
    deliveryNotes,
    selectedNote,
    selectedNoteId,
    isLoading,
    loadError,
    hasNotes: deliveryNotes.length > 0,
    loadDeliveryNotes,
    handleDeliveryNoteSaved,
    openCreateDeliveryNote,
    handleSelectDeliveryNote,
    handleDownloadPdf,
    handlePrintSelected,
  };
}
