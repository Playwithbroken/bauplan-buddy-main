import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Crop,
  Hand,
  Maximize2,
  MousePointer2,
  RotateCcw,
  ScanText,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  countTenderPlanObjects,
  createTenderPlanCalibration,
  createTenderPlanWorkArea,
  measureTenderPlanPolygonArea,
  measureTenderPlanPolyline,
  normalizeTenderPlanMeasurement,
  type TenderPlanPoint,
} from "@/domain/tenderPlanGeometry";
import {
  assessTenderPlanCandidateAssignment,
  extractTenderPlanTextQuantityCandidates,
  rankTenderPlanTextQuantityCandidates,
  type TenderPlanTextQuantityCandidate,
} from "@/domain/tenderPlanAutoProposal";
import {
  normalizePdfTextItems,
  type PdfTextItem,
} from "@/domain/tenderPdfText";
import {
  extractTenderPdfVectorPaths,
  groupTenderPdfVectorSymbols,
  snapTenderPlanPointToVectorEndpoint,
  type TenderPdfVectorOperatorCodes,
  type TenderPdfVectorPathCandidate,
  type TenderPdfVectorSymbolCandidate,
} from "@/domain/tenderPdfVector";
import type {
  TenderPlanMeasurementMethod,
  TenderPlanQuantityUnit,
} from "@/domain/tenderPlanQuantity";
import type {
  TenderPlanPageCalibrationRecord,
  TenderPlanReviewGeometry,
  TenderPlanReviewRecord,
} from "@/domain/tenderPlanReview";
import type { WorkspaceItem } from "@/domain/workspace";
import type { PDFDocumentProxy } from "pdfjs-dist/types/src/display/api";
import type { Worker as TesseractWorker } from "tesseract.js";

const MAX_PLAN_FILE_BYTES = 50 * 1024 * 1024;

export type TenderPlanMeasurementDialogResult = {
  documentId: string;
  documentPath?: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  pageCount: number;
  planName: string;
  planNumber: string;
  revision: string;
  pageNumber: number;
  quantity: number;
  measurementMethod: TenderPlanMeasurementMethod;
  confidence: "high" | "medium" | "low";
  evidenceNote: string;
  geometry: TenderPlanReviewGeometry;
};

type MeasurementMode = "calibration" | "measurement";
type InteractionTool = "measure" | "pan" | "ocr-region";
type AcceptedTextSource = "pdf-text" | "image-ocr";
type OcrRotation = 0 | 90 | 180 | 270;

type OcrRegion = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type TenderPlanMeasurementDialogProps = {
  open: boolean;
  ordinal: string;
  positionText: string;
  unit: "St" | "m" | "m2";
  initialReview?: TenderPlanReviewRecord;
  initialDocument?: WorkspaceItem;
  startFresh?: boolean;
  sharedCalibrations?: TenderPlanPageCalibrationRecord[];
  onOpenChange: (open: boolean) => void;
  onApply: (result: TenderPlanMeasurementDialogResult) => void;
};

function parsePositiveNumber(value: string) {
  const parsed = Number(value.trim().replace(",", "."));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function formatQuantity(value: number) {
  return new Intl.NumberFormat("de-DE", {
    maximumFractionDigits: 3,
  }).format(value);
}

function formatCandidateConfidence(
  confidence: TenderPlanTextQuantityCandidate["confidence"],
) {
  if (confidence === "high") return "Hoch";
  if (confidence === "medium") return "Mittel";
  return "Niedrig";
}

function formatCandidatePositionMatch(
  candidate: TenderPlanTextQuantityCandidate,
) {
  const terms = candidate.matchedPositionTerms?.join(", ");
  if (candidate.positionMatch === "strong") {
    return `Positionsbezug: Stark${terms ? ` (${terms})` : ""}`;
  }
  if (candidate.positionMatch === "partial") {
    return `Positionsbezug: Teilweise${terms ? ` (${terms})` : ""}`;
  }
  return "Kein eindeutiger Positionsbezug";
}

function formatCandidateAssignmentNotice(
  state: ReturnType<typeof assessTenderPlanCandidateAssignment>,
) {
  if (state === "unique-strong") {
    return "Ein fachlich starker Treffer. Vor der Übernahme am Plan prüfen.";
  }
  if (state === "ambiguous-strong") {
    return "Mehrere fachlich starke Treffer. Die Zuordnung ist nicht eindeutig; Menge und Beschriftung am Plan prüfen.";
  }
  if (state === "partial-only") {
    return "Nur teilweise passende Positionsbegriffe erkannt. Treffer besonders sorgfältig prüfen.";
  }
  return "Kein eindeutiger Positionsbezug erkannt. Keine Menge ohne Planprüfung übernehmen.";
}

function toHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () =>
      reject(new Error("Das Plan-PDF konnte nicht gelesen werden."));
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const separator = result.indexOf(",");
      if (separator < 0)
        reject(new Error("Das Plan-PDF konnte nicht codiert werden."));
      else resolve(result.slice(separator + 1));
    };
    reader.readAsDataURL(file);
  });
}

function base64ToFile(dataBase64: string, name: string, mimeType: string) {
  const binary = window.atob(dataBase64.replace(/\s/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new File([bytes], name, { type: mimeType });
}

function rotateCanvasForOcr(source: HTMLCanvasElement, rotation: OcrRotation) {
  if (rotation === 0) return source;

  const target = document.createElement("canvas");
  const quarterTurn = rotation === 90 || rotation === 270;
  target.width = quarterTurn ? source.height : source.width;
  target.height = quarterTurn ? source.width : source.height;
  const context = target.getContext("2d", { alpha: false });
  if (!context) {
    throw new Error("Die OCR-Ausrichtung konnte nicht vorbereitet werden.");
  }
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, target.width, target.height);
  context.translate(target.width / 2, target.height / 2);
  context.rotate((rotation * Math.PI) / 180);
  context.drawImage(source, -source.width / 2, -source.height / 2);
  return target;
}

function cropCanvasForOcr(
  source: HTMLCanvasElement,
  region: OcrRegion | null,
  pageWidth: number,
  pageHeight: number,
) {
  if (!region || pageWidth <= 0 || pageHeight <= 0) return source;

  const scaleX = source.width / pageWidth;
  const scaleY = source.height / pageHeight;
  const sourceX = Math.max(0, Math.floor(region.x * scaleX));
  const sourceY = Math.max(0, Math.floor(region.y * scaleY));
  const sourceWidth = Math.min(
    source.width - sourceX,
    Math.max(1, Math.ceil(region.width * scaleX)),
  );
  const sourceHeight = Math.min(
    source.height - sourceY,
    Math.max(1, Math.ceil(region.height * scaleY)),
  );
  const target = document.createElement("canvas");
  target.width = sourceWidth;
  target.height = sourceHeight;
  const context = target.getContext("2d", { alpha: false });
  if (!context) {
    throw new Error("Der OCR-Bereich konnte nicht vorbereitet werden.");
  }
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, target.width, target.height);
  context.drawImage(
    source,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    0,
    0,
    target.width,
    target.height,
  );
  return target;
}

