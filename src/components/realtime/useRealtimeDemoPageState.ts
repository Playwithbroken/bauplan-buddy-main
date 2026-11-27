import { useState } from "react";
import { useWebSocket } from "@/hooks/useWebSocket";

export function useRealtimeDemoPageState() {
  const [testEventSent, setTestEventSent] = useState(false);
  const { send, isConnected, broadcastPresence } = useWebSocket({
    userId: "demo-user",
    tenantId: "demo-tenant",
    autoConnect: false,
  });

  const flashSuccess = () => {
    setTestEventSent(true);
    window.setTimeout(() => setTestEventSent(false), 2000);
  };

  const sendTestNotification = () => {
    send("notification", {
      type: "success",
      title: "Test-Benachrichtigung",
      message: "Dies ist eine Beispiel-Benachrichtigung aus dem Demo",
    });
    flashSuccess();
  };

  const sendProjectUpdate = () => {
    send("project_updated", {
      projectId: "demo-project-1",
      projectName: "Musterprojekt Alpha",
      description: "Status wurde aktualisiert",
    });
    flashSuccess();
  };

  const sendInvoiceUpdate = () => {
    send("invoice_paid", {
      invoiceId: "inv-12345",
      invoiceNumber: "RE-2024-001",
      amount: "5.000,00 â‚¬",
    });
    flashSuccess();
  };

  const broadcastOnlineStatus = () => {
    broadcastPresence("online");
    flashSuccess();
  };

  return {
    testEventSent,
    isConnected,
    sendTestNotification,
    sendProjectUpdate,
    sendInvoiceUpdate,
    broadcastOnlineStatus,
  };
}
