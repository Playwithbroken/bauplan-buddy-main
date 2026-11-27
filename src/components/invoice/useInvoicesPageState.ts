import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { slugifyCounterparty } from "@/utils/documentUpload";
import { useWorkflowDocumentUpload } from "@/hooks/useWorkflowDocumentUpload";
import {
  demoIncomingInvoices,
  demoOutgoingInvoices,
  type IncomingInvoice,
  type OutgoingInvoice,
} from "@/components/invoice/invoicePageData";

export function useInvoicesPageState() {
  const location = useLocation();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("overview");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [showFilterDialog, setShowFilterDialog] = useState(false);
  const [showInvoiceDialog, setShowInvoiceDialog] = useState(false);
  const {
    inputProps: uploadInputProps,
    startUpload: startWorkflowUpload,
    uploadedDocuments,
    isUploadingForKey,
  } = useWorkflowDocumentUpload();
  const [outgoingInvoices, setOutgoingInvoices] =
    useState<OutgoingInvoice[]>(demoOutgoingInvoices);
  const [incomingInvoices, setIncomingInvoices] =
    useState<IncomingInvoice[]>(demoIncomingInvoices);

  const openInvoiceCreation = useCallback(() => {
    setShowInvoiceDialog(true);
  }, []);

  const locationWantsCreate =
    (location.state as { openCreate?: boolean } | undefined)?.openCreate ===
    true;

  useEffect(() => {
    if (locationWantsCreate) {
      openInvoiceCreation();
      navigate(location.pathname, { replace: true });
    }
  }, [locationWantsCreate, location.pathname, navigate, openInvoiceCreation]);

  useEffect(() => {
    const handleNewInvoice = () => openInvoiceCreation();
    window.addEventListener(
      "app:new-invoice",
      handleNewInvoice as EventListener,
    );
    return () =>
      window.removeEventListener(
        "app:new-invoice",
        handleNewInvoice as EventListener,
      );
  }, [openInvoiceCreation]);

  const normalizedSearchTerm = searchTerm.toLowerCase();

  const filteredOutgoing = useMemo(
    () =>
      outgoingInvoices.filter((invoice) =>
        [invoice.customer, invoice.project, invoice.id].some((field) =>
          field.toLowerCase().includes(normalizedSearchTerm),
        ),
      ),
    [normalizedSearchTerm, outgoingInvoices],
  );

  const filteredIncoming = useMemo(
    () =>
      incomingInvoices.filter((invoice) =>
        [invoice.supplier, invoice.project, invoice.id].some((field) =>
          field.toLowerCase().includes(normalizedSearchTerm),
        ),
      ),
    [incomingInvoices, normalizedSearchTerm],
  );

  const handleInvoiceUpload = useCallback(
    (invoice: OutgoingInvoice | IncomingInvoice, direction: "outgoing" | "incoming") => {
      const isOutgoing = direction === "outgoing";
      const counterpartyName = isOutgoing
        ? (invoice as OutgoingInvoice).customer
        : (invoice as IncomingInvoice).supplier;

      startWorkflowUpload({
        key: invoice.id,
        context: {
          workflowType: "rechnung",
          workflowId: invoice.id,
          counterpartyType: isOutgoing ? "kunde" : "lieferant",
          counterpartyId: slugifyCounterparty(counterpartyName),
        },
        metadata: {
          name: `${invoice.id}_${counterpartyName.replace(/\s+/g, "_")}`,
          description: `${isOutgoing ? "Ausgangs" : "Eingangs"}rechnung ${
            invoice.id
          }`,
          tags: ["rechnung", direction, invoice.id],
        },
        onSuccess: (documentName) => {
          if (isOutgoing) {
            setOutgoingInvoices((prev) =>
              prev.map((item) =>
                item.id === invoice.id ? { ...item, pdfFile: documentName } : item,
              ),
            );
            return;
          }

          setIncomingInvoices((prev) =>
            prev.map((item) =>
              item.id === invoice.id ? { ...item, pdfFile: documentName } : item,
            ),
          );
        },
      });
    },
    [startWorkflowUpload],
  );

  const totalOutgoing = useMemo(
    () => outgoingInvoices.reduce((sum, invoice) => sum + invoice.amount, 0),
    [outgoingInvoices],
  );
  const totalIncoming = useMemo(
    () => incomingInvoices.reduce((sum, invoice) => sum + invoice.amount, 0),
    [incomingInvoices],
  );
  const overdueOutgoing = useMemo(
    () =>
      outgoingInvoices
        .filter((invoice) => invoice.status === "overdue")
        .reduce((sum, invoice) => sum + invoice.amount, 0),
    [outgoingInvoices],
  );
  const overdueIncoming = useMemo(
    () =>
      incomingInvoices
        .filter((invoice) => invoice.status === "overdue")
        .reduce((sum, invoice) => sum + invoice.amount, 0),
    [incomingInvoices],
  );
  const overdueOutgoingCount = useMemo(
    () => outgoingInvoices.filter((invoice) => invoice.status === "overdue").length,
    [outgoingInvoices],
  );
  const overdueIncomingCount = useMemo(
    () => incomingInvoices.filter((invoice) => invoice.status === "overdue").length,
    [incomingInvoices],
  );
  const recentInvoices = useMemo(
    () =>
      [...outgoingInvoices, ...incomingInvoices]
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 5),
    [incomingInvoices, outgoingInvoices],
  );

  return {
    activeTab,
    setActiveTab,
    isFullscreen,
    setIsFullscreen,
    searchTerm,
    setSearchTerm,
    showFilterDialog,
    setShowFilterDialog,
    showInvoiceDialog,
    setShowInvoiceDialog,
    uploadInputProps,
    uploadedDocuments,
    isUploadingForKey,
    outgoingInvoices,
    incomingInvoices,
    filteredOutgoing,
    filteredIncoming,
    handleInvoiceUpload,
    totalOutgoing,
    totalIncoming,
    overdueOutgoing,
    overdueIncoming,
    overdueOutgoingCount,
    overdueIncomingCount,
    recentInvoices,
    openInvoiceCreation,
  };
}
