import { FileText, Hash, Shield } from "lucide-react";
import type { ReactNode } from "react";

export type SettingsCardDefinition = {
  id: string;
  title: string;
  description: string;
  icon: ReactNode;
  color: "blue" | "yellow" | "green" | "purple" | "indigo" | "red";
  action: () => void;
  items: string[];
};

type SettingsCardActions = {
  openBackupSecurity: () => void;
  openNumberingManager: () => void;
  openPresetsManager: () => void;
  openTemplateDialog: () => void;
};

export const createSettingsCards = ({
  openBackupSecurity,
  openNumberingManager,
  openPresetsManager,
  openTemplateDialog,
}: SettingsCardActions): SettingsCardDefinition[] => [
  {
    id: "presets",
    title: "Vorlagen & Presets",
    description: "Haeufig verwendete Leistungen, Fahrtkosten und Stundenloehne",
    icon: <FileText className="h-6 w-6" />,
    color: "blue",
    action: openPresetsManager,
    items: ["Leistungsvorlagen", "Fahrtkosten", "Stundenloehne", "Schnelleingabe"],
  },
  {
    id: "numbering",
    title: "Nummernkreise",
    description: "Verwalten Sie die automatische Nummerierung fuer alle Dokumenttypen",
    icon: <Hash className="h-6 w-6" />,
    color: "blue",
    action: openNumberingManager,
    items: [
      "Rechnungsnummern (AR-YYYY-NNNNNN)",
      "Angebotsnummern (ANG-YYYY-NNN)",
      "Projektnummern (PRJ-YYYY-NNN)",
      "Kundennummern (CUST-NNN)",
    ],
  },
  {
    id: "documents",
    title: "Dokumentvorlagen",
    description: "PDF-Vorlagen und Druckeinstellungen verwalten",
    icon: <FileText className="h-6 w-6" />,
    color: "indigo",
    action: openTemplateDialog,
    items: ["Rechnungsvorlagen", "Angebotsvorlagen", "Firmenlogos", "Druckeinstellungen"],
  },
  {
    id: "backup",
    title: "Backup & Sicherheit",
    description: "Datensicherung und Sicherheitseinstellungen",
    icon: <Shield className="h-6 w-6" />,
    color: "red",
    action: openBackupSecurity,
    items: ["Lokale Sicherung", "Datenexport", "Wiederherstellung", "Supportbericht"],
  },
];

export const getSettingsColorClasses = (color: SettingsCardDefinition["color"]) => {
  const classes = {
    blue: "text-blue-600 bg-blue-50 dark:bg-blue-900/20",
    yellow: "text-yellow-600 bg-yellow-50 dark:bg-yellow-900/20",
    green: "text-green-600 bg-green-50 dark:bg-green-900/20",
    purple: "text-purple-600 bg-purple-50 dark:bg-purple-900/20",
    indigo: "text-indigo-600 bg-indigo-50 dark:bg-indigo-900/20",
    red: "text-red-600 bg-red-50 dark:bg-red-900/20",
  };
  return classes[color] || classes.blue;
};
