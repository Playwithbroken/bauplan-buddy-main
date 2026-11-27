import { useEffect, useMemo, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { CalculationAssistantPosition } from "@/domain/calculationAssistantDraft";
import {
  calculationPositionFromDictation,
  calculationPositionFromTenderDictation,
  matchDictationToTender,
  parseCalculationDictation,
} from "@/domain/calculationDictation";
import type { TenderReviewState } from "@/domain/calculationTenderImport";
import type { TenderLineItem } from '@/domain/tenderLv';
import { tenderPdfPageLabel } from '../../../backend/common/src/quoteTenderOrigin';
import type {
  CommercialServiceRecipeRecord,
  CommercialWageGroupRecord,
} from "@/services/api/calculationCatalogApi";

interface CentralDictationPanelProps {
  wageGroups: CommercialWageGroupRecord[];
  serviceRecipes: CommercialServiceRecipeRecord[];
  tenderReview: TenderReviewState;
  tenderPositionKeys: ReadonlyMap<TenderLineItem, string>;
  adoptedTenderKeys: ReadonlySet<string>;
  remainingSlots: number;
  disabled?: boolean;
  allocateId: () => string;
  onAdoptPosition: (position: CalculationAssistantPosition, projectHint: string | null) => void;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;
const displayQuantity = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 3 });

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function CentralDictationPanel({
  wageGroups,
  serviceRecipes,
  tenderReview,
  tenderPositionKeys,
  adoptedTenderKeys,
  remainingSlots,
  disabled = false,
  allocateId,
  onAdoptPosition,
}: CentralDictationPanelProps) {
  const [transcript, setTranscript] = useState("");
  const [listening, setListening] = useState(false);
  const [speechError, setSpeechError] = useState("");
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const [confirmed, setConfirmed] = useState<{ transcript: string; review: TenderReviewState } | null>(null);
  useEffect(() => () => {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    recognition.onend = recognition.onerror = recognition.onresult = null;
    recognition.stop();
  }, []);

  const preview = useMemo(
    () =>
      transcript.trim()
        ? parseCalculationDictation(transcript, { wageGroups, serviceRecipes })
        : null,
    [transcript, wageGroups, serviceRecipes],
  );
  const lookup = useMemo(() => preview && matchDictationToTender(preview, tenderReview), [preview, tenderReview]);
  const linked = lookup && "match" in lookup ? lookup.match : null;
  const tenderImportKey = linked ? tenderPositionKeys.get(linked.item) : undefined;
  const alreadyAdopted = !!tenderImportKey && adoptedTenderKeys.has(tenderImportKey);
  const linkMessage = lookup && "message" in lookup ? lookup : null;
  const confirmedLink = confirmed?.transcript === transcript && confirmed.review === tenderReview;
  const canAdopt = linked ? confirmedLink && !alreadyAdopted : preview?.readyToAdopt && !linkMessage?.blocked;

  function toggleListening() {
    if (disabled) return;
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpeechError(
        "Spracherkennung wird in dieser Umgebung nicht unterstützt oder es ist kein Mikrofon verfügbar. Bitte Text direkt eingeben.",
      );
      return;
    }

    setSpeechError("");
    try {
      const recognition = new Ctor();
      recognition.lang = "de-DE";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event) => {
        if (recognitionRef.current !== recognition) return;
        const spoken = event.results?.[0]?.[0]?.transcript ?? "";
        if (spoken.trim()) {
          setConfirmed(null);
          setTranscript((prev) => (prev ? `${prev.trim()} ${spoken.trim()}` : spoken.trim()));
        }
      };
      recognition.onerror = (event) => {
        if (recognitionRef.current !== recognition) return;
        recognitionRef.current = null;
        setListening(false);
        const reason =
          event.error === "not-allowed"
            ? "Mikrofonberechtigung verweigert."
            : event.error === "no-speech"
              ? "Keine Sprache erkannt."
              : "Spracherkennung fehlgeschlagen.";
        setSpeechError(`${reason} Bestehende Positionen wurden nicht verändert.`);
      };
      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return;
        recognitionRef.current = null;
        setListening(false);
      };
      recognitionRef.current = recognition;
      setListening(true);
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setListening(false);
      setSpeechError("Mikrofon konnte nicht gestartet werden. Bestehende Positionen wurden nicht verändert.");
    }
  }

  return (
    <div className="space-y-3 rounded-md border bg-muted/10 p-3">
      <div className="space-y-1">
        <p className="text-sm font-medium">Diktat in prüfbare Kalkulationsvorschau</p>
        <p className="text-xs text-muted-foreground">
          Erkennt Projekt, LV-Position, Menge, Einheit, Stunden und Lohngruppe aus dem Transkript. Keine Preise aus
          freier Sprachvermutung.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={listening ? "destructive" : "outline"}
          disabled={disabled}
          onClick={toggleListening}
        >
          {listening ? <MicOff className="mr-1.5 h-4 w-4" /> : <Mic className="mr-1.5 h-4 w-4" />}
          {listening ? "Aufnahme stoppen" : "Mikrofon starten"}
        </Button>
      </div>

      <Textarea
        aria-label="Diktat-Transkript"
        rows={2}
        value={transcript}
        disabled={disabled}
        placeholder="z. B. Projekt Müller, sechs Monteurstunden und zehn Meter aus LV-Position 03.02"
        onChange={(event) => {
          setConfirmed(null);
          setTranscript(event.target.value);
          setSpeechError("");
        }}
      />

      {speechError ? (
        <p role="alert" className="text-sm text-destructive">
          {speechError}
        </p>
      ) : null}

      {preview ? (
        <div className="space-y-2 rounded-md border bg-background p-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {preview.projectHint ? <Badge variant="outline">Projekt: {preview.projectHint}</Badge> : null}
            {preview.ordinalHint ? <Badge variant="outline">OZ: {preview.ordinalHint}</Badge> : null}
            {preview.quantity && preview.unit ? (
              <Badge variant="outline">
                Menge: {preview.quantity} {preview.unit}
              </Badge>
            ) : null}
            {preview.laborHours ? <Badge variant="outline">Stunden: {preview.laborHours} h</Badge> : null}
            {preview.matchedWageGroup ? (
              <Badge variant="secondary">Lohngruppe: {preview.matchedWageGroup.code}</Badge>
            ) : null}
          </div>

          {linkMessage && <p role="status" className="text-amber-700 dark:text-amber-300">{linkMessage.message}</p>}
          {linked && <section aria-label="Abgleich mit dem Kunden-LV" className="min-w-0 space-y-2 border-t pt-2 [overflow-wrap:anywhere]">
            <p className="text-muted-foreground">Quelle · {linked.sourceLabel}{linked.item.pdfPages && ` · ${tenderPdfPageLabel(linked.item.pdfPages)}`}</p>
            <p className="text-sm font-semibold">{linked.item.ordinal} · {linked.item.title}</p>
            {alreadyAdopted && <p role="status">Diese LV-Position steht bereits im Entwurf.</p>}
            {linked.item.description && <p className="whitespace-pre-wrap">{linked.item.description}</p>}
            <p>LV-Menge {displayQuantity.format(linked.item.quantity)} {linked.item.unit} · Menge im Entwurf {displayQuantity.format(Number(linked.quantity))} {linked.item.unit}</p>
            {preview.quantity === null && <p className="text-muted-foreground">Im Diktat wurde keine Menge erkannt. Der Entwurf verwendet die LV-Menge.</p>}
            {preview.quantity !== null && Number(preview.quantity) !== linked.item.quantity &&
              <p className="font-medium text-amber-700 dark:text-amber-300">Die diktierte Menge weicht vom LV ab.</p>}
            {linked.item.type === "optional" && <p className="font-medium text-amber-700 dark:text-amber-300">Bedarfs-/Alternativposition. Nur übernehmen, wenn diese Leistung angeboten werden soll.</p>}
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5 size-4 shrink-0" checked={confirmedLink && !alreadyAdopted} disabled={disabled || listening || alreadyAdopted}
                onChange={event => setConfirmed(event.target.checked ? { transcript, review: tenderReview } : null)} />
              LV-Position, Menge und Leistungsumfang geprüft
            </label>
          </section>}
          {!linked && preview.openQuestions.length > 0 ? (
            <ul className="list-disc space-y-0.5 pl-4 text-amber-700 dark:text-amber-300">
              {preview.openQuestions.map((question) => (
                <li key={question}>{question}</li>
              ))}
            </ul>
          ) : null}

          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-auto min-h-9 whitespace-normal"
              disabled={disabled || listening || remainingSlots <= 0 || !canAdopt}
              onClick={() => {
                if (!canAdopt) return;
                const id = allocateId();
                const next = linked ? calculationPositionFromTenderDictation(preview, linked, id, confirmedLink)
                  : calculationPositionFromDictation(preview, id);
                if (!next) return;
                onAdoptPosition(tenderImportKey ? { ...next, tenderImportKey } : next, preview.projectHint);
                if (linked) {
                  setConfirmed(null);
                  setTranscript("");
                }
              }}
            >
              {linked ? "LV-Position mit Diktat übernehmen" : "Diktat in Entwurf übernehmen"}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