export default function TenderPlanMeasurementDialog({
  open,
  ordinal,
  positionText,
  unit,
  initialReview,
  initialDocument,
  startFresh = false,
  sharedCalibrations = [],
  onOpenChange,
  onApply,
}: TenderPlanMeasurementDialogProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const planViewportRef = useRef<HTMLDivElement>(null);
  const restoredDocumentRef = useRef("");
  const panStartRef = useRef<{
    x: number;
    y: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);
  const ocrRegionStartRef = useRef<TenderPlanPoint | null>(null);
  const vectorOperatorCodesRef = useRef<TenderPdfVectorOperatorCodes | null>(
    null,
  );
  const ocrWorkerRef = useRef<TesseractWorker | null>(null);
  const ocrRunIdRef = useRef(0);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [fileName, setFileName] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [documentId, setDocumentId] = useState("");
  const [planName, setPlanName] = useState("");
  const [planNumber, setPlanNumber] = useState("");
  const [revision, setRevision] = useState("");
  const [pageNumber, setPageNumber] = useState(1);
  const [pageSize, setPageSize] = useState({ width: 0, height: 0 });
  const [mode, setMode] = useState<MeasurementMode>(
    unit === "St" ? "measurement" : "calibration",
  );
  const [interactionTool, setInteractionTool] =
    useState<InteractionTool>("measure");
  const [zoom, setZoom] = useState(1);
  const [panning, setPanning] = useState(false);
  const [referenceLength, setReferenceLength] = useState("");
  const [calibrationPoints, setCalibrationPoints] = useState<TenderPlanPoint[]>(
    [],
  );
  const [sharedCalibrationApplied, setSharedCalibrationApplied] = useState("");
  const [measurementPoints, setMeasurementPoints] = useState<TenderPlanPoint[]>(
    [],
  );
  const [textCandidates, setTextCandidates] = useState<
    TenderPlanTextQuantityCandidate[]
  >([]);
  const [ocrCandidates, setOcrCandidates] = useState<
    TenderPlanTextQuantityCandidate[]
  >([]);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrMessage, setOcrMessage] = useState("");
  const [ocrRotation, setOcrRotation] = useState<OcrRotation>(0);
  const [ocrRegion, setOcrRegion] = useState<OcrRegion | null>(null);
  const [acceptedOcrUsedRegion, setAcceptedOcrUsedRegion] = useState(false);
  const [vectorCandidates, setVectorCandidates] = useState<
    TenderPdfVectorPathCandidate[]
  >([]);
  const [acceptedTextCandidate, setAcceptedTextCandidate] =
    useState<TenderPlanTextQuantityCandidate | null>(null);
  const [acceptedTextSource, setAcceptedTextSource] =
    useState<AcceptedTextSource>("pdf-text");
  const [acceptedOcrRotation, setAcceptedOcrRotation] =
    useState<OcrRotation>(0);
  const [acceptedVectorCandidate, setAcceptedVectorCandidate] =
    useState<TenderPdfVectorPathCandidate | null>(null);
  const [acceptedVectorSymbolCandidate, setAcceptedVectorSymbolCandidate] =
    useState<TenderPdfVectorSymbolCandidate | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setMode(unit === "St" ? "measurement" : "calibration");
    setCalibrationPoints([]);
    setMeasurementPoints([]);
    setAcceptedVectorCandidate(null);
    setAcceptedVectorSymbolCandidate(null);
  }, [unit]);

  useEffect(() => {
    if (!pdf || !open) return;
    let cancelled = false;
    let renderTask: ReturnType<
      Awaited<ReturnType<typeof pdf.getPage>>["render"]
    >;
    ocrRunIdRef.current += 1;
    const activeOcrWorker = ocrWorkerRef.current;
    ocrWorkerRef.current = null;
    if (activeOcrWorker) void activeOcrWorker.terminate();
    setOcrRunning(false);
    setTextCandidates([]);
    setOcrCandidates([]);
    setOcrMessage("");
    setOcrProgress(0);
    setOcrRegion(null);
    setVectorCandidates([]);

    void pdf
      .getPage(pageNumber)
      .then(async (page) => {
        if (cancelled || !canvasRef.current) return;
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(
          1.5,
          1800 / baseViewport.width,
          1400 / baseViewport.height,
        );
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        const context = canvas.getContext("2d");
        if (!context)
          throw new Error("Die Planansicht konnte nicht gestartet werden.");

        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        setPageSize({ width: canvas.width, height: canvas.height });
        renderTask = page.render({ canvas, canvasContext: context, viewport });
        await renderTask.promise;
        if (cancelled) return;
        const textContent = await page.getTextContent();
        if (cancelled) return;
        const nextTextCandidates = rankTenderPlanTextQuantityCandidates(
          extractTenderPlanTextQuantityCandidates(
            normalizePdfTextItems(textContent.items as PdfTextItem[]),
          ).filter((candidate) => candidate.unit === unit),
          positionText,
        );
        const operatorCodes = vectorOperatorCodesRef.current;
        if (operatorCodes) {
          const operatorList = await page.getOperatorList();
          if (cancelled) return;
          setVectorCandidates(
            extractTenderPdfVectorPaths({
              fnArray: operatorList.fnArray,
              argsArray: operatorList.argsArray,
              viewportTransform: [...viewport.transform],
              codes: operatorCodes,
              kind: unit === "m" ? "length" : "area",
            }),
          );
        }
        setTextCandidates(nextTextCandidates);
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Die Planseite konnte nicht dargestellt werden.",
          );
        }
      });

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [open, pageNumber, pdf, positionText, unit]);

  useEffect(() => {
    if (open) return;
    ocrRunIdRef.current += 1;
    const worker = ocrWorkerRef.current;
    ocrWorkerRef.current = null;
    if (worker) void worker.terminate();
    setOcrRunning(false);
  }, [open]);

  useEffect(
    () => () => {
      ocrRunIdRef.current += 1;
      void ocrWorkerRef.current?.terminate();
      ocrWorkerRef.current = null;
    },
    [],
  );

  useEffect(
    () => () => {
      void pdf?.cleanup();
    },
    [pdf],
  );

  const calibration = useMemo(() => {
    const knownLength = parsePositiveNumber(referenceLength);
    if (calibrationPoints.length !== 2 || knownLength === null) return null;
    try {
      return createTenderPlanCalibration(
        calibrationPoints[0],
        calibrationPoints[1],
        knownLength,
      );
    } catch {
      return null;
    }
  }, [calibrationPoints, referenceLength]);

  const calibratedVectorCandidates = useMemo(() => {
    if ((unit !== "m" && unit !== "m2") || !calibration) return [];
    return vectorCandidates
      .flatMap((candidate) => {
        try {
          const quantity =
            unit === "m"
              ? measureTenderPlanPolyline(candidate.points, calibration)
              : measureTenderPlanPolygonArea(candidate.points, calibration);
          return [
            {
              ...candidate,
              quantity: normalizeTenderPlanMeasurement(quantity),
            },
          ];
        } catch {
          return [];
        }
      })
      .filter((candidate) => candidate.quantity > 0)
      .slice(0, 6);
  }, [calibration, unit, vectorCandidates]);

  const vectorSymbolCandidates = useMemo(
    () => (unit === "St" ? groupTenderPdfVectorSymbols(vectorCandidates) : []),
    [unit, vectorCandidates],
  );

  const ocrAssignmentState = useMemo(
    () => assessTenderPlanCandidateAssignment(ocrCandidates),
    [ocrCandidates],
  );
  const textAssignmentState = useMemo(
    () => assessTenderPlanCandidateAssignment(textCandidates),
    [textCandidates],
  );

  const measuredQuantity = useMemo(() => {
    if (acceptedTextCandidate) return acceptedTextCandidate.quantity;
    try {
      if (unit === "St") {
        return measurementPoints.length
          ? countTenderPlanObjects(
              measurementPoints.map(
                (point) => `${point.x.toFixed(3)}:${point.y.toFixed(3)}`,
              ),
            )
          : null;
      }
      if (!calibration) return null;
      if (unit === "m" && measurementPoints.length >= 2) {
        return measureTenderPlanPolyline(measurementPoints, calibration);
      }
      if (unit === "m2" && measurementPoints.length >= 3) {
        return measureTenderPlanPolygonArea(measurementPoints, calibration);
      }
      return null;
    } catch {
      return null;
    }
  }, [acceptedTextCandidate, calibration, measurementPoints, unit]);

  const workArea = useMemo(
    () =>
      createTenderPlanWorkArea(
        measurementPoints.length ? measurementPoints : calibrationPoints,
        pageSize.width,
        pageSize.height,
      ),
    [calibrationPoints, measurementPoints, pageSize.height, pageSize.width],
  );

  const matchingSharedCalibration = useMemo(() => {
    if (
      unit === "St" ||
      !documentId ||
      pageSize.width <= 0 ||
      pageSize.height <= 0
    ) {
      return null;
    }
    const currentRevision = revision.trim();
    return (
      sharedCalibrations
        .filter(
          (record) =>
            record.documentId === documentId &&
            record.pageNumber === pageNumber &&
            Math.abs(record.pageWidth - pageSize.width) < 1 &&
            Math.abs(record.pageHeight - pageSize.height) < 1 &&
            (!currentRevision || record.planRevision === currentRevision),
        )
        .sort((left, right) =>
          right.updatedAt.localeCompare(left.updatedAt),
        )[0] ?? null
    );
  }, [
    documentId,
    pageNumber,
    pageSize.height,
    pageSize.width,
    revision,
    sharedCalibrations,
    unit,
  ]);

  useEffect(() => {
    if (
      !matchingSharedCalibration ||
      calibrationPoints.length ||
      measurementPoints.length
    ) {
      return;
    }
    setReferenceLength(
      String(matchingSharedCalibration.calibration.referenceLengthMeters),
    );
    setCalibrationPoints(matchingSharedCalibration.calibrationPoints);
    setSharedCalibrationApplied(
      `Kalibrierung von ${matchingSharedCalibration.planName}, Seite ${matchingSharedCalibration.pageNumber} übernommen.`,
    );
    setMode("measurement");
  }, [
    calibrationPoints.length,
    matchingSharedCalibration,
    measurementPoints.length,
  ]);

  const handlePlanFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      setError("");
      if (file.size <= 0 || file.size > MAX_PLAN_FILE_BYTES) {
        setError("Das Plan-PDF muss zwischen 1 Byte und 50 MB groß sein.");
        return;
      }
      if (
        file.type !== "application/pdf" &&
        !file.name.toLowerCase().endsWith(".pdf")
      ) {
        setError("Bitte eine PDF-Datei als Plan auswählen.");
        return;
      }

      setFileName(file.name);
      setPlanName(file.name.replace(/\.pdf$/i, ""));
      setPlanNumber("");
      setRevision("");
      setPageNumber(1);
      setReferenceLength("");
      setCalibrationPoints([]);
      setSharedCalibrationApplied("");
      setMeasurementPoints([]);
      setAcceptedTextCandidate(null);
      setAcceptedVectorCandidate(null);
      setAcceptedVectorSymbolCandidate(null);
      setTextCandidates([]);
      setOcrCandidates([]);
      setOcrMessage("");
      setOcrProgress(0);
      setOcrRotation(0);
      setOcrRegion(null);
      setVectorCandidates([]);
      setMode(unit === "St" ? "measurement" : "calibration");
      setLoading(true);
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        vectorOperatorCodesRef.current = {
          save: pdfjs.OPS.save,
          restore: pdfjs.OPS.restore,
          transform: pdfjs.OPS.transform,
          constructPath: pdfjs.OPS.constructPath,
          strokeOperations: [
            pdfjs.OPS.stroke,
            pdfjs.OPS.closeStroke,
            pdfjs.OPS.fillStroke,
            pdfjs.OPS.eoFillStroke,
            pdfjs.OPS.closeFillStroke,
            pdfjs.OPS.closeEOFillStroke,
          ],
        };
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/legacy/build/pdf.worker.mjs",
          import.meta.url,
        ).toString();
        const data = new Uint8Array(await file.arrayBuffer());
        const digest = new Uint8Array(
          await crypto.subtle.digest("SHA-256", data),
        );
        const nextDocumentId = `PLAN-${toHex(digest).slice(0, 24)}`;
        const restoredReview =
          initialReview?.documentId === nextDocumentId ? initialReview : null;
        const nextPdf = await pdfjs.getDocument({
          data,
          useWorkerFetch: false,
        }).promise;
        await pdf?.cleanup();
        setPdf(nextPdf);
        setSelectedFile(file);
        setDocumentId(nextDocumentId);
        if (restoredReview) {
          setPlanName(restoredReview.measurement.planName);
          setPlanNumber(restoredReview.measurement.planNumber ?? "");
          setRevision(restoredReview.measurement.planRevision ?? "");
          setPageNumber(restoredReview.measurement.pageNumber);
          setReferenceLength(
            restoredReview.geometry?.calibration
              ? String(
                  restoredReview.geometry.calibration.referenceLengthMeters,
                )
              : "",
          );
          setCalibrationPoints(
            restoredReview.geometry?.calibrationPoints ?? [],
          );
          setSharedCalibrationApplied("");
          setMeasurementPoints(
            startFresh
              ? []
              : (restoredReview.geometry?.measurementPoints ?? []),
          );
          setAcceptedTextCandidate(null);
          setAcceptedVectorCandidate(null);
          setAcceptedVectorSymbolCandidate(null);
        }
        if (restoredReview?.geometry) {
          setPageSize({
            width: restoredReview.geometry.pageWidth,
            height: restoredReview.geometry.pageHeight,
          });
        }
        setMode(
          unit === "St" || restoredReview?.geometry?.calibration
            ? "measurement"
            : "calibration",
        );
        setError("");
      } catch {
        setError("Das Plan-PDF konnte nicht lokal geöffnet werden.");
      } finally {
        setLoading(false);
      }
    },
    [initialReview, pdf, startFresh, unit],
  );

  useEffect(() => {
    if (!open || !initialReview) return;
    const restoreKey = `${initialReview.id}::${initialDocument?.documentPath ?? "metadata"}::${startFresh ? "fresh" : "edit"}`;
    if (restoredDocumentRef.current === restoreKey) return;
    restoredDocumentRef.current = restoreKey;

    const measurement = initialReview.measurement;
    setPlanName(measurement.planName);
    setPlanNumber(measurement.planNumber ?? "");
    setRevision(measurement.planRevision ?? "");
    setPageNumber(measurement.pageNumber);
    setDocumentId(initialReview.documentId);
    setFileName(initialDocument?.title ?? measurement.planName);
    setReferenceLength(
      initialReview.geometry?.calibration
        ? String(initialReview.geometry.calibration.referenceLengthMeters)
        : "",
    );
    setCalibrationPoints(initialReview.geometry?.calibrationPoints ?? []);
    setSharedCalibrationApplied("");
    setMeasurementPoints(
      startFresh ? [] : (initialReview.geometry?.measurementPoints ?? []),
    );
    setAcceptedTextCandidate(null);
    setAcceptedVectorCandidate(null);
    setAcceptedVectorSymbolCandidate(null);
    if (initialReview.geometry) {
      setPageSize({
        width: initialReview.geometry.pageWidth,
        height: initialReview.geometry.pageHeight,
      });
    }
    setMode(
      unit === "St" || initialReview.geometry?.calibration
        ? "measurement"
        : "calibration",
    );

    const documentPath = initialDocument?.documentPath;
    if (!documentPath || !window.desktop?.readFile) return;

    setLoading(true);
    void window.desktop
      .readFile(documentPath)
      .then((result) => {
        if (!result.ok || !result.dataBase64) {
          throw new Error(
            result.message || "Die gespeicherte Plan-PDF ist nicht lesbar.",
          );
        }
        return handlePlanFile(
          base64ToFile(
            result.dataBase64,
            initialDocument.title,
            result.mimeType || initialDocument.mimeType || "application/pdf",
          ),
        );
      })
      .catch((reason: unknown) => {
        setError(
          reason instanceof Error
            ? `${reason.message} Bitte die PDF erneut auswählen.`
            : "Die gespeicherte Plan-PDF ist nicht lesbar. Bitte erneut auswählen.",
        );
      })
      .finally(() => setLoading(false));
  }, [handlePlanFile, initialDocument, initialReview, open, startFresh, unit]);

  const handlePlanClick = (event: React.MouseEvent<SVGSVGElement>) => {
    if (
      interactionTool !== "measure" ||
      !pdf ||
      pageSize.width <= 0 ||
      pageSize.height <= 0
    )
      return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const rawPoint = {
      x: ((event.clientX - bounds.left) / bounds.width) * pageSize.width,
      y: ((event.clientY - bounds.top) / bounds.height) * pageSize.height,
    };
    const point =
      unit === "m" || unit === "m2"
        ? snapTenderPlanPointToVectorEndpoint(rawPoint, vectorCandidates)
        : rawPoint;

    if (mode === "calibration") {
      setAcceptedTextCandidate(null);
      setAcceptedVectorCandidate(null);
      setAcceptedVectorSymbolCandidate(null);
      setCalibrationPoints((current) =>
        current.length >= 2 ? [point] : [...current, point],
      );
      return;
    }
    setAcceptedTextCandidate(null);
    setAcceptedVectorCandidate(null);
    setAcceptedVectorSymbolCandidate(null);
    setMeasurementPoints((current) => [...current, point]);
  };

  const updateZoom = (nextZoom: number) => {
    setZoom(Math.min(3, Math.max(0.25, Math.round(nextZoom * 100) / 100)));
  };

  const fitPlanToViewport = () => {
    const viewport = planViewportRef.current;
    if (!viewport || pageSize.width <= 0) return;
    updateZoom((viewport.clientWidth - 16) / pageSize.width);
    viewport.scrollTo({ left: 0, top: 0 });
  };

  const handlePanStart = (event: React.PointerEvent<SVGSVGElement>) => {
    if (interactionTool !== "pan" || !planViewportRef.current) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    panStartRef.current = {
      x: event.clientX,
      y: event.clientY,
      scrollLeft: planViewportRef.current.scrollLeft,
      scrollTop: planViewportRef.current.scrollTop,
    };
    setPanning(true);
  };

  const handlePanMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const start = panStartRef.current;
    const viewport = planViewportRef.current;
    if (!start || !viewport || interactionTool !== "pan") return;
    viewport.scrollLeft = start.scrollLeft - (event.clientX - start.x);
    viewport.scrollTop = start.scrollTop - (event.clientY - start.y);
  };

  const handlePanEnd = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!panStartRef.current) return;
    panStartRef.current = null;
    setPanning(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const getPlanPoint = (
    event: React.PointerEvent<SVGSVGElement>,
  ): TenderPlanPoint => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(
        0,
        Math.min(
          pageSize.width,
          ((event.clientX - bounds.left) / bounds.width) * pageSize.width,
        ),
      ),
      y: Math.max(
        0,
        Math.min(
          pageSize.height,
          ((event.clientY - bounds.top) / bounds.height) * pageSize.height,
        ),
      ),
    };
  };

  const updateOcrRegion = (start: TenderPlanPoint, end: TenderPlanPoint) => {
    setOcrRegion({
      x: Math.min(start.x, end.x),
      y: Math.min(start.y, end.y),
      width: Math.abs(end.x - start.x),
      height: Math.abs(end.y - start.y),
    });
  };

  const handleOcrRegionStart = (
    event: React.PointerEvent<SVGSVGElement>,
  ) => {
    if (interactionTool !== "ocr-region") return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const start = getPlanPoint(event);
    ocrRegionStartRef.current = start;
    updateOcrRegion(start, start);
  };

  const handleOcrRegionMove = (
    event: React.PointerEvent<SVGSVGElement>,
  ) => {
    const start = ocrRegionStartRef.current;
    if (!start || interactionTool !== "ocr-region") return;
    updateOcrRegion(start, getPlanPoint(event));
  };

  const handleOcrRegionEnd = (
    event: React.PointerEvent<SVGSVGElement>,
  ) => {
    const start = ocrRegionStartRef.current;
    if (!start) return;
    const end = getPlanPoint(event);
    const width = Math.abs(end.x - start.x);
    const height = Math.abs(end.y - start.y);
    ocrRegionStartRef.current = null;
    if (width < 8 || height < 8) {
      setOcrRegion(null);
    } else {
      updateOcrRegion(start, end);
    }
    setOcrCandidates([]);
    setOcrMessage("");
    setOcrProgress(0);
    if (acceptedTextSource === "image-ocr") {
      setAcceptedTextCandidate(null);
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleInteractionStart = (
    event: React.PointerEvent<SVGSVGElement>,
  ) => {
    handlePanStart(event);
    handleOcrRegionStart(event);
  };

  const handleInteractionMove = (
    event: React.PointerEvent<SVGSVGElement>,
  ) => {
    handlePanMove(event);
    handleOcrRegionMove(event);
  };

  const handleInteractionEnd = (
    event: React.PointerEvent<SVGSVGElement>,
  ) => {
    handlePanEnd(event);
    handleOcrRegionEnd(event);
  };

  const runImageOcr = useCallback(async () => {
    if (!pdf || ocrRunning) return;

    const runId = ocrRunIdRef.current + 1;
    ocrRunIdRef.current = runId;
    setOcrRunning(true);
    setOcrProgress(0.02);
    setOcrMessage("");
    setOcrCandidates([]);
    try {
      const page = await pdf.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      const ocrScale = Math.min(
        2.5,
        3000 / baseViewport.width,
        2200 / baseViewport.height,
      );
      const ocrViewport = page.getViewport({ scale: ocrScale });
      const ocrCanvas = document.createElement("canvas");
      ocrCanvas.width = Math.max(1, Math.round(ocrViewport.width));
      ocrCanvas.height = Math.max(1, Math.round(ocrViewport.height));
      const ocrContext = ocrCanvas.getContext("2d", { alpha: false });
      if (!ocrContext) {
        throw new Error("Die OCR-Seite konnte nicht vorbereitet werden.");
      }
      await page.render({
        canvas: ocrCanvas,
        canvasContext: ocrContext,
        viewport: ocrViewport,
        background: "#ffffff",
      }).promise;
      if (ocrRunIdRef.current !== runId) return;
      setOcrProgress(0.1);
      const croppedOcrCanvas = cropCanvasForOcr(
        ocrCanvas,
        ocrRegion,
        pageSize.width,
        pageSize.height,
      );
      const ocrInputCanvas = rotateCanvasForOcr(
        croppedOcrCanvas,
        ocrRotation,
      );

      const tesseract = await import("tesseract.js");
      if (ocrRunIdRef.current !== runId) return;
      const assetBaseUrl = new URL("ocr/", document.baseURI).toString();
      const worker = await tesseract.createWorker(
        "deu",
        tesseract.OEM.LSTM_ONLY,
        {
          workerPath: `${assetBaseUrl}worker.min.js`,
          corePath: assetBaseUrl,
          langPath: assetBaseUrl,
          workerBlobURL: false,
          gzip: true,
          logger: (message) => {
            if (
              ocrRunIdRef.current === runId &&
              typeof message.progress === "number"
            ) {
              setOcrProgress(
                0.1 + Math.max(0, Math.min(1, message.progress)) * 0.9,
              );
            }
          },
        },
      );
      if (ocrRunIdRef.current !== runId) {
        await worker.terminate();
        return;
      }
      ocrWorkerRef.current = worker;
      await worker.setParameters({
        preserve_interword_spaces: "1",
        user_defined_dpi: "300",
      });
      const result = await worker.recognize(ocrInputCanvas);
      if (ocrRunIdRef.current !== runId) return;
      const candidates = rankTenderPlanTextQuantityCandidates(
        extractTenderPlanTextQuantityCandidates(result.data.text).filter(
          (candidate) => candidate.unit === unit,
        ),
        positionText,
      );
      setOcrCandidates(candidates);
      setOcrMessage(
        candidates.length
          ? `${candidates.length} passende OCR-${candidates.length === 1 ? "Menge" : "Mengen"} erkannt.`
          : "Bildtext wurde geprüft, aber keine passende Menge erkannt.",
      );
      setOcrProgress(1);
    } catch (reason) {
      if (ocrRunIdRef.current === runId) {
        setOcrMessage(
          reason instanceof Error
            ? `Lokale OCR fehlgeschlagen: ${reason.message}`
            : "Lokale OCR konnte nicht ausgeführt werden.",
        );
      }
    } finally {
      if (ocrRunIdRef.current === runId) {
        const worker = ocrWorkerRef.current;
        ocrWorkerRef.current = null;
        if (worker) await worker.terminate();
        setOcrRunning(false);
      }
    }
  }, [
    ocrRegion,
    ocrRotation,
    ocrRunning,
    pageNumber,
    pageSize.height,
    pageSize.width,
    pdf,
    positionText,
    unit,
  ]);

  const cancelImageOcr = useCallback(() => {
    ocrRunIdRef.current += 1;
    const worker = ocrWorkerRef.current;
    ocrWorkerRef.current = null;
    if (worker) void worker.terminate();
    setOcrRunning(false);
    setOcrProgress(0);
    setOcrMessage("OCR wurde abgebrochen.");
  }, []);

  const activePoints =
    mode === "calibration" ? calibrationPoints : measurementPoints;
  const canApply =
    pdf !== null &&
    planName.trim().length > 0 &&
    revision.trim().length > 0 &&
    measuredQuantity !== null &&
    measuredQuantity > 0 &&
    selectedFile !== null &&
    documentId.length > 0;

  const applyMeasurement = async () => {
    if (!canApply || measuredQuantity === null || !selectedFile || !pdf) return;
    setSaving(true);
    setError("");
    try {
      let documentPath: string | undefined;
      if (window.desktop?.writeFile) {
        const dataBase64 = await fileToBase64(selectedFile);
        const writeResult = await window.desktop.writeFile(
          `${documentId}-${selectedFile.name}`,
          dataBase64,
        );
        if (!writeResult.ok || !writeResult.path) {
          throw new Error(
            writeResult.message ||
              "Das Plan-PDF konnte nicht lokal gespeichert werden.",
          );
        }
        documentPath = writeResult.path;
      }

      onApply({
        documentId,
        documentPath,
        fileName: selectedFile.name,
        fileSize: selectedFile.size,
        mimeType: selectedFile.type || "application/pdf",
        pageCount: pdf.numPages,
        planName: planName.trim(),
        planNumber: planNumber.trim(),
        revision: revision.trim(),
        pageNumber,
        quantity: normalizeTenderPlanMeasurement(measuredQuantity),
        measurementMethod: acceptedTextCandidate
          ? "ocr"
          : acceptedVectorCandidate || acceptedVectorSymbolCandidate
            ? "vector"
            : unit === "St"
              ? "manual-count"
              : unit === "m"
                ? "manual-length"
                : "manual-area",
        confidence:
          acceptedTextCandidate?.confidence ??
          (acceptedVectorCandidate || acceptedVectorSymbolCandidate
            ? "medium"
            : "high"),
        evidenceNote: acceptedTextCandidate
          ? `${fileName}, Seite ${pageNumber}, ${
              acceptedTextSource === "image-ocr"
                ? `lokale OCR aus Planbild${acceptedOcrUsedRegion ? ", markierter OCR-Ausschnitt" : ""}, Ausrichtung ${acceptedOcrRotation} Grad`
                : "PDF-Textvorschlag"
            }: ${acceptedTextCandidate.label}; ${formatCandidatePositionMatch(acceptedTextCandidate)}`
          : acceptedVectorCandidate
            ? `${fileName}, Seite ${pageNumber}, übernommene PDF-${acceptedVectorCandidate.kind === "area" ? "Vektorfläche" : "Vektorlinie"} ${acceptedVectorCandidate.id} mit ${acceptedVectorCandidate.segmentCount} Segmenten; manuell geprüft`
            : acceptedVectorSymbolCandidate
              ? `${fileName}, Seite ${pageNumber}, übernommene PDF-Vektorsymbolgruppe ${acceptedVectorSymbolCandidate.id}: ${measurementPoints.length} von ${acceptedVectorSymbolCandidate.count} Vorkommen ausgewählt; manuell geprüft`
              : `${fileName}, Seite ${pageNumber}, ${unit === "St" ? "Objektzählung" : unit === "m" ? "kalibrierte Längenmessung" : "kalibrierte Flächenmessung"}`,
        geometry: {
          pageWidth: pageSize.width,
          pageHeight: pageSize.height,
          calibration: calibration ?? undefined,
          calibrationPoints,
          measurementPoints,
          workArea,
        },
      });
      onOpenChange(false);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Der Planbeleg konnte nicht gespeichert werden.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} modal>
      <DialogContent
        className="max-h-[96vh] w-[min(96vw,1400px)] max-w-none overflow-hidden"
        draggable={false}
        resizable={false}
        autosave={false}
      >
        <DialogHeader>
          <DialogTitle>Planmenge für LV-Position {ordinal}</DialogTitle>
          <DialogDescription>
            Das PDF wird ausschließlich lokal geöffnet. Messungen bleiben ein
            prüfpflichtiger Beleg zur ausgeschriebenen LV-Menge.
          </DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 gap-4 overflow-auto p-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
          <div className="grid content-start gap-3">
            <label className="grid gap-1 text-sm font-medium">
              Plan-PDF
              <Input
                type="file"
                accept="application/pdf,.pdf"
                aria-label={`Plan-PDF für LV-Position ${ordinal} auswählen`}
                disabled={loading}
                onChange={(event) =>
                  void handlePlanFile(event.target.files?.[0])
                }
              />
            </label>
            {loading ? (
              <p className="text-xs text-muted-foreground">
                Plan wird geladen…
              </p>
            ) : null}
            {error ? (
              <p className="text-xs font-medium text-destructive">{error}</p>
            ) : null}
            {pdf ? (
              <div className="grid gap-2 rounded-md border bg-muted/30 p-2 text-xs">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">Bildtext lokal erkennen</p>
                    <p className="text-muted-foreground">
                      Für eingescannte Pläne. Ergebnisse bleiben prüfpflichtig.
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {ocrRunning ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={cancelImageOcr}
                      >
                        OCR abbrechen
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={loading}
                        onClick={() => void runImageOcr()}
                      >
                        <ScanText className="h-4 w-4" />
                        Bildtext erkennen
                      </Button>
                    )}
                  </div>
                </div>
                <label className="grid gap-1 text-xs font-medium sm:max-w-48">
                  OCR-Ausrichtung
                  <select
                    className="h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    value={ocrRotation}
                    disabled={ocrRunning}
                    onChange={(event) => {
                      const nextRotation = Number(
                        event.target.value,
                      ) as OcrRotation;
                      setOcrRotation(nextRotation);
                      setOcrCandidates([]);
                      setOcrMessage("");
                      setOcrProgress(0);
                      if (acceptedTextSource === "image-ocr") {
                        setAcceptedTextCandidate(null);
                      }
                    }}
                  >
                    <option value={0}>0 Grad</option>
                    <option value={90}>90 Grad</option>
                    <option value={180}>180 Grad</option>
                    <option value={270}>270 Grad</option>
                  </select>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="min-w-0 flex-1 text-muted-foreground">
                    {ocrRegion
                      ? "OCR-Bereich markiert. Nur dieser Planausschnitt wird erkannt."
                      : "Optional einen OCR-Bereich direkt im Plan markieren."}
                  </p>
                  {ocrRegion ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={ocrRunning}
                      onClick={() => {
                        setOcrRegion(null);
                        setOcrCandidates([]);
                        setOcrMessage("");
                        if (acceptedTextSource === "image-ocr") {
                          setAcceptedTextCandidate(null);
                        }
                      }}
                    >
                      OCR-Bereich löschen
                    </Button>
                  ) : null}
                </div>
                {ocrRunning ? (
                  <div
                    className="h-2 overflow-hidden rounded bg-muted"
                    role="progressbar"
                    aria-label="Fortschritt der lokalen Plan-OCR"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(ocrProgress * 100)}
                  >
                    <div
                      className="h-full bg-primary transition-[width]"
                      style={{ width: `${Math.round(ocrProgress * 100)}%` }}
                    />
                  </div>
                ) : null}
                {ocrMessage ? (
                  <p className="text-muted-foreground" role="status">
                    {ocrMessage}
                  </p>
                ) : null}
              </div>
            ) : null}
            {ocrCandidates.length ? (
              <div className="rounded-md border border-emerald-200 bg-emerald-50 p-2 text-xs text-emerald-950">
                <p className="font-medium">OCR-Vorschläge aus Planbild</p>
                <p className="mt-1">
                  Der Bildtext wurde lokal erkannt. Werte vor der Übernahme am
                  Plan prüfen.
                </p>
                <p className="mt-1 font-medium" role="status">
                  {formatCandidateAssignmentNotice(ocrAssignmentState)}
                </p>
                <div className="mt-2 grid gap-2">
                  {ocrCandidates.slice(0, 3).map((candidate) => (
                    <div
                      key={`ocr-${candidate.quantity}-${candidate.unit}-${candidate.label}`}
                      className="grid gap-1 rounded border border-emerald-200 bg-white/70 p-2"
                    >
                      <p className="font-medium">
                        {formatQuantity(candidate.quantity)} {candidate.unit}
                      </p>
                      <p>Sicherheit: {formatCandidateConfidence(candidate.confidence)}</p>
                      <p>{formatCandidatePositionMatch(candidate)}</p>
                      <p className="line-clamp-2">{candidate.label}</p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setAcceptedTextCandidate(candidate);
                          setAcceptedTextSource("image-ocr");
                          setAcceptedOcrRotation(ocrRotation);
                          setAcceptedOcrUsedRegion(Boolean(ocrRegion));
                          setAcceptedVectorCandidate(null);
                          setAcceptedVectorSymbolCandidate(null);
                          setMeasurementPoints([]);
                          setMode("measurement");
                        }}
                      >
                        OCR-Vorschlag als Messwert übernehmen
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            {textCandidates.length ? (
              <div className="rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
                <p className="font-medium">Textvorschläge aus PDF</p>
                <p className="mt-1">
                  Diese Werte kommen aus dem PDF-Textlayer und bleiben
                  prüfpflichtig.
                </p>
                <p className="mt-1 font-medium" role="status">
                  {formatCandidateAssignmentNotice(textAssignmentState)}
                </p>
                <div className="mt-2 grid gap-2">
                  {textCandidates.slice(0, 3).map((candidate) => (
                    <div
                      key={`${candidate.quantity}-${candidate.unit}-${candidate.label}`}
                      className="grid gap-1 rounded border border-amber-200 bg-white/70 p-2"
                    >
                      <p className="font-medium">
                        {formatQuantity(candidate.quantity)} {candidate.unit}
                      </p>
                      <p>Sicherheit: {formatCandidateConfidence(candidate.confidence)}</p>
                      <p>{formatCandidatePositionMatch(candidate)}</p>
                      <p className="line-clamp-2">{candidate.label}</p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setAcceptedTextCandidate(candidate);
                          setAcceptedTextSource("pdf-text");
                          setAcceptedOcrRotation(0);
                          setAcceptedOcrUsedRegion(false);
                          setAcceptedVectorCandidate(null);
                          setAcceptedVectorSymbolCandidate(null);
                          setMeasurementPoints([]);
                          setMode("measurement");
                        }}
                      >
                        Textvorschlag als Messwert übernehmen
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {vectorSymbolCandidates.length ? (
              <div className="rounded-md border border-sky-200 bg-sky-50 p-2 text-xs text-sky-950">
                <p className="font-medium">
                  Wiederholte Vektorsymbole aus Plan
                </p>
                <p className="mt-1">
                  Nur exakt gleiche, geschlossene Konturen werden gruppiert.
                  Prüfen Sie alle markierten Vorkommen vor der Übernahme.
                </p>
                <div className="mt-2 grid gap-2">
                  {vectorSymbolCandidates
                    .slice(0, 6)
                    .map((candidate, index) => (
                      <div
                        key={candidate.id}
                        className="grid gap-2 rounded border border-sky-200 bg-white/70 p-2"
                      >
                        <div className="flex items-center gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="font-medium">
                              Symbolgruppe {index + 1}: {candidate.count} St
                            </p>
                            <p className="text-sky-800">
                              {candidate.count} gleiche geschlossene Konturen
                            </p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant={
                              acceptedVectorSymbolCandidate?.id === candidate.id
                                ? "default"
                                : "outline"
                            }
                            onClick={() => {
                              setAcceptedVectorSymbolCandidate(candidate);
                              setAcceptedVectorCandidate(null);
                              setAcceptedTextCandidate(null);
                              setMeasurementPoints(candidate.points);
                              setMode("measurement");
                            }}
                          >
                            {acceptedVectorSymbolCandidate?.id === candidate.id
                              ? "Symbolgruppe ausgewählt"
                              : "Symbolgruppe übernehmen"}
                          </Button>
                        </div>
                        {acceptedVectorSymbolCandidate?.id === candidate.id ? (
                          <fieldset className="grid gap-1 border-t border-sky-200 pt-2">
                            <legend className="mb-1 font-medium">
                              Erkannte Vorkommen prüfen
                            </legend>
                            {candidate.points.map((point, pointIndex) => {
                              const selected = measurementPoints.some(
                                (measurementPoint) =>
                                  measurementPoint.x === point.x &&
                                  measurementPoint.y === point.y,
                              );
                              const checkboxId = `${candidate.id}-occurrence-${pointIndex}`;

                              return (
                                <label
                                  key={checkboxId}
                                  htmlFor={checkboxId}
                                  className="flex min-h-8 cursor-pointer items-center gap-2 rounded px-1 hover:bg-sky-100"
                                >
                                  <Checkbox
                                    id={checkboxId}
                                    checked={selected}
                                    onCheckedChange={(checked) => {
                                      setMeasurementPoints((current) =>
                                        checked
                                          ? current.some(
                                              (currentPoint) =>
                                                currentPoint.x === point.x &&
                                                currentPoint.y === point.y,
                                            )
                                            ? current
                                            : [...current, point]
                                          : current.filter(
                                              (currentPoint) =>
                                                currentPoint.x !== point.x ||
                                                currentPoint.y !== point.y,
                                            ),
                                      );
                                    }}
                                  />
                                  <span>
                                    Vorkommen {pointIndex + 1} bei x{" "}
                                    {Math.round(point.x)}, y{" "}
                                    {Math.round(point.y)}
                                  </span>
                                </label>
                              );
                            })}
                            <p className="mt-1 text-sky-800" role="status">
                              {measurementPoints.length} von {candidate.count}{" "}
                              Vorkommen ausgewählt
                            </p>
                          </fieldset>
                        ) : null}
                      </div>
                    ))}
                </div>
              </div>
            ) : null}

            {calibratedVectorCandidates.length ? (
              <div className="rounded-md border border-sky-200 bg-sky-50 p-2 text-xs text-sky-950">
                <p className="font-medium">
                  {unit === "m2"
                    ? "Geschlossene Vektorflächen aus Plan"
                    : "Gerade Vektorpfade aus Plan"}
                </p>
                <p className="mt-1">
                  {unit === "m2" ? "PDF-Konturen" : "PDF-Linien"} werden nur
                  vorgeschlagen. Prüfen Sie den markierten Verlauf im Plan,
                  bevor Sie ihn übernehmen.
                </p>
                <div className="mt-2 grid gap-2">
                  {calibratedVectorCandidates.map((candidate, index) => (
                    <div
                      key={candidate.id}
                      className="flex items-center gap-2 rounded border border-sky-200 bg-white/70 p-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">
                          {unit === "m2" ? "Vektorfläche" : "Vektorpfad"}{" "}
                          {index + 1}: {formatQuantity(candidate.quantity)}{" "}
                          {unit}
                        </p>
                        <p className="text-sky-800">
                          {candidate.segmentCount}{" "}
                          {candidate.segmentCount === 1
                            ? "Segment"
                            : "Segmente"}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant={
                          acceptedVectorCandidate?.id === candidate.id
                            ? "default"
                            : "outline"
                        }
                        onClick={() => {
                          setAcceptedVectorCandidate(candidate);
                          setAcceptedVectorSymbolCandidate(null);
                          setAcceptedTextCandidate(null);
                          setMeasurementPoints(candidate.points);
                          setMode("measurement");
                        }}
                      >
                        {acceptedVectorCandidate?.id === candidate.id
                          ? unit === "m2"
                            ? "Vektorfläche ausgewählt"
                            : "Vektorpfad ausgewählt"
                          : unit === "m2"
                            ? "Vektorfläche übernehmen"
                            : "Vektorpfad übernehmen"}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <Input
              aria-label={`Planname im Messdialog für LV-Position ${ordinal}`}
              value={planName}
              placeholder="Planname"
              disabled={loading}
              onChange={(event) => setPlanName(event.target.value)}
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                aria-label={`Plannummer im Messdialog für LV-Position ${ordinal}`}
                value={planNumber}
                placeholder="Plannummer"
                disabled={loading}
                onChange={(event) => setPlanNumber(event.target.value)}
              />
              <Input
                aria-label={`Planrevision im Messdialog für LV-Position ${ordinal}`}
                value={revision}
                placeholder="Revision, Pflicht"
                disabled={loading}
                onChange={(event) => setRevision(event.target.value)}
              />
            </div>

            {pdf ? (
              <div className="flex items-center justify-between gap-2 border-y py-2">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Vorherige Planseite"
                  disabled={pageNumber <= 1}
                  onClick={() => {
                    setPageNumber((current) => current - 1);
                    setCalibrationPoints([]);
                    setSharedCalibrationApplied("");
                    setMeasurementPoints([]);
                    setAcceptedTextCandidate(null);
                    setAcceptedVectorCandidate(null);
                    setAcceptedVectorSymbolCandidate(null);
                  }}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-sm">
                  Seite {pageNumber} von {pdf.numPages}
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Nächste Planseite"
                  disabled={pageNumber >= pdf.numPages}
                  onClick={() => {
                    setPageNumber((current) => current + 1);
                    setCalibrationPoints([]);
                    setSharedCalibrationApplied("");
                    setMeasurementPoints([]);
                    setAcceptedTextCandidate(null);
                    setAcceptedVectorCandidate(null);
                    setAcceptedVectorSymbolCandidate(null);
                  }}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            ) : null}

            {unit !== "St" ? (
              <>
                <div
                  className="grid grid-cols-2 gap-1"
                  role="group"
                  aria-label="Planmessmodus"
                >
                  <Button
                    type="button"
                    size="sm"
                    variant={mode === "calibration" ? "default" : "outline"}
                    disabled={loading}
                    onClick={() => {
                      setMode("calibration");
                      setInteractionTool("measure");
                      setSharedCalibrationApplied("");
                    }}
                  >
                    Kalibrieren
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={mode === "measurement" ? "default" : "outline"}
                    disabled={loading || !calibration}
                    onClick={() => {
                      setMode("measurement");
                      setInteractionTool("measure");
                    }}
                  >
                    {unit === "m" ? "Länge messen" : "Fläche messen"}
                  </Button>
                </div>
                <Input
                  aria-label="Bekannte Länge der Kalibrierstrecke in Metern"
                  inputMode="decimal"
                  value={referenceLength}
                  placeholder="Referenzlänge in m"
                  disabled={loading}
                  onChange={(event) => {
                    setReferenceLength(event.target.value);
                    setSharedCalibrationApplied("");
                    setAcceptedTextCandidate(null);
                    setAcceptedVectorCandidate(null);
                    setAcceptedVectorSymbolCandidate(null);
                  }}
                />
                {sharedCalibrationApplied &&
                mode === "measurement" &&
                calibrationPoints.length === 2 ? (
                  <p className="text-xs text-muted-foreground">
                    {sharedCalibrationApplied}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                Jedes Bauteil im Plan einmal anklicken.
              </p>
            )}

            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!activePoints.length}
                onClick={() => {
                  setAcceptedTextCandidate(null);
                  setAcceptedVectorCandidate(null);
                  setAcceptedVectorSymbolCandidate(null);
                  if (mode === "calibration") {
                    setCalibrationPoints((current) => current.slice(0, -1));
                  } else {
                    setMeasurementPoints((current) => current.slice(0, -1));
                  }
                }}
              >
                <Undo2 className="h-4 w-4" />
                Letzten Punkt entfernen
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Aktuelle Planmessung zurücksetzen"
                disabled={
                  !activePoints.length &&
                  !acceptedTextCandidate &&
                  !acceptedVectorCandidate &&
                  !acceptedVectorSymbolCandidate
                }
                onClick={() => {
                  setAcceptedTextCandidate(null);
                  setAcceptedVectorCandidate(null);
                  setAcceptedVectorSymbolCandidate(null);
                  if (mode === "calibration") {
                    setCalibrationPoints([]);
                  } else {
                    setMeasurementPoints([]);
                  }
                }}
              >
                <RotateCcw className="h-4 w-4" />
              </Button>
            </div>

            <div className="border-t pt-3 text-sm">
              <p className="font-medium">
                {measuredQuantity === null
                  ? "Noch kein vollständiger Messwert"
                  : `${formatQuantity(measuredQuantity)} ${unit}`}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {mode === "calibration"
                  ? "Zwei Endpunkte einer bekannten Strecke markieren."
                  : unit === "m"
                    ? "Den Verlauf mit mindestens zwei Punkten nachzeichnen."
                    : unit === "m2"
                      ? "Die Fläche mit mindestens drei Punkten umfahren."
                      : `${measurementPoints.length} Markierungen gesetzt.`}
              </p>
              {fileName ? (
                <p className="mt-1 truncate text-xs">{fileName}</p>
              ) : null}
              {workArea ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Arbeitsbereich: {formatQuantity(workArea.width)} x{" "}
                  {formatQuantity(workArea.height)} px
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid min-h-[28rem] min-w-0 grid-rows-[auto_minmax(0,1fr)] border bg-muted/30">
            <div className="flex flex-wrap items-center gap-1 border-b bg-background p-2">
              <div
                className="flex items-center gap-1"
                role="group"
                aria-label="Planansicht"
              >
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  title="Verkleinern"
                  aria-label="Planansicht verkleinern"
                  disabled={!pdf || zoom <= 0.25}
                  onClick={() => updateZoom(zoom - 0.25)}
                >
                  <ZoomOut className="h-4 w-4" />
                </Button>
                <output
                  className="w-14 text-center text-xs tabular-nums text-muted-foreground"
                  aria-label="Planzoom"
                >
                  {Math.round(zoom * 100)} %
                </output>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  title="Vergrößern"
                  aria-label="Planansicht vergrößern"
                  disabled={!pdf || zoom >= 3}
                  onClick={() => updateZoom(zoom + 0.25)}
                >
                  <ZoomIn className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  title="An Ansicht anpassen"
                  aria-label="Plan an Ansicht anpassen"
                  disabled={!pdf}
                  onClick={fitPlanToViewport}
                >
                  <Maximize2 className="h-4 w-4" />
                </Button>
              </div>
              <div
                className="ml-auto flex flex-wrap items-center justify-end gap-1"
                role="group"
                aria-label="Planwerkzeug"
              >
                <Button
                  type="button"
                  size="sm"
                  variant={
                    interactionTool === "measure" ? "default" : "outline"
                  }
                  disabled={!pdf}
                  onClick={() => setInteractionTool("measure")}
                >
                  <MousePointer2 className="h-4 w-4" />
                  Messen
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={interactionTool === "pan" ? "default" : "outline"}
                  disabled={!pdf}
                  onClick={() => setInteractionTool("pan")}
                >
                  <Hand className="h-4 w-4" />
                  Verschieben
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={
                    interactionTool === "ocr-region" ? "default" : "outline"
                  }
                  disabled={!pdf || ocrRunning}
                  onClick={() => setInteractionTool("ocr-region")}
                >
                  <Crop className="h-4 w-4" />
                  OCR-Bereich
                </Button>
              </div>
            </div>
            <div
              ref={planViewportRef}
              className="min-h-[28rem] overflow-auto p-2"
              aria-label="Planansicht-Viewport"
            >
              {pdf ? (
                <div
                  className="relative bg-white shadow-sm"
                  style={{
                    width: `${pageSize.width * zoom}px`,
                    height: `${pageSize.height * zoom}px`,
                  }}
                >
                  <canvas ref={canvasRef} className="block h-full w-full" />
                  {pageSize.width && pageSize.height ? (
                    <svg
                      className={`absolute inset-0 h-full w-full touch-none ${
                        interactionTool === "pan"
                          ? panning
                            ? "cursor-grabbing"
                            : "cursor-grab"
                          : interactionTool === "ocr-region"
                            ? "cursor-cell"
                          : "cursor-crosshair"
                      }`}
                      viewBox={`0 0 ${pageSize.width} ${pageSize.height}`}
                      aria-label="Interaktive Planmessfläche"
                      onClick={handlePlanClick}
                      onPointerDown={handleInteractionStart}
                      onPointerMove={handleInteractionMove}
                      onPointerUp={handleInteractionEnd}
                      onPointerCancel={handleInteractionEnd}
                    >
                      {ocrRegion ? (
                        <rect
                          x={ocrRegion.x}
                          y={ocrRegion.y}
                          width={ocrRegion.width}
                          height={ocrRegion.height}
                          fill="rgba(5, 150, 105, 0.12)"
                          stroke="#059669"
                          strokeDasharray="8 5"
                          strokeWidth="3"
                          vectorEffect="non-scaling-stroke"
                          pointerEvents="none"
                        />
                      ) : null}
                      {calibrationPoints.length > 1 ? (
                        <line
                          x1={calibrationPoints[0].x}
                          y1={calibrationPoints[0].y}
                          x2={calibrationPoints[1].x}
                          y2={calibrationPoints[1].y}
                          stroke="#dc2626"
                          strokeWidth="4"
                          vectorEffect="non-scaling-stroke"
                        />
                      ) : null}
                      {workArea ? (
                        <rect
                          x={workArea.x}
                          y={workArea.y}
                          width={workArea.width}
                          height={workArea.height}
                          fill="rgba(245, 158, 11, 0.08)"
                          stroke="#d97706"
                          strokeDasharray="8 6"
                          strokeWidth="3"
                          vectorEffect="non-scaling-stroke"
                        />
                      ) : null}
                      {measurementPoints.length > 1 && unit !== "St" ? (
                        <polyline
                          points={measurementPoints
                            .map((point) => `${point.x},${point.y}`)
                            .join(" ")}
                          fill={
                            unit === "m2" ? "rgba(37, 99, 235, 0.16)" : "none"
                          }
                          stroke="#2563eb"
                          strokeWidth="4"
                          vectorEffect="non-scaling-stroke"
                        />
                      ) : null}
                      {[...calibrationPoints, ...measurementPoints].map(
                        (point, index) => (
                          <circle
                            key={`${point.x}-${point.y}-${index}`}
                            cx={point.x}
                            cy={point.y}
                            r="7"
                            fill={
                              index < calibrationPoints.length
                                ? "#dc2626"
                                : "#2563eb"
                            }
                            stroke="white"
                            strokeWidth="2"
                            vectorEffect="non-scaling-stroke"
                          />
                        ),
                      )}
                    </svg>
                  ) : null}
                </div>
              ) : (
                <div className="flex min-h-[28rem] items-center justify-center text-center text-sm text-muted-foreground">
                  <div>
                    <MousePointer2 className="mx-auto mb-2 h-6 w-6" />
                    Plan-PDF auswählen, um die Messfläche zu öffnen.
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Abbrechen
          </Button>
          <Button
            type="button"
            disabled={!canApply || saving}
            onClick={() => void applyMeasurement()}
          >
            {saving ? "Plan wird gespeichert…" : "Messwert übernehmen"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
