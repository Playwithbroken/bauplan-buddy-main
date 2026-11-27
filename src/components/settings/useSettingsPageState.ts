import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import {
  DEFAULT_BRAND_COLORS,
  extractColorsFromImage,
  type ExtractedBrandColors,
} from "@/components/settings/settingsBranding";
import { createSettingsCards } from "@/components/settings/settingsCards";

type Theme = "light" | "dark" | "high-contrast" | "high-contrast-dark";
type Density = "compact" | "comfortable" | "spacious";

const THEME_STORAGE_KEY = "theme";
const DENSITY_STORAGE_KEY = "density";
const REDUCED_MOTION_STORAGE_KEY = "reducedMotion";
const COMPANY_LOGO_STORAGE_KEY = "bauplan_company_logo";
const VISIBLE_SETTINGS_TABS = new Set([
  "general",
  "appearance",
  "accessibility",
  "documents",
  "advanced",
  "desktop",
]);

const readStoredTheme = (): Theme =>
  (localStorage.getItem(THEME_STORAGE_KEY) as Theme) || "light";

const readStoredDensity = (): Density =>
  (localStorage.getItem(DENSITY_STORAGE_KEY) as Density) || "comfortable";

const readStoredBrandColors = (): ExtractedBrandColors => ({
  primary:
    localStorage.getItem("brandColor_primary") || DEFAULT_BRAND_COLORS.primary,
  secondary:
    localStorage.getItem("brandColor_secondary") ||
    DEFAULT_BRAND_COLORS.secondary,
  accent:
    localStorage.getItem("brandColor_accent") || DEFAULT_BRAND_COLORS.accent,
});

export function useSettingsPageState() {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const logoUploadInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState(() => {
    const requestedTab = searchParams.get("tab");
    return requestedTab && VISIBLE_SETTINGS_TABS.has(requestedTab)
      ? requestedTab
      : "general";
  });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [theme, setTheme] = useState<Theme>(readStoredTheme);
  const [density, setDensity] = useState<Density>(readStoredDensity);
  const [reducedMotion, setReducedMotion] = useState(
    localStorage.getItem(REDUCED_MOTION_STORAGE_KEY) === "true",
  );
  const [brandColors, setBrandColors] = useState<ExtractedBrandColors>(
    readStoredBrandColors,
  );
  const [companyLogo, setCompanyLogo] = useState<string | null>(
    localStorage.getItem(COMPANY_LOGO_STORAGE_KEY),
  );
  const [showNumberingManager, setShowNumberingManager] = useState(false);
  const [showTemplateDialog, setShowTemplateDialog] = useState(false);
  const [showBackupSecurity, setShowBackupSecurity] = useState(false);
  const [showPresetsManager, setShowPresetsManager] = useState(false);

  useEffect(() => {
    setSearchParams({ tab: activeTab }, { replace: true });
  }, [activeTab, setSearchParams]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("light", "dark", "hc");
    root.removeAttribute("data-theme");

    if (theme === "high-contrast") {
      root.classList.add("hc");
      root.setAttribute("data-theme", "high-contrast");
    } else if (theme === "high-contrast-dark") {
      root.classList.add("hc", "dark");
      root.setAttribute("data-theme", "high-contrast-dark");
    } else {
      root.classList.add(theme);
    }

    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove(
      "density-compact",
      "density-comfortable",
      "density-spacious",
    );
    root.classList.add(`density-${density}`);
    localStorage.setItem(DENSITY_STORAGE_KEY, density);
  }, [density]);

  useEffect(() => {
    document.documentElement.setAttribute(
      "data-reduced-motion",
      reducedMotion ? "true" : "false",
    );
    localStorage.setItem(REDUCED_MOTION_STORAGE_KEY, reducedMotion.toString());
  }, [reducedMotion]);

  useEffect(() => {
    localStorage.setItem("brandColor_primary", brandColors.primary);
    localStorage.setItem("brandColor_secondary", brandColors.secondary);
    localStorage.setItem("brandColor_accent", brandColors.accent);
  }, [brandColors]);

  const updateBrandColor = useCallback(
    (field: keyof ExtractedBrandColors, value: string) => {
      setBrandColors((prev) => ({
        ...prev,
        [field]: value,
      }));
    },
    [],
  );

  const applyBrandPreset = useCallback((colors: ExtractedBrandColors) => {
    setBrandColors(colors);
  }, []);

  const clearCompanyLogo = useCallback(() => {
    setCompanyLogo(null);
    localStorage.removeItem(COMPANY_LOGO_STORAGE_KEY);
  }, []);

  const openLogoPicker = useCallback(() => {
    logoUploadInputRef.current?.click();
  }, []);

  const handleLogoFileChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onloadend = async () => {
        const logoData = reader.result as string;
        setCompanyLogo(logoData);
        localStorage.setItem(COMPANY_LOGO_STORAGE_KEY, logoData);

        try {
          const extractedColors = await extractColorsFromImage(logoData);
          setBrandColors({
            primary: extractedColors.primary,
            secondary: extractedColors.secondary,
            accent: extractedColors.accent,
          });

          toast({
            title: "Farben automatisch extrahiert!",
            description:
              "Wir haben die Hauptfarben aus Ihrem Logo erkannt und angewendet. Sie koennen diese jederzeit manuell anpassen.",
          });
        } catch (error) {
          console.error("Color extraction failed:", error);
          toast({
            title: "Logo hochgeladen",
            description:
              "Logo wurde gespeichert. Farben koennen Sie manuell anpassen.",
          });
        }
      };

      reader.readAsDataURL(file);
      event.target.value = "";
    },
    [toast],
  );

  const settingsCards = useMemo(
    () =>
      createSettingsCards({
        openBackupSecurity: () => setShowBackupSecurity(true),
        openNumberingManager: () => setShowNumberingManager(true),
        openPresetsManager: () => setShowPresetsManager(true),
        openTemplateDialog: () => setShowTemplateDialog(true),
      }),
    [],
  );

  return {
    logoUploadInputRef,
    activeTab,
    setActiveTab,
    isFullscreen,
    setIsFullscreen,
    theme,
    setTheme,
    density,
    setDensity,
    reducedMotion,
    setReducedMotion,
    brandColors,
    updateBrandColor,
    applyBrandPreset,
    companyLogo,
    clearCompanyLogo,
    openLogoPicker,
    handleLogoFileChange,
    settingsCards,
    showNumberingManager,
    setShowNumberingManager,
    showTemplateDialog,
    setShowTemplateDialog,
    showBackupSecurity,
    setShowBackupSecurity,
    showPresetsManager,
    setShowPresetsManager,
  };
}
