import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Hammer,
  Link2,
  Wrench,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  excelCalculationTemplates,
  type ExcelCalculationField,
} from "./excelCalculationTemplates";
import {
  buildExcelCalculationHandoff,
  buildExcelCalculationQuoteDraft,
  buildExcelCalculationWorkbook,
  getExcelCalculationValueSourceLabel,
  parseExcelCalculationWorkbook,
  prepareExcelCalculation,
  type ExcelCalculationResult,
  type ExcelCalculationQuoteDraft,
  type ExcelCalculationValues,
} from "./excelCalculationWorkflow";
import {
  defaultCalculationProfile,
  hasCalculationProfileValues,
  type CalculationProfile,
} from "@/domain/calculationProfile";

const EXAMPLE_REQUESTS = [
  "Geländer aus Stahl S235, verzinkt, Höhe 1,10 m, Länge 12,5 m, 5 Felder, inkl. Montage, Ort München.",
  "Außentreppe aus verzinktem Stahl, 1 Stk, Breite 1,20 m, 14 Stufen, Montage in Augsburg.",
  "Vordach aus Stahl mit Glas, 2,40 m Breite, 1,50 m Ausladung, 1 Stk, pulverbeschichtet, Montage in Regensburg.",
];

const initialRequest = EXAMPLE_REQUESTS[0];

function downloadLocalFile(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
  }).format(value);
}

