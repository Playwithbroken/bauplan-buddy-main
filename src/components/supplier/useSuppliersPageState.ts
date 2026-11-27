import { useMemo, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import {
  NotificationService,
  type Notification,
} from "@/services/notificationService";

export interface Supplier {
  id: string;
  companyName: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  category:
    | "materials"
    | "services"
    | "equipment"
    | "subcontractor"
    | "utilities"
    | "other";
  status: "active" | "inactive" | "pending" | "blocked";
  rating: 1 | 2 | 3 | 4 | 5;
  paymentTerms: string;
  totalOrders: number;
  totalAmount: number;
  createdAt: string;
}

export interface SupplyChainEvent {
  id: string;
  supplierId: string;
  supplierName: string;
  description: string;
  reference: string;
  eta: string;
  status: "planned" | "in-transit" | "delayed" | "delivered";
  risk: "low" | "medium" | "high";
  lastUpdate: string;
}

const INITIAL_SUPPLIERS: Supplier[] = [
  {
    id: "SUP-001",
    companyName: "Baustoff Weber GmbH",
    contactPerson: "Hans Weber",
    email: "hans.weber@baustoff-weber.de",
    phone: "+49 89 123456",
    address: "Industriestraße 15",
    city: "München",
    category: "materials",
    status: "active",
    rating: 5,
    paymentTerms: "30 Tage netto",
    totalOrders: 45,
    totalAmount: 125000,
    createdAt: "2024-01-15",
  },
  {
    id: "SUP-002",
    companyName: "Elektro Schmidt & Co.",
    contactPerson: "Maria Schmidt",
    email: "maria@elektro-schmidt.com",
    phone: "+49 30 987654",
    address: "Alexanderplatz 8",
    city: "Berlin",
    category: "services",
    status: "active",
    rating: 4,
    paymentTerms: "14 Tage netto",
    totalOrders: 23,
    totalAmount: 78000,
    createdAt: "2024-01-20",
  },
  {
    id: "SUP-003",
    companyName: "Dachdeckerei Nord",
    contactPerson: "Peter Hansen",
    email: "info@dachdeckerei-nord.de",
    phone: "+49 40 555123",
    address: "Hafenstraße 42",
    city: "Hamburg",
    category: "subcontractor",
    status: "active",
    rating: 5,
    paymentTerms: "Sofort nach Abnahme",
    totalOrders: 12,
    totalAmount: 65000,
    createdAt: "2024-02-01",
  },
];

const SUPPLY_CHAIN_EVENTS: SupplyChainEvent[] = [
  {
    id: "SC-001",
    supplierId: "SUP-001",
    supplierName: "Baustoff Weber GmbH",
    description: "Betonstahl Lieferung fuer Rohbau Abschnitt A",
    reference: "PO-2024-341",
    eta: "2024-09-30T08:00:00Z",
    status: "in-transit",
    risk: "medium",
    lastUpdate: "2024-09-26T12:30:00Z",
  },
  {
    id: "SC-002",
    supplierId: "SUP-002",
    supplierName: "Elektro Schmidt & Co.",
    description: "Elektroverteiler und Kabelsaetze fuer Ausbau",
    reference: "PO-2024-356",
    eta: "2024-09-28T06:30:00Z",
    status: "delayed",
    risk: "high",
    lastUpdate: "2024-09-27T17:45:00Z",
  },
  {
    id: "SC-003",
    supplierId: "SUP-003",
    supplierName: "Dachdeckerei Nord",
    description: "Abdichtungselemente fuer Dachphase 2",
    reference: "PO-2024-362",
    eta: "2024-10-02T09:15:00Z",
    status: "planned",
    risk: "low",
    lastUpdate: "2024-09-25T09:00:00Z",
  },
];

export function useSuppliersPageState() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("overview");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [showSupplierDialog, setShowSupplierDialog] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [suppliers, setSuppliers] = useState<Supplier[]>(INITIAL_SUPPLIERS);
  const [formData, setFormData] = useState<Partial<Supplier>>({
    companyName: "",
    contactPerson: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    category: "materials",
    status: "active",
    rating: 3,
    paymentTerms: "30 Tage netto",
  });

  const filteredSuppliers = useMemo(
    () =>
      suppliers.filter((supplier) => {
        const matchesSearch =
          supplier.companyName
            .toLowerCase()
            .includes(searchTerm.toLowerCase()) ||
          supplier.contactPerson
            .toLowerCase()
            .includes(searchTerm.toLowerCase()) ||
          supplier.email.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesCategory =
          selectedCategory === "all" || supplier.category === selectedCategory;
        return matchesSearch && matchesCategory;
      }),
    [searchTerm, selectedCategory, suppliers],
  );

  const supplyChainEvents = SUPPLY_CHAIN_EVENTS;
  const supplyChainSummary = {
    planned: supplyChainEvents.filter((event) => event.status === "planned")
      .length,
    inTransit: supplyChainEvents.filter(
      (event) => event.status === "in-transit",
    ).length,
    delayed: supplyChainEvents.filter((event) => event.status === "delayed")
      .length,
    delivered: supplyChainEvents.filter((event) => event.status === "delivered")
      .length,
  };
  const upcomingDeliveries = [...supplyChainEvents]
    .filter((event) => event.status !== "delivered")
    .sort((a, b) => new Date(a.eta).getTime() - new Date(b.eta).getTime());
  const highRiskEvents = supplyChainEvents.filter(
    (event) => event.status === "delayed" || event.risk === "high",
  );

  const handleNotifyLogistics = (event: SupplyChainEvent) => {
    const priority =
      event.status === "delayed" || event.risk === "high" ? "high" : "medium";
    const type = event.status === "delayed" ? "overdue" : "system";
    const notification: Notification = {
      id: `supply-${event.id}-${Date.now()}`,
      appointmentId: event.id,
      type,
      title: `Lieferkette: ${
        event.status === "delayed" ? "Verzoegerung" : "Update"
      }`,
      message: `${event.supplierName}: ${event.description} (${event.reference}) - Status ${event.status}.`,
      timestamp: new Date().toISOString(),
      read: false,
      reminderTime: 0,
      priority,
    };
    NotificationService.saveNotification(notification);
    toast({
      title: "Feldteams informiert",
      description: `${event.reference} wurde an die Einsatzplanung gemeldet.`,
    });
  };

  const handleSaveSupplier = () => {
    if (!formData.companyName || !formData.contactPerson || !formData.email) {
      toast({
        title: "Unvollständige Angaben",
        description: "Bitte füllen Sie alle Pflichtfelder aus.",
        variant: "destructive",
      });
      return;
    }

    const supplierData: Supplier = {
      id:
        editingSupplier?.id ||
        `SUP-${String(suppliers.length + 1).padStart(3, "0")}`,
      companyName: formData.companyName,
      contactPerson: formData.contactPerson,
      email: formData.email,
      phone: formData.phone || "",
      address: formData.address || "",
      city: formData.city || "",
      category: formData.category || "materials",
      status: formData.status || "active",
      rating: formData.rating || 3,
      paymentTerms: formData.paymentTerms || "30 Tage netto",
      totalOrders: editingSupplier?.totalOrders || 0,
      totalAmount: editingSupplier?.totalAmount || 0,
      createdAt:
        editingSupplier?.createdAt || new Date().toISOString().split("T")[0],
    };

    if (editingSupplier) {
      setSuppliers((prev) =>
        prev.map((supplier) =>
          supplier.id === editingSupplier.id ? supplierData : supplier,
        ),
      );
      toast({
        title: "Lieferant aktualisiert",
        description: `${supplierData.companyName} wurde erfolgreich aktualisiert.`,
      });
    } else {
      setSuppliers((prev) => [...prev, supplierData]);
      toast({
        title: "Lieferant angelegt",
        description: `${supplierData.companyName} wurde erfolgreich angelegt.`,
      });
    }

    setShowSupplierDialog(false);
    setEditingSupplier(null);
    setFormData({
      companyName: "",
      contactPerson: "",
      email: "",
      phone: "",
      address: "",
      city: "",
      category: "materials",
      status: "active",
      rating: 3,
      paymentTerms: "30 Tage netto",
    });
  };

  const handleEditSupplier = (supplier: Supplier) => {
    setEditingSupplier(supplier);
    setFormData(supplier);
    setShowSupplierDialog(true);
  };

  const handleNewSupplier = () => {
    setEditingSupplier(null);
    setFormData({
      companyName: "",
      contactPerson: "",
      email: "",
      phone: "",
      address: "",
      city: "",
      category: "materials",
      status: "active",
      rating: 3,
      paymentTerms: "30 Tage netto",
    });
    setShowSupplierDialog(true);
  };

  const handleDeleteSupplier = (supplierId: string) => {
    setSuppliers((prev) => prev.filter((supplier) => supplier.id !== supplierId));
    toast({
      title: "Lieferant gelöscht",
      description: "Der Lieferant wurde entfernt.",
    });
  };

  return {
    activeTab,
    setActiveTab,
    searchTerm,
    setSearchTerm,
    selectedCategory,
    setSelectedCategory,
    showSupplierDialog,
    setShowSupplierDialog,
    editingSupplier,
    suppliers,
    formData,
    setFormData,
    filteredSuppliers,
    supplyChainEvents,
    supplyChainSummary,
    upcomingDeliveries,
    highRiskEvents,
    handleNotifyLogistics,
    handleSaveSupplier,
    handleEditSupplier,
    handleNewSupplier,
    handleDeleteSupplier,
  };
}
