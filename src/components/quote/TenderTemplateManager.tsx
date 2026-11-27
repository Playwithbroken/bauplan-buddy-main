import { useMemo, useState } from "react";
import { Check, Pencil, Search, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { TenderCalculationRecipe } from "@/domain/tenderCalculation";
import type { TenderExperienceRecord } from "@/domain/tenderLearning";

type TemplateDraft = Record<
  | "templateName"
  | "trade"
  | "materialCost"
  | "laborHours"
  | "laborRate"
  | "equipmentCost"
  | "subcontractorCost"
  | "overheadPercent"
  | "riskPercent"
  | "marginPercent"
  | "explicitUnitPrice",
  string
>;

interface TenderTemplateManagerProps {
  templates: TenderExperienceRecord[];
  onUpdate: (
    id: string,
    updates: {
      templateName: string;
      trade?: string;
      recipe: Partial<TenderCalculationRecipe>;
    },
  ) => void;
  onDelete: (id: string) => void;
}

type RecipeDraftKey = Exclude<keyof TenderCalculationRecipe, "lineItemOrdinal">;

const recipeFields: Array<{
  key: RecipeDraftKey;
  label: string;
  shortLabel: string;
}> = [
  { key: "materialCost", label: "Materialkosten", shortLabel: "Material" },
  { key: "laborHours", label: "Lohnstunden", shortLabel: "Std." },
  { key: "laborRate", label: "Lohnsatz", shortLabel: "Satz" },
  { key: "equipmentCost", label: "Gerätekosten", shortLabel: "Gerät" },
  {
    key: "subcontractorCost",
    label: "Nachunternehmerkosten",
    shortLabel: "NU",
  },
  {
    key: "overheadPercent",
    label: "Gemeinkosten in Prozent",
    shortLabel: "GK %",
  },
  { key: "riskPercent", label: "Risiko in Prozent", shortLabel: "Risiko %" },
  { key: "marginPercent", label: "Marge in Prozent", shortLabel: "Marge %" },
  {
    key: "explicitUnitPrice",
    label: "Direkter Einheitspreis",
    shortLabel: "EP direkt",
  },
];

function draftFromTemplate(template: TenderExperienceRecord): TemplateDraft {
  return {
    templateName: template.templateName ?? template.lineItem.title,
    trade: template.trade ?? "",
    materialCost: String(template.recipe.materialCost),
    laborHours: String(template.recipe.laborHours),
    laborRate: String(template.recipe.laborRate),
    equipmentCost: String(template.recipe.equipmentCost),
    subcontractorCost: String(template.recipe.subcontractorCost),
    overheadPercent: String(template.recipe.overheadPercent),
    riskPercent: String(template.recipe.riskPercent),
    marginPercent: String(template.recipe.marginPercent),
    explicitUnitPrice: String(template.recipe.explicitUnitPrice),
  };
}

function parseDraftNumber(value: string) {
  const compact = value.trim().replace(/\s/g, "");
  if (!compact) return 0;
  const normalized = compact.includes(",")
    ? compact.replace(/\./g, "").replace(",", ".")
    : compact;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function formatRecipeSummary(recipe: TenderCalculationRecipe) {
  const values = [
    recipe.materialCost > 0 ? `Material ${recipe.materialCost} €` : "",
    recipe.laborHours > 0 ? `${recipe.laborHours} Std.` : "",
    recipe.laborRate > 0 ? `Lohn ${recipe.laborRate} €/Std.` : "",
    recipe.explicitUnitPrice > 0 ? `EP ${recipe.explicitUnitPrice} €` : "",
  ].filter(Boolean);
  return values.join(" · ") || "Noch kein Kostenansatz";
}

export function TenderTemplateManager({
  templates,
  onUpdate,
  onDelete,
}: TenderTemplateManagerProps) {
  const [filter, setFilter] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<TemplateDraft | null>(null);
  const normalizedFilter = filter.trim().toLocaleLowerCase("de-DE");
  const visibleTemplates = useMemo(
    () =>
      templates.filter((template) =>
        [
          template.templateName,
          template.trade,
          template.lineItem.title,
          template.lineItem.unit,
        ]
          .filter(Boolean)
          .join(" ")
          .toLocaleLowerCase("de-DE")
          .includes(normalizedFilter),
      ),
    [normalizedFilter, templates],
  );

  const stopEditing = () => {
    setEditingId(null);
    setDraft(null);
  };

  return (
    <Card>
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-lg">Kalkulationsvorlagen</CardTitle>
            <p className="text-sm text-muted-foreground">
              Wiederverwendbare lokale Kostenansätze für ähnliche LV-Positionen.
            </p>
          </div>
          <span className="text-sm text-muted-foreground">
            {templates.length} Vorlage{templates.length === 1 ? "" : "n"}
          </span>
        </div>
        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            aria-label="Kalkulationsvorlagen durchsuchen"
            className="pl-9"
            value={filter}
            placeholder="Name, Gewerk oder Leistung suchen"
            onChange={(event) => setFilter(event.target.value)}
          />
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {!visibleTemplates.length ? (
          <p className="px-5 pb-5 text-sm text-muted-foreground">
            {normalizedFilter
              ? "Keine passende Kalkulationsvorlage gefunden."
              : "Noch keine Kalkulationsvorlagen gespeichert."}
          </p>
        ) : (
          <div className="divide-y border-t">
            {visibleTemplates.map((template) => {
              const isEditing = editingId === template.id && draft;
              if (isEditing) {
                return (
                  <form
                    key={template.id}
                    className="space-y-3 p-4"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (!draft.templateName.trim()) return;
                      onUpdate(template.id, {
                        templateName: draft.templateName,
                        trade: draft.trade || undefined,
                        recipe: Object.fromEntries(
                          recipeFields.map(({ key }) => [
                            key,
                            parseDraftNumber(draft[key]),
                          ]),
                        ),
                      });
                      stopEditing();
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") stopEditing();
                    }}
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="grid gap-1 text-xs text-muted-foreground">
                        Vorlagenname
                        <Input
                          autoFocus
                          aria-label="Vorlagenname"
                          value={draft.templateName}
                          onChange={(event) =>
                            setDraft({ ...draft, templateName: event.target.value })
                          }
                        />
                      </label>
                      <label className="grid gap-1 text-xs text-muted-foreground">
                        Gewerk
                        <Input
                          aria-label="Gewerk der Kalkulationsvorlage"
                          value={draft.trade}
                          placeholder="z. B. Stahlbau"
                          onChange={(event) =>
                            setDraft({ ...draft, trade: event.target.value })
                          }
                        />
                      </label>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
                      {recipeFields.map(({ key, label, shortLabel }) => (
                        <label
                          key={key}
                          className="grid gap-1 text-xs text-muted-foreground"
                        >
                          {shortLabel}
                          <Input
                            aria-label={`${label} der Kalkulationsvorlage`}
                            inputMode="decimal"
                            value={draft[key]}
                            onChange={(event) =>
                              setDraft({ ...draft, [key]: event.target.value })
                            }
                          />
                        </label>
                      ))}
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        title="Bearbeitung abbrechen"
                        aria-label="Bearbeitung abbrechen"
                        onClick={stopEditing}
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        type="submit"
                        size="icon"
                        title="Vorlage speichern"
                        aria-label="Vorlage speichern"
                        disabled={!draft.templateName.trim()}
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </form>
                );
              }

              return (
                <div
                  key={template.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">
                        {template.templateName ?? template.lineItem.title}
                      </p>
                      {template.trade ? (
                        <span className="rounded border px-2 py-0.5 text-xs text-muted-foreground">
                          {template.trade}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {template.lineItem.title} · {template.lineItem.unit ?? "ohne Einheit"}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatRecipeSummary(template.recipe)}
                    </p>
                  </div>
                  <div className="flex shrink-0 justify-end gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      title="Vorlage bearbeiten"
                      aria-label={`Vorlage ${template.templateName ?? template.lineItem.title} bearbeiten`}
                      onClick={() => {
                        setEditingId(template.id);
                        setDraft(draftFromTemplate(template));
                      }}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      title="Vorlage löschen"
                      aria-label={`Vorlage ${template.templateName ?? template.lineItem.title} löschen`}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Kalkulationsvorlage „${template.templateName ?? template.lineItem.title}“ löschen?`,
                          )
                        ) {
                          onDelete(template.id);
                        }
                      }}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default TenderTemplateManager;