function renderFieldInput(
  field: ExcelCalculationField,
  value: string | number | boolean | undefined,
  onChange: (nextValue: string | number | boolean) => void,
) {
  if (field.type === "select") {
    return (
      <Select
        value={value === undefined ? "" : String(value)}
        onValueChange={(nextValue) => onChange(nextValue)}
      >
        <SelectTrigger>
          <SelectValue placeholder={`${field.label} wählen`} />
        </SelectTrigger>
        <SelectContent>
          {field.options?.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (field.type === "boolean") {
    return (
      <Select
        value={typeof value === "boolean" ? (value ? "ja" : "nein") : ""}
        onValueChange={(nextValue) => onChange(nextValue === "ja")}
      >
        <SelectTrigger>
          <SelectValue placeholder="Bitte wählen" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="ja">Ja</SelectItem>
          <SelectItem value="nein">Nein</SelectItem>
        </SelectContent>
      </Select>
    );
  }

  return (
    <Input
      value={value === undefined ? "" : String(value)}
      onChange={(event) =>
        onChange(
          field.type === "number"
            ? event.target.value === ""
              ? ""
              : Number(event.target.value)
            : event.target.value,
        )
      }
      placeholder={field.unit ? `${field.label} in ${field.unit}` : field.label}
      type={field.type === "number" ? "number" : "text"}
    />
  );
}

export function ExcelCalculationWorkbench({
  onCreateQuoteDraft,
  calculationProfile = defaultCalculationProfile,
}: {
  onCreateQuoteDraft?: (draft: ExcelCalculationQuoteDraft) => void;
  calculationProfile?: CalculationProfile;
}) {
  const [requestText, setRequestText] = useState(initialRequest);
  const [overrides, setOverrides] = useState<ExcelCalculationValues>({});
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [calculationResult, setCalculationResult] =
    useState<ExcelCalculationResult | null>(null);
  const [calculationTransferred, setCalculationTransferred] = useState(false);

  const preparation = useMemo(
    () => prepareExcelCalculation(requestText, overrides),
    [overrides, requestText],
  );

  const selectedTemplate = preparation.template;
  const actionBlocked = !preparation.canPrepareExcelRun;
  const reviewRequired = preparation.requiresManualReview;
  const quoteDraft = useMemo(
    () =>
      calculationResult
        ? buildExcelCalculationQuoteDraft(preparation, calculationResult)
        : null,
    [calculationResult, preparation],
  );
  const sourceByField = useMemo(
    () => new Map(preparation.excelInputMap.map((entry) => [entry.fieldId, entry.source])),
    [preparation.excelInputMap],
  );

  const downloadExcelHandoff = async () => {
    const handoff = buildExcelCalculationHandoff(
      preparation,
      calculationProfile,
    );
    if (!handoff) {
      setActionMessage("Die Excel-Übergabe ist erst mit vollständigen Pflichtwerten möglich.");
      return;
    }

    try {
      const workbookData = await buildExcelCalculationWorkbook(handoff);
      downloadLocalFile(
        `bauplan-buddy-${handoff.templateId}-uebergabe.xlsx`,
        new Blob([workbookData], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      );
      setActionMessage("Excel-Übergabearbeitsmappe wurde heruntergeladen.");
    } catch {
      setActionMessage("Excel-Übergabearbeitsmappe konnte nicht erstellt werden.");
    }
  };

  const downloadLvText = () => {
    const position = preparation.generatedPosition;
    if (!position || actionBlocked || reviewRequired) return;
    const content = [
      position.title,
      "",
      position.lvText,
      "",
      `Menge: ${position.quantity ?? "-"} ${position.unit}`,
      `Preisquelle: ${position.unitPriceSource}`,
      ...(calculationResult?.isComplete
        ? [
            `Einheitspreis: ${formatCurrency(calculationResult.values.unitPrice)}`,
            `Gesamtpreis: ${formatCurrency(calculationResult.values.totalPrice)}`,
          ]
        : []),
    ].join("\r\n");
    downloadLocalFile(
      `bauplan-buddy-${selectedTemplate?.id ?? "position"}-lv-text.txt`,
      new Blob([content], { type: "text/plain;charset=utf-8" }),
    );
    setActionMessage("LV-Text wurde heruntergeladen.");
  };

  const importCalculatedWorkbook = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.name.toLocaleLowerCase("de-DE").endsWith(".xlsx")) {
      setCalculationResult(null);
      setActionMessage("Bitte eine Excel-Datei im Format .xlsx auswählen.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setCalculationResult(null);
      setActionMessage("Die Excel-Datei ist größer als 10 MB und wird nicht eingelesen.");
      return;
    }
    const handoff = buildExcelCalculationHandoff(
      preparation,
      calculationProfile,
    );
    if (!handoff) {
      setActionMessage("Die Anfrage muss vor dem Excel-Rückimport vollständig sein.");
      return;
    }

    try {
      const result = await parseExcelCalculationWorkbook(
        await file.arrayBuffer(),
        handoff,
      );
      setCalculationResult(result);
      setCalculationTransferred(false);
      setActionMessage(
        result.isComplete
          ? "Excel-Rückgabewerte wurden eingelesen."
          : "Excel-Datei wurde eingelesen, enthält aber noch nicht alle Rückgabewerte.",
      );
    } catch {
      setCalculationResult(null);
      setActionMessage("Excel-Rückgabedatei konnte nicht gelesen werden.");
    }
  };

  return (
    <div className="space-y-6">
      <Card className="border-border/60">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Hammer className="h-5 w-5 text-blue-600" />
            Metallbau-Kalkulationsstation
          </CardTitle>
          <CardDescription>
            Für Metallbau-Anfragen: Bauteil erkennen, Excel-Template wählen,
            Pflichtwerte prüfen und die Kalkulation sauber ins Angebot
            zurückholen. Die Preislogik bleibt bewusst in Excel.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="excel-request">Anfrage / Ausschreibung</Label>
            <Textarea
              id="excel-request"
              value={requestText}
              onChange={(event) => {
                setRequestText(event.target.value);
                setActionMessage(null);
                setCalculationResult(null);
              }}
              rows={5}
              placeholder="Beschreiben Sie das Metallbau-Bauteil und alle bekannten Parameter."
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {EXAMPLE_REQUESTS.map((example, index) => (
              <Button
                key={`${index}-${example}`}
                variant="outline"
                size="sm"
                onClick={() => {
                  setRequestText(example);
                  setOverrides({});
                  setActionMessage(null);
                  setCalculationResult(null);
                }}
              >
                Beispiel {index + 1}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Badge variant={selectedTemplate ? "default" : "outline"}>
              {selectedTemplate
                ? `${selectedTemplate.name} erkannt (${Math.round(
                    preparation.confidence * 100,
                  )}%)`
                : "Kein Excel-Template erkannt"}
            </Badge>
            {selectedTemplate && (
              <Badge variant="outline">
                Workbook: {selectedTemplate.workbookFile}
              </Badge>
            )}
            {selectedTemplate && (
              <Badge variant="outline">{selectedTemplate.trade}</Badge>
            )}
          </div>
        </CardContent>
      </Card>

      {selectedTemplate ? (
        <>
          <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
            <Card className="border-border/60">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Wrench className="h-5 w-5 text-amber-600" />
                  Extrahierte Parameter
                </CardTitle>
                <CardDescription>
                  Pflichtwerte zuerst. Fehlende Angaben werden vor dem
                  Excel-Lauf sichtbar gemacht.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2">
                {selectedTemplate.fields.map((field) => (
                  <div key={field.id} className="space-y-2">
                    <Label>
                      {field.label}
                      {field.required ? " *" : ""}
                      {field.unit ? ` (${field.unit})` : ""}
                    </Label>
                    {renderFieldInput(field, preparation.values[field.id], (nextValue) => {
                      setOverrides((current) => ({ ...current, [field.id]: nextValue }));
                      setActionMessage(null);
                      setCalculationResult(null);
                    })}
                    <div className="flex min-h-5 flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>Excel-Zelle: {field.excelCell}</span>
                      <span>
                        {getExcelCalculationValueSourceLabel(
                          sourceByField.get(field.id) ?? "missing",
                        )}
                      </span>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card className="border-border/60">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertCircle className="h-5 w-5 text-orange-600" />
                  Pflichtfelder und Freigabe
                </CardTitle>
                <CardDescription>
                  Der Kalkulator sieht sofort, ob die Anfrage Excel-reif ist.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border border-border/60 bg-muted/30 p-4">
                  <p className="text-sm font-medium">Fehlende Pflichtwerte</p>
                  {preparation.missingRequiredFields.length === 0 ? (
                    <div className="mt-3 flex items-center gap-2 text-sm text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                      Alle Pflichtwerte für die Excel-Übergabe vorhanden
                    </div>
                  ) : (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {preparation.missingRequiredFields.map((field) => (
                        <Badge key={field.id} variant="destructive">
                          {field.label}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                {preparation.warnings.length ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
                    <p className="text-sm font-medium">Prüfhinweise</p>
                    <ul className="mt-3 space-y-2 text-sm">
                      {preparation.warnings.map((warning) => (
                        <li key={warning} className="flex gap-2">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>{warning}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <div className="rounded-lg border border-border/60 bg-muted/30 p-4">
                  <p className="text-sm font-medium">Systementscheidung</p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Gewerk: {selectedTemplate.trade}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Bauteiltyp: {selectedTemplate.bauteilType}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Template: {selectedTemplate.workbookFile}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Regel: Metallbau-Anfrage verstehen -&gt; Excel befüllen
                    -&gt; Kalkulation prüfen -&gt; LV-/Angebotsposition erzeugen
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
            <Card className="border-border/60">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileSpreadsheet className="h-5 w-5 text-green-600" />
                  Excel-Übergabe
                </CardTitle>
                <CardDescription>
                  Diese Zuordnung geht 1:1 in definierte Zellen der
                  Kalkulationsdatei.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {preparation.excelInputMap.map((entry) => (
                    <div
                      key={entry.fieldId}
                      className="flex items-center justify-between rounded-lg border border-border/60 p-3"
                    >
                      <div>
                        <p className="text-sm font-medium">{entry.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {entry.excelCell}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <span className="text-xs text-muted-foreground">
                          {getExcelCalculationValueSourceLabel(entry.source)}
                        </span>
                        <Badge variant="outline">{entry.value}</Badge>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 rounded-lg border border-dashed border-blue-300 bg-blue-50/70 p-4 text-sm text-blue-900 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-100">
                  Die Übergabearbeitsmappe enthält Eingabewerte und einen
                  nachvollziehbaren Kostenansatz für Material, Lohn, Gerät,
                  Nachunternehmer, Gemeinkosten, Risiko und Marge. Preise werden
                  nicht vorbelegt.
                  {hasCalculationProfileValues(calculationProfile)
                    ? " Gespeicherte Firmenwerte werden als prüfbare Vorschläge eingetragen."
                    : " In den Einstellungen sind noch keine Firmenwerte hinterlegt."}
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/60">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Link2 className="h-5 w-5 text-indigo-600" />
                  Rückführung ins Angebot
                </CardTitle>
                <CardDescription>
                  Aus Excel kommt der Preis, aus dem System die saubere
                  Positionsstruktur für Angebot oder Ausschreibungsblatt.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {preparation.generatedPosition && (
                  <div className="rounded-lg border border-border/60 p-4">
                    <p className="text-sm font-medium">
                      {preparation.generatedPosition.title}
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {preparation.generatedPosition.description}
                    </p>
                    <div className="mt-4 rounded-md bg-muted/40 p-3">
                      <p className="text-xs text-muted-foreground">
                        LV- / Ausschreibungstext
                      </p>
                      <p className="mt-1 text-sm font-medium">
                        {preparation.generatedPosition.lvText}
                      </p>
                    </div>
                    <div className="mt-4 grid gap-3 md:grid-cols-2">
                      <div className="rounded-md bg-muted/40 p-3">
                        <p className="text-xs text-muted-foreground">Menge</p>
                        <p className="font-medium">
                          {preparation.generatedPosition.quantity ?? "-"}{" "}
                          {preparation.generatedPosition.unit}
                        </p>
                      </div>
                      <div className="rounded-md bg-muted/40 p-3">
                        <p className="text-xs text-muted-foreground">Preisquelle</p>
                        <p className="font-medium">
                          {preparation.generatedPosition.unitPriceSource}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="rounded-lg border border-border/60 bg-muted/30 p-4">
                  <p className="text-sm font-medium">Erwartete Rückgabefelder</p>
                  <div className="mt-3 grid gap-2">
                    {preparation.outputMap.map((output) => (
                      <div
                        key={output.id}
                        className="flex items-center justify-between text-sm"
                      >
                        <span>{output.label}</span>
                        <Badge variant="outline">{output.excelCell}</Badge>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 rounded-lg border border-border/60 p-4">
                  <Label htmlFor="excel-calculation-result">
                    Berechnete Excel-Datei einlesen
                  </Label>
                  <Input
                    id="excel-calculation-result"
                    type="file"
                    accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    disabled={actionBlocked}
                    onChange={importCalculatedWorkbook}
                  />
                  <p className="text-xs text-muted-foreground">
                    Erwartet werden die Rückgabewerte aus dem Blatt Kalkulation.
                    Berechnung vorher in Excel prüfen und die Datei speichern.
                  </p>
                </div>

                {calculationResult ? (
                  <div className="space-y-3 rounded-lg border border-border/60 p-4">
                    <p className="text-sm font-medium">Eingelesene Kalkulation</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {preparation.outputMap.map((output) => {
                        const value = calculationResult.values[output.id];
                        return (
                          <div key={output.id} className="rounded-md bg-muted/40 p-3">
                            <p className="text-xs text-muted-foreground">
                              {output.label} ({output.excelCell})
                            </p>
                            <p className="font-medium">
                              {value === undefined ? "Fehlt" : formatCurrency(value)}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                    {calculationResult.warnings.map((warning) => (
                      <p key={warning} className="text-sm text-amber-700">
                        {warning}
                      </p>
                    ))}
                    {onCreateQuoteDraft ? (
                      <Button
                        type="button"
                        disabled={!quoteDraft || calculationTransferred}
                        onClick={() => {
                          if (!quoteDraft) return;
                          onCreateQuoteDraft(quoteDraft);
                          setCalculationTransferred(true);
                          setActionMessage(
                            "Kalkulation wurde als Angebotsentwurf übernommen.",
                          );
                        }}
                      >
                        {calculationTransferred
                          ? "Als Angebotsentwurf übernommen"
                          : "Als Angebotsentwurf übernehmen"}
                      </Button>
                    ) : null}
                    {!quoteDraft && calculationResult.isComplete ? (
                      <p className="text-xs text-muted-foreground">
                        Die Übernahme ist erst nach einer widerspruchsfreien
                        fachlichen Prüfung möglich.
                      </p>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-3">
                  <Button disabled={actionBlocked} onClick={downloadExcelHandoff}>
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {reviewRequired
                      ? "Excel-Übergabe mit Prüfung herunterladen"
                      : "Excel-Übergabe herunterladen"}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={actionBlocked || reviewRequired}
                    onClick={downloadLvText}
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {reviewRequired
                      ? "LV-Text nach Prüfung herunterladen"
                      : "LV-Text herunterladen"}
                  </Button>
                </div>
                {actionMessage ? (
                  <p className="text-sm text-muted-foreground" role="status">
                    {actionMessage}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          </div>

          <Card className="border-border/60">
            <CardHeader>
              <CardTitle>Verfügbare Excel-Templates</CardTitle>
              <CardDescription>
                Metallbau-first: jedes Bauteil hat sein eigenes Template,
                Pflichtfeld-Set und Zellen-Mapping.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-3">
              {excelCalculationTemplates.map((template) => (
                <div
                  key={template.id}
                  className={`rounded-lg border p-4 ${
                    selectedTemplate.id === template.id
                      ? "border-blue-500 bg-blue-50/60 dark:bg-blue-950/20"
                      : "border-border/60"
                  }`}
                >
                  <p className="font-medium">{template.name}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {template.description}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Badge variant="outline">{template.trade}</Badge>
                    <Badge variant="outline">{template.workbookFile}</Badge>
                    <Badge variant="outline">{template.fields.length} Felder</Badge>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      ) : (
        <Card className="border-border/60">
          <CardContent className="py-10 text-center">
            <AlertCircle className="mx-auto h-10 w-10 text-muted-foreground" />
            <p className="mt-4 text-lg font-medium">
              Kein passendes Excel-Template erkannt
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Formulieren Sie die Metallbau-Anfrage konkreter oder erweitern Sie
              die Template-Bibliothek für weitere Metallbau-Bauteile.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
