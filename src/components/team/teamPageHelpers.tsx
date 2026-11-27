import { Truck, Hammer, Construction, HardHat, Package } from "lucide-react";
import type { Equipment as EquipmentDlgType } from "@/components/resources/EquipmentProfileDialog";
import type { Equipment as EquipmentType } from "@/services/ResourceService";

export const getAvailabilityColor = (availability: string) => {
  const colors = {
    available:
      "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300",
    busy: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300",
    vacation: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300",
    sick: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300",
  };
  return (
    colors[availability as keyof typeof colors] || "bg-gray-100 text-gray-800"
  );
};

export const getTeamStatusText = (status: string) => {
  const texts = {
    available: "Verfügbar",
    busy: "Beschäftigt",
    vacation: "Urlaub",
    sick: "Krank",
    "in-use": "Im Einsatz",
    maintenance: "Wartung",
    broken: "Defekt",
  };
  return texts[status as keyof typeof texts] || status;
};

export const getEquipmentIcon = (category: string) => {
  const icons = {
    vehicle: <Truck className="h-6 w-6" />,
    tool: <Hammer className="h-6 w-6" />,
    machinery: <Construction className="h-6 w-6" />,
    safety: <HardHat className="h-6 w-6" />,
  };
  return (
    icons[category as keyof typeof icons] || <Package className="h-6 w-6" />
  );
};

export const mapEquipmentToDialog = (eq: EquipmentType): EquipmentDlgType => ({
  id: eq.id,
  name: eq.name,
  type: eq.type,
  category: eq.category,
  status: eq.status,
  location: eq.location,
  manufacturer: eq.manufacturer || "",
  model: eq.model || "",
  serialNumber: eq.serialNumber || "",
  purchasePrice: eq.purchasePrice || 0,
  currentValue: eq.currentValue || 0,
  maintenanceInterval: eq.maintenanceInterval || 30,
  assignedTo: eq.assignedTo || "",
  currentProject: eq.currentProject || "",
  purchaseDate: eq.purchaseDate
    ? eq.purchaseDate.toISOString().split("T")[0]
    : "",
  lastMaintenanceDate: eq.lastMaintenanceDate
    ? eq.lastMaintenanceDate.toISOString().split("T")[0]
    : "",
  nextMaintenanceDate: eq.nextMaintenanceDate
    ? eq.nextMaintenanceDate.toISOString().split("T")[0]
    : "",
  notes: eq.notes || "",
});
