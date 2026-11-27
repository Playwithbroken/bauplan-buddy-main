import React from "react";
import { useSearchParams } from "react-router-dom";
import {
  MultiWindowDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DialogFrame } from "@/components/ui/dialog-frame";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTheme } from "@/hooks/useTheme";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import type { ThemeMode } from "@/contexts/ThemeContext";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRequestShortcuts?: () => void;
}

const themeOptions: Array<{
  label: string;
  value: ThemeMode;
  description: string;
}> = [
  {
    label: "System",
    value: "system",
    description: "Folgt automatisch den Systemeinstellungen.",
  },
  {
    label: "Hell",
    value: "light",
    description: "Helles Erscheinungsbild mit klaren Kontrasten.",
  },
  {
    label: "Dunkel",
    value: "dark",
    description: "Dunkles Erscheinungsbild für wenig Licht.",
  },
  {
    label: "Hoher Kontrast (Hell)",
    value: "high-contrast",
    description: "Maximale Lesbarkeit mit hellem Hintergrund.",
  },
  {
    label: "Hoher Kontrast (Dunkel)",
    value: "high-contrast-dark",
    description: "Maximale Lesbarkeit mit dunklem Hintergrund.",
  },
];

const TAB_KEYS = [
  "appearance",
  "shortcuts",
] as const;
type TabKey = (typeof TAB_KEYS)[number];

const isTabKey = (value: string | null): value is TabKey =>
  !!value && (TAB_KEYS as readonly string[]).includes(value);

const SettingsDialog: React.FC<SettingsDialogProps> = ({
  open,
  onOpenChange,
  onRequestShortcuts,
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get("tab");
  const activeTab: TabKey = isTabKey(urlTab) ? urlTab : "appearance";

  const { theme, setTheme, isHighContrast, setHighContrast } = useTheme();
  const {
    isEnabled: shortcutsEnabled,
    shouldShowHints,
    setEnabled: setShortcutsEnabled,
    setShowHints,
  } = useKeyboardShortcuts();

  const currentTheme = theme;

  const handleTabChange = (value: string) => {
    const nextTab: TabKey = isTabKey(value) ? value : "appearance";
    const nextSearch = new URLSearchParams(searchParams);
    nextSearch.set("tab", nextTab);
    setSearchParams(nextSearch, { replace: true });
  };

  const handleThemeChange = (value: string) => {
    setTheme(value as ThemeMode);
  };

  return (
    <MultiWindowDialog open={open} onOpenChange={onOpenChange}>
      <DialogFrame
        title="Einstellungen"
        description="Globale Einstellungen für Erscheinungsbild und Tastaturkürzel."
        width="max-w-4xl"
        modal={false}
        onClose={() => onOpenChange(false)}
        footer={
          <div className="flex justify-end pt-2 border-t w-full">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Schließen
            </Button>
          </div>
        }
      >
        <Tabs
          value={activeTab}
          onValueChange={handleTabChange}
          className="flex-1 overflow-hidden"
        >
          <TabsList className="flex w-full gap-2 overflow-x-auto">
            <TabsTrigger value="appearance">Erscheinungsbild</TabsTrigger>
            <TabsTrigger value="shortcuts">Tastaturkürzel</TabsTrigger>
          </TabsList>

          <div className="overflow-y-auto max-h-[60vh] mt-4 pr-1">
            <TabsContent value="appearance" className="space-y-4 m-0">
              <section className="space-y-4">
                <div>
                  <h3 className="text-lg font-medium">Erscheinungsbild</h3>
                  <p className="text-sm text-muted-foreground">
                    Wählen Sie das bevorzugte Theme und passen Sie Kontraste
                    oder Animationen an.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="theme-select">Theme</Label>
                  <Select
                    value={currentTheme}
                    onValueChange={handleThemeChange}
                  >
                    <SelectTrigger
                      id="theme-select"
                      aria-label="Theme auswählen"
                    >
                      <SelectValue placeholder="Theme auswählen" />
                    </SelectTrigger>
                    <SelectContent>
                      {themeOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          <div className="flex flex-col text-left">
                            <span>{option.label}</span>
                            <span className="text-xs text-muted-foreground">
                              {option.description}
                            </span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center justify-between rounded-lg border p-4">
                  <div>
                    <p className="text-sm font-medium">Hoher Kontrast</p>
                    <p className="text-xs text-muted-foreground">
                      Aktivieren Sie den Kontrastmodus über die Schaltfläche
                      unten rechts oder per Tastaturkürzel.
                    </p>
                  </div>
                  <Switch
                    aria-label="Hoher Kontrast aktivieren"
                    checked={isHighContrast}
                    onCheckedChange={setHighContrast}
                  />
                </div>
              </section>
            </TabsContent>

            <TabsContent value="shortcuts" className="space-y-4 m-0">
              <section className="space-y-4">
                <div>
                  <h3 className="text-lg font-medium">Tastaturkürzel</h3>
                  <p className="text-sm text-muted-foreground">
                    Steuern Sie globale Tastenkürzel und kontextuelle Hinweise.
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between rounded-lg border p-4">
                    <div>
                      <p className="text-sm font-medium">
                        Tastaturkürzel aktivieren
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Aktiviert globale Tastenkürzel für Navigation und
                        Aktionen.
                      </p>
                    </div>
                    <Switch
                      aria-label="Tastaturkürzel aktivieren"
                      checked={shortcutsEnabled}
                      onCheckedChange={setShortcutsEnabled}
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-lg border p-4">
                    <div>
                      <p className="text-sm font-medium">
                        Shortcut-Hinweise anzeigen
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Blendet Hinweise in Tooltips oder Buttons ein, sofern
                        verfügbar.
                      </p>
                    </div>
                    <Switch
                      aria-label="Shortcut-Hinweise aktivieren"
                      checked={shouldShowHints}
                      onCheckedChange={setShowHints}
                    />
                  </div>

                  <Button
                    variant="outline"
                    className="w-full md:w-auto"
                    onClick={() => {
                      onOpenChange(false);
                      onRequestShortcuts?.();
                    }}
                  >
                    Tastaturkürzel verwalten
                  </Button>
                </div>
              </section>
            </TabsContent>

          </div>
        </Tabs>
      </DialogFrame>
    </MultiWindowDialog>
  );
};

export default SettingsDialog;
