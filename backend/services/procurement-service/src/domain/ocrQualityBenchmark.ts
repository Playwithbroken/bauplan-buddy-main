import type { InvoiceExtraction } from './documentInboxExtraction';
import type { DocumentTextSource } from './documentTextExtraction';

export type OcrBenchmarkExpectedInvoice = {
  isInvoice: boolean;
  invoiceNumber?: string;
  invoiceDate?: string;
  dueDate?: string;
  supplierName?: string;
  currency?: string;
  netAmount?: number;
  taxAmount?: number;
  grossAmount?: number;
  taxRate?: number;
  orderReferences?: string[];
  positions?: Array<{ description: string; quantity?: number; unit?: string; unitPrice?: number; netAmount?: number }>;
};

export type OcrBenchmarkCaseResult = {
  id: string;
  expected: OcrBenchmarkExpectedInvoice;
  extraction: InvoiceExtraction | null;
  source: DocumentTextSource | null;
  pageCount: number | null;
  durationMs: number;
  errorCode: string | null;
};

export type OcrBenchmarkThresholds = {
  minimumCases: number;
  minimumInvoiceCases: number;
  minimumNonInvoiceCases: number;
  minimumOcrCases: number;
  minimumMultiPageCases: number;
  classificationAccuracy: number;
  invoiceRecall: number;
  maximumFalsePositiveRate: number;
  headerFieldAccuracy: number;
  amountFieldAccuracy: number;
  positionRecall: number;
  positionPrecision: number;
  maximumFailureRate: number;
  maximumP95DurationMs: number;
};

export const DEFAULT_OCR_BENCHMARK_THRESHOLDS: OcrBenchmarkThresholds = {
  minimumCases: 200,
  minimumInvoiceCases: 180,
  minimumNonInvoiceCases: 20,
  minimumOcrCases: 80,
  minimumMultiPageCases: 30,
  classificationAccuracy: 0.98,
  invoiceRecall: 0.98,
  maximumFalsePositiveRate: 0.02,
  headerFieldAccuracy: 0.97,
  amountFieldAccuracy: 0.99,
  positionRecall: 0.95,
  positionPrecision: 0.95,
  maximumFailureRate: 0.01,
  maximumP95DurationMs: 30_000,
};

const normalizeText = (value: string) => value.normalize('NFKC').toLocaleLowerCase('de-DE')
  .replace(/[^a-z0-9äöüß]+/g, ' ').trim().replace(/\s+/g, ' ');
const sameText = (expected: string, actual: unknown) => typeof actual === 'string' && normalizeText(expected) === normalizeText(actual);
const sameAmount = (expected: number, actual: unknown) => typeof actual === 'number' && Number.isFinite(actual)
  && Math.abs(expected - actual) <= Math.max(0.02, Math.abs(expected) * 0.0001);
const ratio = (correct: number, total: number) => total === 0 ? 1 : correct / total;
const round = (value: number) => Math.round(value * 10_000) / 10_000;

const compareFields = (expected: OcrBenchmarkExpectedInvoice, actual: InvoiceExtraction | null) => {
  let headerTotal = 0; let headerCorrect = 0; let amountTotal = 0; let amountCorrect = 0;
  const headerKeys = ['invoiceNumber', 'invoiceDate', 'dueDate', 'supplierName', 'currency'] as const;
  for (const key of headerKeys) {
    if (expected[key] === undefined) continue;
    headerTotal += 1;
    if (sameText(expected[key]!, actual?.[key])) headerCorrect += 1;
  }
  if (expected.orderReferences !== undefined) {
    headerTotal += 1;
    const wanted = [...expected.orderReferences].map(normalizeText).sort();
    const received = [...(actual?.orderReferences ?? [])].map(normalizeText).sort();
    if (wanted.length === received.length && wanted.every((value, index) => value === received[index])) headerCorrect += 1;
  }
  const amountKeys = ['netAmount', 'taxAmount', 'grossAmount', 'taxRate'] as const;
  for (const key of amountKeys) {
    if (expected[key] === undefined) continue;
    amountTotal += 1;
    if (sameAmount(expected[key]!, actual?.[key])) amountCorrect += 1;
  }
  return { headerTotal, headerCorrect, amountTotal, amountCorrect };
};

