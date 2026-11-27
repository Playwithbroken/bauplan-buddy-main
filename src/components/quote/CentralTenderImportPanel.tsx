import { useEffect, useMemo, useState } from "react";
import { Box, FileUp, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { CalculationAssistantPosition } from "@/domain/calculationAssistantDraft";
import { Model3dMeasurementDialog } from "./Model3dMeasurementDialog";
import {
  calculationPositionFromTenderItem,
  filterCustomerTenderItems,
  formatTenderOcrPages,
  matchTenderItemToServiceRecipes,
  parseTenderOcrPages,
  tenderPositionOrigin,
  type TenderReviewState,
  type TenderImportTypeFilter,
} from "@/domain/calculationTenderImport";
import type { TenderLineItem } from "@/domain/tenderLv";
import type { TenderOcrProgress } from '@/domain/tenderPdfOcr';
import { parseCalculationInputNumber } from '@/domain/tenderAutomaticCalculation';
import { normalizeCalculationUnit } from '@/domain/tenderTechnicalMatch';
import { QuoteTenderPdfLocation } from './QuoteTenderPdfLocation';
import { tenderPdfPageLabel } from '../../../backend/common/src/quoteTenderOrigin';
import type { CommercialServiceRecipeRecord } from "@/services/api/calculationCatalogApi";

interface CentralTenderImportPanelProps {
  serviceRecipes: CommercialServiceRecipeRecord[];
  reviewState: TenderReviewState;
  onImport: (input: { text?: string; file?: File }) => void;
  localPdf?: File;
  scanProgress: TenderOcrProgress | null;
  scanError: string;
  onScan: (pages: number[]) => void;
  onCancelScan: () => void;
  remainingSlots: number;
  batchSlots: number;
  tenderPositionKeys: ReadonlyMap<TenderLineItem, string>;
  adoptedTenderKeys: ReadonlySet<string>;
  disabled?: boolean;
  allocateId: () => string;
  onAdoptPosition: (position: CalculationAssistantPosition) => void;
  onAdoptBatch: (positions: CalculationAssistantPosition[]) => boolean;
}

const TYPE_LABELS: Record<TenderLineItem["type"], string> = {
  normal: "Regelposition",
  optional: "Bedarfs-/Alternativposition",
  note: "Hinweistext",
};

type ScanReview = { quantity: string; unit: string; confirmed: boolean };

export function CentralTenderImportPanel({
  serviceRecipes,
  reviewState,
  onImport,
  localPdf,
  scanProgress,
  scanError,
  onScan,
  onCancelScan,
  remainingSlots,
  batchSlots,
  tenderPositionKeys,
  adoptedTenderKeys,
  disabled = false,
  allocateId,
  onAdoptPosition,
  onAdoptBatch,
}: CentralTenderImportPanelProps) {
  const [rawText, setRawText] = useState("");
  const parsing = reviewState === "loading";
  const error = reviewState === "error" ? "Kunden-LV konnte nicht gelesen werden. Dateiformat oder Textinhalt prüfen." : "";
  const review = typeof reviewState === "object" ? reviewState : null;
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<TenderImportTypeFilter>("all");
  const [confirmedOptionals, setConfirmedOptionals] = useState<Record<string, boolean>>({});
  const [selectedRecipes, setSelectedRecipes] = useState<Record<string, string>>({});
  const [model3dOpen, setModel3dOpen] = useState(false);
  const [scanPageText, setScanPageText] = useState<string | null>(null);
  const [scanReviews, setScanReviews] = useState<Record<number, ScanReview>>({});
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const scanSelection = review?.pdf ? scanPageText ?? formatTenderOcrPages(review.pdf.suggestedPages) : '';
  const selectedPages = review?.pdf ? parseTenderOcrPages(scanSelection, review.pdf.pageCount) : [];
  const scanRunning = scanProgress !== null;
  const matchesFilter = useMemo(() => new Set(review ? filterCustomerTenderItems(review.document.items, query, typeFilter) : []), [review, query, typeFilter]);
  const rows = useMemo(() => {
    const recipes = new Map(serviceRecipes.map(recipe => [recipe.id, recipe]));
    return (review?.document.items ?? []).map((item, index) => {
      const key = tenderPositionKeys.get(item);
      const adopted = !!key && adoptedTenderKeys.has(key);
      const recipeId = selectedRecipes[index] ?? '';
      const recipe = recipes.get(recipeId) ?? null;
      const optionalConfirmed = Boolean(confirmedOptionals[index]);
      const scan = scanReviews[index] ?? { quantity: item.quantity === null ? '' : String(item.quantity).replace('.', ','), unit: item.unit ?? '', confirmed: false };
      const scanQuantity = item.pdfOcr ? parseCalculationInputNumber(scan.quantity) : null;
      const validScan = scanQuantity !== null && scanQuantity > 0 && scanQuantity <= 1000000 && !!scan.unit.trim();
      const position = adopted || (item.pdfOcr && (!scan.confirmed || !validScan)) ? null : calculationPositionFromTenderItem(item, '', {
        recipe, confirmOptional: optionalConfirmed, scanReview: item.pdfOcr ? scan : undefined,
      });
      const validSourceQuantity = item.quantity !== null && item.quantity > 0 && item.quantity <= 1000000 && !!item.unit?.trim();
      const unitMismatch = !!recipe && normalizeCalculationUnit(recipe.unit) !== normalizeCalculationUnit(item.pdfOcr ? scan.unit : item.unit);
      const batchReady = !!position && !unitMismatch && (item.pdfOcr ? validScan : validSourceQuantity && item.confidence !== 'low');
      return { item, index, key, adopted, recipeId, optionalConfirmed, scan, validScan, unitMismatch, position, batchReady };
    });
  }, [review, serviceRecipes, tenderPositionKeys, adoptedTenderKeys, selectedRecipes, confirmedOptionals, scanReviews]);
  const filteredItems = rows.filter(row => matchesFilter.has(row.item));
  const batch = rows.filter(row => selected.has(row.index) && row.batchReady);
  const eligible = filteredItems.filter(row => row.batchReady);
  const hiddenSelection = batch.filter(row => !matchesFilter.has(row.item)).length;

  useEffect(() => {
    setSelected(current => {
      const stale = rows.filter(row => current.has(row.index) && !row.batchReady);
      if (!stale.length) return current;
      const next = new Set(current);
      stale.forEach(row => next.delete(row.index));
      return next;
    });
  }, [rows]);

  function chooseRow(index: number, checked = false) {
    setSelected(current => {
      if (current.has(index) === checked) return current;
      const next = new Set(current);
      if (checked) next.add(index);
      else next.delete(index);
      return next;
    });
  }

  function positionToImport(row: typeof rows[number]) {
    if (!review || !row.position) return null;
    const tenderOrigin = tenderPositionOrigin(review, row.item, 'selection');
    return { ...row.position, id: allocateId(), ...(tenderOrigin ? { tenderOrigin } : {}), ...(row.key ? { tenderImportKey: row.key } : {}) };
  }

  function resetPositionReview() {
    setConfirmedOptionals({});
    setSelectedRecipes({});
    setScanReviews({});
    setSelected(new Set());
  }

  function runParse(input: { text?: string; file?: File }) {
    if (parsing || disabled || scanRunning) return;
    resetPositionReview();
    setScanPageText(null);
    onImport(input);
  }

  return (
    <div className="space-y-3 rounded-md border bg-muted/10 p-3">
      <div className="space-y-1">
        <p className="text-sm font-medium">Kunden-LV prüfen &amp; übernehmen</p>
        <p className="text-xs text-muted-foreground">
          PDF, GAEB (X83/X84/D83/XML), Excel/CSV oder Text lokal prüfen. Keine ungeprüften Null-Euro-Zusagen;
          Bedarfspositionen werden nur nach ausdrücklicher Bestätigung übernommen.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-2 text-sm font-medium hover:bg-muted/40">
          <FileUp className="h-4 w-4" aria-hidden="true" />
          <span>LV-Datei wählen</span>
          <input
            type="file"
            className="sr-only"
            accept=".pdf,.x83,.x84,.d83,.xml,.xlsx,.xls,.csv,.txt"
            disabled={parsing || disabled || scanRunning}
            onChange={(event) => {
              const file = event.target.files?.[0] ?? null;
              event.target.value = "";
              if (file) runParse({ file });
            }}
          />
        </label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={parsing || disabled || scanRunning || !rawText.trim()}
          onClick={() => runParse({ text: rawText })}
        >
          {parsing ? "LV wird geprüft…" : "LV-Text prüfen"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => setModel3dOpen(true)}
        >
          <Box className="mr-1.5 h-4 w-4" aria-hidden="true" />
          3D-Modell &amp; 3D-Mengenmessung
        </Button>
      </div>

      <Model3dMeasurementDialog
        open={model3dOpen}
        onOpenChange={setModel3dOpen}
        serviceRecipes={serviceRecipes}
        remainingSlots={remainingSlots}
        disabled={disabled}
        allocateId={allocateId}
        onAdoptPosition={onAdoptPosition}
      />

      <Textarea
        aria-label="Kunden-LV-Text einfügen"
        rows={3}
        value={rawText}
        disabled={parsing || disabled || scanRunning}
        placeholder="Oder LV-Positionen hier einfügen (z. B. 01.01 Stahltreppe feuerverzinkt / 2 Stk)…"
        onChange={(event) => setRawText(event.target.value)}
      />

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {review ? (
        <div className="space-y-3 border-t pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              Quelle: <strong className="text-foreground">{review.sourceLabel}</strong> ({review.document.items.length}{" "}
              Positionen erkannt)
            </span>
            {review.requiresOcrOrManualCheck ? (
              <Badge variant="outline">Manuelle/OCR-Prüfung erforderlich</Badge>
            ) : null}
          </div>

          {review.warnings.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5 text-xs text-amber-700 dark:text-amber-300">
              {review.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          ) : null}
          {review.originalFileUnavailable && <p role="status" className="text-sm text-amber-700 dark:text-amber-300">Die Originaldatei kann nicht archiviert werden. Unterstützte LV-Dateien dürfen höchstens 10 MB groß sein. Die erkannten Positionen lassen sich weiterverwenden.</p>}

          {review.pdf && localPdf && <details className="min-w-0 rounded-md border px-3 text-sm" open={review.pdf.suggestedPages.length > 0 || scanRunning || !!scanError ? true : undefined}>
            <summary className="min-h-9 cursor-pointer py-2 font-medium">Texterkennung für Scan-Seiten</summary>
            <div className="space-y-2 pb-3">
              <label className="block space-y-1">
                <span>PDF-Seiten für Texterkennung</span>
                <Input value={scanSelection} onChange={event => setScanPageText(event.target.value)} placeholder="z. B. 2-4, 7"
                  disabled={disabled || scanRunning} aria-invalid={Boolean(scanSelection && !selectedPages.length)} />
              </label>
              {scanSelection && !selectedPages.length && <p className="text-sm text-destructive">Gib Seiten oder Bereiche zwischen 1 und {review.pdf.pageCount} ein.</p>}
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" disabled={disabled || scanRunning || !selectedPages.length}
                  onClick={() => { resetPositionReview(); onScan(selectedPages); }}>Texterkennung starten</Button>
                {scanRunning && <Button type="button" size="sm" variant="outline" onClick={onCancelScan}>Texterkennung abbrechen</Button>}
              </div>
              {scanProgress && <p role="status">PDF-Seite {scanProgress.page} wird gelesen · {scanProgress.completed} von {scanProgress.total} fertig</p>}
              {scanError && <p role="alert" className="text-destructive">{scanError}</p>}
            </div>
          </details>}

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[14rem] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                aria-label="LV-Positionen suchen"
                className="pl-8"
                value={query}
                placeholder="Suche nach OZ, Text oder Einheit…"
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <select
              aria-label="LV-Positionsstatus filtern"
              className="h-10 rounded-md border bg-background px-3 text-sm"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value as TenderImportTypeFilter)}
            >
              <option value="all">Alle Positionen</option>
              <option value="normal">Regelpositionen</option>
              <option value="optional">Bedarfs-/Alternativ</option>
            </select>
          </div>

          {rows.length > 1 && <div className="space-y-2 rounded-md border p-2.5 text-sm">
            <p aria-live="polite">{batch.length} ausgewählt{hiddenSelection > 0 && ` · ${hiddenSelection} außerhalb des Filters`}</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" className="h-auto min-h-9 whitespace-normal"
                disabled={disabled || scanRunning || !eligible.some(row => !selected.has(row.index))}
                onClick={() => setSelected(current => new Set([...current, ...eligible.map(row => row.index)]))}>Geeignete Treffer auswählen</Button>
              {batch.length > 0 && <Button type="button" size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Auswahl leeren</Button>}
              <Button type="button" size="sm" className="h-auto min-h-9 whitespace-normal" disabled={disabled || scanRunning || batch.length === 0 || batch.length > batchSlots}
                onClick={() => {
                  const positions = batch.map(positionToImport);
                  if (positions.every(position => position !== null) && onAdoptBatch(positions)) setSelected(new Set());
                }}>Ausgewählte übernehmen ({batch.length})</Button>
            </div>
            {batch.length > batchSlots && <p role="status" className="text-amber-700 dark:text-amber-300">Noch {batchSlots} Plätze im Entwurf. Bitte die Auswahl verkleinern.</p>}
          </div>}

          {filteredItems.length === 0 ? (
            <p className="text-xs text-muted-foreground">Keine passenden LV-Positionen gefunden.</p>
          ) : (
            <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
              {filteredItems.map(row => {
                const { item, index: itemKey, adopted, recipeId: chosenRecipeId, optionalConfirmed, scan, validScan, unitMismatch, position, batchReady } = row;
                const matches = matchTenderItemToServiceRecipes(item, serviceRecipes);
                const isOptional = item.type === "optional";
                const isNote = item.type === "note";
                const canAdopt = !!position && !disabled && !scanRunning && remainingSlots > 0;

                return (
                  <article
                    key={itemKey}
                    className="space-y-2 rounded-md border bg-background p-2.5 text-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2">
                        {rows.length > 1 && !isNote && !adopted && <input type="checkbox" aria-label={`LV-Position ${item.ordinal} auswählen`}
                          className="mt-0.5 size-4 shrink-0" disabled={disabled || scanRunning || !batchReady} checked={selected.has(itemKey) && batchReady}
                          onChange={event => chooseRow(itemKey, event.target.checked)} />}
                        <div className="min-w-0 space-y-0.5 [overflow-wrap:anywhere]">
                          <p className="font-medium">
                            {item.ordinal ? `${item.ordinal} · ` : ""}
                            {item.title}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Menge: {item.quantity ?? "–"} {item.unit ?? ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.pdfPages && <Badge variant="outline">{tenderPdfPageLabel(item.pdfPages)}</Badge>}
                        {item.pdfOcr && <Badge variant="outline">Aus Scan gelesen</Badge>}
                        {adopted && <Badge>Bereits im Entwurf</Badge>}
                        <Badge variant={isOptional ? "secondary" : "outline"}>
                          {TYPE_LABELS[item.type]}
                        </Badge>
                        {item.confidence !== "high" ? (
                          <Badge variant="outline">Prüfhinweis ({item.confidence})</Badge>
                        ) : null}
                      </div>
                    </div>

                    {item.description && item.description !== item.title ? (
                      <p className={`text-xs text-muted-foreground ${item.pdfOcr ? 'whitespace-pre-line [overflow-wrap:anywhere]' : 'line-clamp-2'}`}>{item.description}</p>
                    ) : null}

                    {item.pdfOcr && !isNote && !adopted && <div className="space-y-2 border-t pt-2">
                      {localPdf && item.pdfPages && <QuoteTenderPdfLocation file={localPdf} pages={item.pdfPages} />}
                      <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2">
                        <label className="min-w-0 space-y-1"><span>Menge für den Entwurf</span><Input inputMode="decimal" maxLength={40}
                          disabled={disabled || scanRunning} value={scan.quantity} onChange={event => { chooseRow(itemKey); setScanReviews(rows => ({ ...rows, [itemKey]: { ...scan, quantity: event.target.value, confirmed: false } })); }} /></label>
                        <label className="min-w-0 space-y-1"><span>Einheit für den Entwurf</span><Input maxLength={20}
                          disabled={disabled || scanRunning} value={scan.unit} onChange={event => { chooseRow(itemKey); setScanReviews(rows => ({ ...rows, [itemKey]: { ...scan, unit: event.target.value, confirmed: false } })); }} /></label>
                      </div>
                      <label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5 size-4 shrink-0" disabled={disabled || scanRunning || !validScan}
                        checked={scan.confirmed} onChange={event => setScanReviews(rows => ({ ...rows, [itemKey]: { ...scan, confirmed: event.target.checked } }))} />
                        Position, Menge und Einheit am Original geprüft</label>
                      {unitMismatch && <p className="text-amber-700 dark:text-amber-300">Bitte ein Rezept mit passender Einheit wählen oder ohne Rezept übernehmen.</p>}
                    </div>}

                    {matches.length > 0 && !isNote && !adopted ? (
                      <div className="space-y-1">
                        <label className="block text-xs font-medium">
                          Passendes Leistungsrezept (optional)
                          <select
                            aria-label={`Rezept für ${item.ordinal || item.title}`}
                            className="mt-1 h-9 w-full rounded-md border bg-background px-2 text-xs"
                            value={chosenRecipeId}
                            onChange={(event) => {
                              chooseRow(itemKey);
                              setSelectedRecipes((prev) => ({
                                ...prev,
                                [itemKey]: event.target.value,
                              }));
                            }}
                          >
                            <option value="">Ohne Rezept (eigene Kosten erfassen)</option>
                            {matches.map((match) => (
                              <option key={match.recipe.id} value={match.recipe.id}>
                                {match.recipe.code} · {match.recipe.name} ({match.recipe.unit})
                                {match.unitMismatch ? " [Einheit prüfen]" : ""}
                              </option>
                            ))}
                          </select>
                        </label>
                        {chosenRecipeId ? (
                          <p className="text-xs text-amber-700 dark:text-amber-300">
                            {matches
                              .find((m) => m.recipe.id === chosenRecipeId)
                              ?.differenceHints.join(" · ") || "Rezeptwerte werden als Ausgangsbasis übernommen."}
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    {isOptional && !adopted ? (
                      <label className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
                        <input
                          type="checkbox"
                          checked={optionalConfirmed}
                          onChange={(event) =>
                            setConfirmedOptionals((prev) => ({
                              ...prev,
                              [itemKey]: event.target.checked,
                            }))
                          }
                        />
                        <span>Bedarfs-/Alternativposition bewusst als Kalkulationsposition übernehmen</span>
                      </label>
                    ) : null}

                    {!isNote && !adopted ? (
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={!canAdopt}
                          onClick={() => {
                            const nextPos = positionToImport(row);
                            if (nextPos) { chooseRow(itemKey); onAdoptPosition(nextPos); }
                          }}
                        >
                          In Entwurf übernehmen
                        </Button>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
