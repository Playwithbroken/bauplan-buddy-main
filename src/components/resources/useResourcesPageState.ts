import { useEffect, useMemo, useState } from "react";
import type { Equipment as EquipmentType } from "@/components/resources/EquipmentProfileDialog";

interface Equipment {
  id: string;
  name: string;
  type: string;
  category: "vehicle" | "tool" | "machinery" | "safety";
  status: "available" | "in-use" | "maintenance" | "broken";
  location: string;
  assignedTo?: string;
  currentProject?: string;
  value: number;
  nextMaintenance: string;
  lastMaintenance?: string;
  purchaseDate: string;
  condition: "excellent" | "good" | "fair" | "poor";
  utilizationRate?: number;
}

const equipmentCatalog: Equipment[] = [
  {
    id: "EQU-001",
    name: "Baukran LIEBHERR 130 EC-B",
    type: "Turmdrehkran",
    category: "machinery",
    status: "in-use",
    location: "Baustelle München",
    assignedTo: "EMP-003",
    currentProject: "PRJ-2024-001",
    value: 450000,
    nextMaintenance: "2024-07-15",
    lastMaintenance: "2024-04-15",
    purchaseDate: "2020-03-01",
    condition: "good",
    utilizationRate: 85,
  },
  {
    id: "EQU-002",
    name: "Mercedes Sprinter",
    type: "Lieferwagen",
    category: "vehicle",
    status: "available",
    location: "Firmengelände",
    value: 45000,
    nextMaintenance: "2024-08-01",
    lastMaintenance: "2024-05-01",
    purchaseDate: "2022-01-15",
    condition: "excellent",
    utilizationRate: 65,
  },
  {
    id: "EQU-003",
    name: "Hilti Bohrhammer TE 3000",
    type: "Bohrhammer",
    category: "tool",
    status: "in-use",
    location: "Baustelle Berlin",
    assignedTo: "EMP-003",
    currentProject: "PRJ-2024-002",
    value: 1200,
    nextMaintenance: "2024-04-10",
    lastMaintenance: "2024-01-10",
    purchaseDate: "2021-05-10",
    condition: "good",
    utilizationRate: 92,
  },
  {
    id: "EQU-004",
    name: "Kompressor Atlas Copco",
    type: "Druckluft-Kompressor",
    category: "machinery",
    status: "maintenance",
    location: "Werkstatt",
    value: 25000,
    nextMaintenance: "2024-05-15",
    lastMaintenance: "2024-02-15",
    purchaseDate: "2019-08-20",
    condition: "fair",
    utilizationRate: 78,
  },
  {
    id: "EQU-005",
    name: "Caterpillar Bagger 320",
    type: "Hydraulikbagger",
    category: "machinery",
    status: "available",
    location: "Depot Hamburg",
    value: 280000,
    nextMaintenance: "2024-06-20",
    lastMaintenance: "2024-03-20",
    purchaseDate: "2021-02-10",
    condition: "excellent",
    utilizationRate: 72,
  },
  {
    id: "EQU-006",
    name: "VW Transporter",
    type: "Kastenwagen",
    category: "vehicle",
    status: "in-use",
    location: "Baustelle Stuttgart",
    assignedTo: "EMP-002",
    currentProject: "PRJ-2024-003",
    value: 38000,
    nextMaintenance: "2024-07-01",
    lastMaintenance: "2024-04-01",
    purchaseDate: "2022-06-15",
    condition: "good",
    utilizationRate: 88,
  },
  {
    id: "EQU-007",
    name: "Sicherheitsausrüstung Set A",
    type: "PSA Komplett",
    category: "safety",
    status: "available",
    location: "Lager München",
    value: 2500,
    nextMaintenance: "2024-09-01",
    lastMaintenance: "2024-03-01",
    purchaseDate: "2023-01-05",
    condition: "excellent",
    utilizationRate: 45,
  },
  {
    id: "EQU-008",
    name: "Schalungsgerüst System",
    type: "Systemschalung",
    category: "tool",
    status: "in-use",
    location: "Baustelle München",
    assignedTo: "EMP-001",
    currentProject: "PRJ-2024-001",
    value: 45000,
    nextMaintenance: "2024-05-30",
    lastMaintenance: "2024-02-28",
    purchaseDate: "2020-10-12",
    condition: "good",
    utilizationRate: 95,
  },
];

export function useResourcesPageState() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [isEquipmentDialogOpen, setIsEquipmentDialogOpen] = useState(false);
  const [selectedEquipment, setSelectedEquipment] = useState<
    EquipmentType | undefined
  >();
  const [isMaintenanceDialogOpen, setIsMaintenanceDialogOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIsLoading(false);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, []);

  const equipment = useMemo(() => equipmentCatalog, []);

  const filteredEquipment = useMemo(() => {
    return equipment.filter((eq) => {
      const matchesSearch =
        eq.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        eq.type.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCategory =
        categoryFilter === "all" || eq.category === categoryFilter;
      const matchesStatus =
        statusFilter === "all" || eq.status === statusFilter;

      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [equipment, searchTerm, categoryFilter, statusFilter]);

  const analytics = useMemo(() => {
    const totalValue = equipment.reduce((sum, eq) => sum + eq.value, 0);
    const availableCount = equipment.filter(
      (eq) => eq.status === "available",
    ).length;
    const inUseCount = equipment.filter((eq) => eq.status === "in-use").length;
    const maintenanceCount = equipment.filter(
      (eq) => eq.status === "maintenance",
    ).length;
    const brokenCount = equipment.filter((eq) => eq.status === "broken").length;
    const utilizationRate =
      equipment.reduce((sum, eq) => sum + (eq.utilizationRate || 0), 0) /
      equipment.length;

    return {
      totalValue,
      totalCount: equipment.length,
      availableCount,
      inUseCount,
      maintenanceCount,
      brokenCount,
      availabilityRate: (availableCount / equipment.length) * 100,
      utilizationRate: Math.round(utilizationRate),
      categoryBreakdown: {
        vehicle: equipment.filter((eq) => eq.category === "vehicle").length,
        tool: equipment.filter((eq) => eq.category === "tool").length,
        machinery: equipment.filter((eq) => eq.category === "machinery").length,
        safety: equipment.filter((eq) => eq.category === "safety").length,
      },
    };
  }, [equipment]);

  const handleAddEquipment = () => {
    setSelectedEquipment(undefined);
    setIsEquipmentDialogOpen(true);
  };

  const handleEditEquipment = (equipmentItem: Equipment) => {
    setSelectedEquipment(equipmentItem as EquipmentType);
    setIsEquipmentDialogOpen(true);
  };

  const handleEquipmentSuccess = () => {
    console.log("Equipment saved successfully");
  };

  const handleOpenMaintenanceSchedule = () => {
    setIsMaintenanceDialogOpen(true);
  };

  return {
    activeTab,
    setActiveTab,
    searchTerm,
    setSearchTerm,
    categoryFilter,
    setCategoryFilter,
    statusFilter,
    setStatusFilter,
    isLoading,
    isEquipmentDialogOpen,
    setIsEquipmentDialogOpen,
    selectedEquipment,
    isMaintenanceDialogOpen,
    setIsMaintenanceDialogOpen,
    equipment,
    filteredEquipment,
    analytics,
    handleAddEquipment,
    handleEditEquipment,
    handleEquipmentSuccess,
    handleOpenMaintenanceSchedule,
  };
}

export type { Equipment };