const positionMatches = (expected: NonNullable<OcrBenchmarkExpectedInvoice['positions']>[number], actual: InvoiceExtraction['positions'][number]) => {
  if (!sameText(expected.description, actual.description)) return false;
  const comparisons: Array<boolean> = [];
  if (expected.quantity !== undefined) comparisons.push(sameAmount(expected.quantity, actual.quantity));
  if (expected.unit !== undefined) comparisons.push(sameText(expected.unit, actual.unit));
  if (expected.unitPrice !== undefined) comparisons.push(sameAmount(expected.unitPrice, actual.unitPrice));
  if (expected.netAmount !== undefined) comparisons.push(sameAmount(expected.netAmount, actual.netAmount));
  return comparisons.every(Boolean);
};

export const evaluateOcrBenchmark = (
  cases: OcrBenchmarkCaseResult[],
  thresholds: OcrBenchmarkThresholds = DEFAULT_OCR_BENCHMARK_THRESHOLDS,
) => {
  let classificationCorrect = 0; let expectedInvoices = 0; let detectedInvoices = 0; let truePositive = 0; let falsePositive = 0;
  let headerTotal = 0; let headerCorrect = 0; let amountTotal = 0; let amountCorrect = 0;
  let expectedPositions = 0; let predictedPositions = 0; let matchedPositions = 0; let failures = 0;
  const caseResults = cases.map((entry) => {
    const detected = entry.extraction !== null;
    if (entry.expected.isInvoice) expectedInvoices += 1;
    if (detected) detectedInvoices += 1;
    if (entry.expected.isInvoice === detected) classificationCorrect += 1;
    if (entry.expected.isInvoice && detected) truePositive += 1;
    if (!entry.expected.isInvoice && detected) falsePositive += 1;
    if (entry.errorCode) failures += 1;
    const fields = compareFields(entry.expected, entry.extraction);
    headerTotal += fields.headerTotal; headerCorrect += fields.headerCorrect;
    amountTotal += fields.amountTotal; amountCorrect += fields.amountCorrect;
    const wanted = entry.expected.positions ?? [];
    const received = entry.extraction?.positions ?? [];
    const used = new Set<number>(); let caseMatchedPositions = 0;
    for (const expectedPosition of wanted) {
      const matchIndex = received.findIndex((actualPosition, index) => !used.has(index) && positionMatches(expectedPosition, actualPosition));
      if (matchIndex >= 0) { used.add(matchIndex); caseMatchedPositions += 1; }
    }
    expectedPositions += wanted.length; predictedPositions += received.length; matchedPositions += caseMatchedPositions;
    return {
      id: entry.id,
      expectedInvoice: entry.expected.isInvoice,
      detectedInvoice: detected,
      source: entry.source,
      pageCount: entry.pageCount,
      durationMs: entry.durationMs,
      errorCode: entry.errorCode,
      headerCorrect: fields.headerCorrect,
      headerTotal: fields.headerTotal,
      amountCorrect: fields.amountCorrect,
      amountTotal: fields.amountTotal,
      matchedPositions: caseMatchedPositions,
      expectedPositionCount: wanted.length,
      predictedPositionCount: received.length,
    };
  });
  const durations = cases.map((entry) => entry.durationMs).sort((a, b) => a - b);
  const p95DurationMs = durations.length ? durations[Math.min(durations.length - 1, Math.ceil(durations.length * 0.95) - 1)] : 0;
  const metrics = {
    caseCount: cases.length,
    expectedInvoices,
    expectedNonInvoices: cases.length - expectedInvoices,
    detectedInvoices,
    ocrCases: cases.filter((entry) => entry.source === 'OCR').length,
    multiPageCases: cases.filter((entry) => (entry.pageCount ?? 0) > 1).length,
    classificationAccuracy: round(ratio(classificationCorrect, cases.length)),
    invoiceRecall: round(ratio(truePositive, expectedInvoices)),
    falsePositiveRate: round(ratio(falsePositive, cases.length - expectedInvoices)),
    headerFieldAccuracy: round(ratio(headerCorrect, headerTotal)),
    amountFieldAccuracy: round(ratio(amountCorrect, amountTotal)),
    positionRecall: round(ratio(matchedPositions, expectedPositions)),
    positionPrecision: round(ratio(matchedPositions, predictedPositions)),
    failureRate: round(ratio(failures, cases.length)),
    p95DurationMs,
  };
  const gates = {
    minimumCases: metrics.caseCount >= thresholds.minimumCases,
    minimumInvoiceCases: metrics.expectedInvoices >= thresholds.minimumInvoiceCases,
    minimumNonInvoiceCases: metrics.expectedNonInvoices >= thresholds.minimumNonInvoiceCases,
    minimumOcrCases: metrics.ocrCases >= thresholds.minimumOcrCases,
    minimumMultiPageCases: metrics.multiPageCases >= thresholds.minimumMultiPageCases,
    classificationAccuracy: metrics.classificationAccuracy >= thresholds.classificationAccuracy,
    invoiceRecall: metrics.invoiceRecall >= thresholds.invoiceRecall,
    falsePositiveRate: metrics.falsePositiveRate <= thresholds.maximumFalsePositiveRate,
    headerFieldAccuracy: metrics.headerFieldAccuracy >= thresholds.headerFieldAccuracy,
    amountFieldAccuracy: metrics.amountFieldAccuracy >= thresholds.amountFieldAccuracy,
    positionRecall: metrics.positionRecall >= thresholds.positionRecall,
    positionPrecision: metrics.positionPrecision >= thresholds.positionPrecision,
    failureRate: metrics.failureRate <= thresholds.maximumFailureRate,
    p95DurationMs: metrics.p95DurationMs <= thresholds.maximumP95DurationMs,
  };
  return { schemaVersion: 1 as const, generatedAt: new Date().toISOString(), privacy: 'No document names or extracted business values are included.', metrics, thresholds, gates, passed: Object.values(gates).every(Boolean), cases: caseResults };
};

