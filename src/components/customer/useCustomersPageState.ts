import { useMemo, useState } from "react";
import { customerRecords } from "@/components/customer/customerPageData";

export function useCustomersPageState() {
  const [activeTab, setActiveTab] = useState("overview");
  const [searchTerm, setSearchTerm] = useState("");
  const [showFilterDialog, setShowFilterDialog] = useState(false);

  const customers = customerRecords;

  const filteredCustomers = useMemo(
    () =>
      customers.filter(
        (customer) =>
          customer.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          customer.contact.toLowerCase().includes(searchTerm.toLowerCase()) ||
          customer.id.toLowerCase().includes(searchTerm.toLowerCase()),
      ),
    [customers, searchTerm],
  );

  const totalCustomers = customers.length;
  const activeCustomers = customers.filter(
    (customer) => customer.status === "active",
  ).length;
  const totalRevenue = customers.reduce(
    (sum, customer) => sum + customer.totalRevenue,
    0,
  );
  const avgRevenue =
    totalCustomers > 0 ? Math.round(totalRevenue / totalCustomers) : 0;

  return {
    activeTab,
    setActiveTab,
    searchTerm,
    setSearchTerm,
    showFilterDialog,
    setShowFilterDialog,
    customers,
    filteredCustomers,
    totalCustomers,
    activeCustomers,
    totalRevenue,
    avgRevenue,
  };
}
