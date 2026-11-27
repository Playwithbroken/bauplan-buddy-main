import { useEffect, useState } from "react";
import AdvancedDocumentService from "@/services/advancedDocumentService";

export function useDocumentsPageState() {
  const documentService = AdvancedDocumentService;
  const [analytics, setAnalytics] = useState(
    documentService.getDocumentAnalytics()
  );

  useEffect(() => {
    const interval = window.setInterval(() => {
      setAnalytics(documentService.getDocumentAnalytics());
    }, 30000);
    return () => window.clearInterval(interval);
  }, [documentService]);

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const unit = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const index = Math.floor(Math.log(bytes) / Math.log(unit));
    return parseFloat((bytes / Math.pow(unit, index)).toFixed(1)) + " " + sizes[index];
  };

  return {
    analytics,
    formatFileSize,
  };
}
