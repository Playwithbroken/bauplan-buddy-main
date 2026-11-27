import { useState } from "react";

export function useOrganizationSettingsState() {
  const [organizationName, setOrganizationName] = useState("My Organization");
  const [activeTab, setActiveTab] = useState("general");

  return {
    organizationName,
    setOrganizationName,
    activeTab,
    setActiveTab,
  };
}
