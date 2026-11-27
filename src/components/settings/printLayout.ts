import type { PrintSettings } from "@/components/settings/printSettingsTypes";

export function getPrintLayout(settings: PrintSettings) {
  const paper =
    settings.paperSize === "Letter"
      ? { portraitWidth: "216mm", portraitHeight: "279mm" }
      : { portraitWidth: "210mm", portraitHeight: "297mm" };
  const marginMm =
    settings.marginPreset === "compact"
      ? 12
      : settings.marginPreset === "wide"
        ? 24
        : 18;
  const isLandscape = settings.orientation === "landscape";

  return {
    pageWidth: isLandscape ? paper.portraitHeight : paper.portraitWidth,
    pageHeight: isLandscape ? paper.portraitWidth : paper.portraitHeight,
    marginMm,
    label: `${settings.paperSize}, ${
      isLandscape ? "Querformat" : "Hochformat"
    }, ${settings.marginPreset === "compact" ? "schmale" : settings.marginPreset === "wide" ? "breite" : "normale"} Ränder`,
  };
}
