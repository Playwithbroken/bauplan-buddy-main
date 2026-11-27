import { useCallback, useMemo, useState } from "react";
import type {
  FilterCondition,
  FilterDefinition,
  FilterGroup,
} from "@/types/filtering";

export interface OrderConfirmation {
  id: string;
  number: string;
  date: string;
  customerName: string;
  customerId: string;
  customerEmail?: string;
  projectName?: string;
  quoteReference?: string;
  total: number;
  status: "draft" | "sent" | "confirmed" | "cancelled";
  deliveryDate: string;
  validityDate: string;
  createdAt: string;
  sentAt?: string;
  confirmedAt?: string;
  positions: number;
}

const orderConfirmationsCatalog: OrderConfirmation[] = [
  {
    id: "1",
    number: "AB-2024-000001",
    date: "2024-02-15",
    customerName: "TechCorp GmbH",
    customerId: "CUST-002",
    customerEmail: "schmidt@techcorp.de",
    projectName: "Bürogebäude Berlin",
    quoteReference: "ANG-2024-002",
    total: 1200000,
    status: "confirmed",
    deliveryDate: "2024-05-15",
    validityDate: "2024-03-15",
    createdAt: "2024-02-15T10:30:00Z",
    sentAt: "2024-02-15T14:45:00Z",
    confirmedAt: "2024-02-18T09:15:00Z",
    positions: 3,
  },
  {
    id: "2",
    number: "AB-2024-000002",
    date: "2024-02-18",
    customerName: "Familie Müller",
    customerId: "CUST-001",
    customerEmail: "mueller@email.com",
    projectName: "Wohnhaus München",
    quoteReference: "ANG-2024-001",
    total: 450000,
    status: "sent",
    deliveryDate: "2024-06-01",
    validityDate: "2024-03-18",
    createdAt: "2024-02-18T11:20:00Z",
    sentAt: "2024-02-18T15:30:00Z",
    positions: 3,
  },
  {
    id: "3",
    number: "AB-2024-000003",
    date: "2024-02-20",
    customerName: "Hausverwaltung Nord",
    customerId: "CUST-003",
    customerEmail: "weber@hausverwaltung-nord.de",
    projectName: "Dachsanierung Hamburg",
    quoteReference: "ANG-2024-003",
    total: 75000,
    status: "draft",
    deliveryDate: "2024-04-15",
    validityDate: "2024-03-20",
    createdAt: "2024-02-20T16:45:00Z",
    positions: 2,
  },
  {
    id: "4",
    number: "AB-2024-000004",
    date: "2024-02-12",
    customerName: "Gewerbe AG",
    customerId: "CUST-005",
    customerEmail: "info@gewerbe-ag.de",
    projectName: "Lagerhalle Köln",
    quoteReference: "ANG-2024-005",
    total: 890000,
    status: "cancelled",
    deliveryDate: "2024-07-01",
    validityDate: "2024-03-12",
    createdAt: "2024-02-12T08:30:00Z",
    sentAt: "2024-02-12T12:00:00Z",
    positions: 4,
  },
];