export type OcrBenchmarkReport = ReturnType<typeof evaluateOcrBenchmark>;

export const renderOcrBenchmarkMarkdown = (report: OcrBenchmarkReport) => {
  const percent = (value: number) => `${(value * 100).toFixed(2)} %`;
  const rows = [
    ['Korpusgröße', String(report.metrics.caseCount), `mindestens ${report.thresholds.minimumCases}`, report.gates.minimumCases],
    ['Rechnungsfälle', String(report.metrics.expectedInvoices), `mindestens ${report.thresholds.minimumInvoiceCases}`, report.gates.minimumInvoiceCases],
    ['Gegenbeispiele', String(report.metrics.expectedNonInvoices), `mindestens ${report.thresholds.minimumNonInvoiceCases}`, report.gates.minimumNonInvoiceCases],
    ['OCR-Fälle', String(report.metrics.ocrCases), `mindestens ${report.thresholds.minimumOcrCases}`, report.gates.minimumOcrCases],
    ['Mehrseitenfälle', String(report.metrics.multiPageCases), `mindestens ${report.thresholds.minimumMultiPageCases}`, report.gates.minimumMultiPageCases],
    ['Klassifikationsgenauigkeit', percent(report.metrics.classificationAccuracy), percent(report.thresholds.classificationAccuracy), report.gates.classificationAccuracy],
    ['Rechnungserkennung', percent(report.metrics.invoiceRecall), percent(report.thresholds.invoiceRecall), report.gates.invoiceRecall],
    ['Falsch-positiv-Rate', percent(report.metrics.falsePositiveRate), `höchstens ${percent(report.thresholds.maximumFalsePositiveRate)}`, report.gates.falsePositiveRate],
    ['Kopfwerte', percent(report.metrics.headerFieldAccuracy), percent(report.thresholds.headerFieldAccuracy), report.gates.headerFieldAccuracy],
    ['Beträge', percent(report.metrics.amountFieldAccuracy), percent(report.thresholds.amountFieldAccuracy), report.gates.amountFieldAccuracy],
    ['Positions-Trefferquote', percent(report.metrics.positionRecall), percent(report.thresholds.positionRecall), report.gates.positionRecall],
    ['Positions-Präzision', percent(report.metrics.positionPrecision), percent(report.thresholds.positionPrecision), report.gates.positionPrecision],
    ['Technische Fehlerrate', percent(report.metrics.failureRate), `höchstens ${percent(report.thresholds.maximumFailureRate)}`, report.gates.failureRate],
    ['P95-Laufzeit', `${report.metrics.p95DurationMs} ms`, `höchstens ${report.thresholds.maximumP95DurationMs} ms`, report.gates.p95DurationMs],
  ];
  return [`# OCR-Qualitätsnachweis`, '', `Gesamtergebnis: **${report.passed ? 'BESTANDEN' : 'NICHT BESTANDEN'}**`, '', '| Kennzahl | Ergebnis | Grenze | Status |', '|---|---:|---:|:---:|', ...rows.map(([name, value, limit, passed]) => `| ${name} | ${value} | ${limit} | ${passed ? 'OK' : 'FEHLER'} |`), '', '> Der Bericht enthält keine Dateinamen, Rechnungsnummern, Lieferantennamen oder Beträge.', ''].join('\n');
};
