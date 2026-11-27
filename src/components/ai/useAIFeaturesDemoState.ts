import { useState } from "react";
import type { ExtractedData } from "@/services/aiDocumentService";

export function useAIFeaturesDemoState() {
  const [extractedData, setExtractedData] = useState<ExtractedData | null>(null);
  const [openDialogs, setOpenDialogs] = useState<string[]>([]);

  const handleDataExtracted = (data: ExtractedData) => {
    console.log("Extracted data:", data);
    setExtractedData(data);
  };

  const openDialog = () => {
    setOpenDialogs((current) => [...current, (current.length + 1).toString()]);
  };

  const closeDialog = (id: string) => {
    setOpenDialogs((current) => current.filter((dialogId) => dialogId !== id));
  };

  const closeAllDialogs = () => {
    setOpenDialogs([]);
  };

  return {
    extractedData,
    openDialogs,
    handleDataExtracted,
    openDialog,
    closeDialog,
    closeAllDialogs,
  };
}