export function useOrderConfirmationsPageState() {
  const [activeTab, setActiveTab] = useState("overview");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedConfirmations, setSelectedConfirmations] = useState<string[]>(
    [],
  );
  const [selectedConfirmationForStatus, setSelectedConfirmationForStatus] =
    useState<OrderConfirmation | null>(null);
  const [showStatusDialog, setShowStatusDialog] = useState(false);
  const [showFilterDialog, setShowFilterDialog] = useState(false);
  const [advancedFilter, setAdvancedFilter] = useState<FilterDefinition | null>(
    null,
  );

  const orderConfirmations = useMemo(() => orderConfirmationsCatalog, []);

  const evalCond = useCallback(
    (confirmation: OrderConfirmation, condition: FilterCondition) => {
      const valStr = (value: unknown) => (value ?? "").toString().toLowerCase();
      const mappedField = (field: string) => {
        switch (field) {
          case "title":
            return `${confirmation.number} ${confirmation.projectName ?? ""} ${confirmation.customerName}`;
          case "type":
            return confirmation.status;
          case "date":
            return confirmation.date;
          default:
            return `${confirmation.number} ${confirmation.customerName}`;
        }
      };
      const candidate = valStr(mappedField(condition.field));
      const value = valStr(condition.value);
      switch (condition.operator) {
        case "equals":
          return candidate === value;
        case "not_equals":
          return candidate !== value;
        case "contains":
          return candidate.includes(value);
        case "not_contains":
          return !candidate.includes(value);
        case "starts_with":
          return candidate.startsWith(value);
        case "ends_with":
          return candidate.endsWith(value);
        default:
          return true;
      }
    },
    [],
  );

  const evalGroup = useCallback(
    (confirmation: OrderConfirmation, group: FilterGroup): boolean => {
      const conditions = (group.conditions || []).map((item) =>
        evalCond(confirmation, item),
      );
      const own =
        group.operator === "AND"
          ? conditions.every(Boolean)
          : conditions.some(Boolean);
      const children = (group.groups || []).map((item) =>
        evalGroup(confirmation, item),
      );
      const childResult =
        group.operator === "AND"
          ? children.length
            ? children.every(Boolean)
            : true
          : children.length
            ? children.some(Boolean)
            : false;
      return group.operator === "AND" ? own && childResult : own || childResult;
    },
    [evalCond],
  );

  const filteredConfirmations = useMemo(() => {
    return orderConfirmations.filter((confirmation) => {
      const matchesSearch =
        confirmation.customerName
          .toLowerCase()
          .includes(searchTerm.toLowerCase()) ||
        confirmation.projectName
          ?.toLowerCase()
          .includes(searchTerm.toLowerCase()) ||
        confirmation.number.toLowerCase().includes(searchTerm.toLowerCase()) ||
        confirmation.quoteReference
          ?.toLowerCase()
          .includes(searchTerm.toLowerCase());

      const matchesStatus =
        statusFilter === "all" || confirmation.status === statusFilter;

      const matchesAdvancedFilter =
        !advancedFilter ||
        !advancedFilter.isActive ||
        evalGroup(confirmation, advancedFilter.group);

      return matchesSearch && matchesStatus && matchesAdvancedFilter;
    });
  }, [advancedFilter, evalGroup, orderConfirmations, searchTerm, statusFilter]);

  const stats = useMemo(() => {
    const total = orderConfirmations.length;
    const confirmed = orderConfirmations.filter(
      (item) => item.status === "confirmed",
    ).length;
    const sent = orderConfirmations.filter(
      (item) => item.status === "sent",
    ).length;
    const draft = orderConfirmations.filter(
      (item) => item.status === "draft",
    ).length;
    const totalValue = orderConfirmations.reduce(
      (sum, item) => sum + item.total,
      0,
    );
    const confirmedValue = orderConfirmations
      .filter((item) => item.status === "confirmed")
      .reduce((sum, item) => sum + item.total, 0);

    return { total, confirmed, sent, draft, totalValue, confirmedValue };
  }, [orderConfirmations]);

  const recentStatusChanges = useMemo(
    () =>
      orderConfirmations
        .filter((item) => item.status !== "draft")
        .sort(
          (left, right) =>
            new Date(right.createdAt).getTime() -
            new Date(left.createdAt).getTime(),
        )
        .slice(0, 5),
    [orderConfirmations],
  );

  const confirmationRate = useMemo(() => {
    const totalTracked = stats.sent + stats.confirmed;
    return totalTracked > 0
      ? Math.round((stats.confirmed / totalTracked) * 100)
      : 0;
  }, [stats.confirmed, stats.sent]);

  const toggleConfirmationSelection = (
    confirmationId: string,
    checked: boolean,
  ) => {
    setSelectedConfirmations((current) =>
      checked
        ? [...current, confirmationId]
        : current.filter((id) => id !== confirmationId),
    );
  };

  const openStatusDialog = (confirmation: OrderConfirmation) => {
    setSelectedConfirmationForStatus(confirmation);
    setShowStatusDialog(true);
  };

  const closeStatusDialog = () => {
    setShowStatusDialog(false);
    setSelectedConfirmationForStatus(null);
  };

  const handleStatusChange = (confirmationId: string, newStatus: string) => {
    console.log(`Changing status of ${confirmationId} to ${newStatus}`);
  };

  const handleBulkAction = (action: string) => {
    console.log(`Performing bulk action: ${action} on:`, selectedConfirmations);
  };

  return {
    activeTab,
    setActiveTab,
    searchTerm,
    setSearchTerm,
    statusFilter,
    setStatusFilter,
    selectedConfirmations,
    selectedConfirmationForStatus,
    showStatusDialog,
    setShowStatusDialog,
    showFilterDialog,
    setShowFilterDialog,
    advancedFilter,
    setAdvancedFilter,
    orderConfirmations,
    filteredConfirmations,
    stats,
    recentStatusChanges,
    confirmationRate,
    toggleConfirmationSelection,
    openStatusDialog,
    closeStatusDialog,
    handleStatusChange,
    handleBulkAction,
  };
}
