export type EInvoiceBenchmarkClass = 'UBL' | 'CII' | 'ZUGFERD';

export type EInvoiceBenchmarkCaseResult = {
  id: string;
  profileClass: EInvoiceBenchmarkClass;
  expectedAccepted: boolean;
  actualAccepted: boolean | null;
  evidenceValid: boolean;
  durationMs: number;
  errorCode: string | null;
  validatorKind: 'KOSIT' | 'MUSTANG' | null;
  validatorVersion: string | null;
};

export type EInvoiceBenchmarkThresholds = {
  minimumCases: number;
  minimumUblCases: number;
  minimumCiiCases: number;
  minimumZugferdCases: number;
  minimumRejectedCases: number;
  decisionAccuracy: number;
  evidenceIntegrity: number;
  maximumTechnicalFailureRate: number;
  maximumP95DurationMs: number;
};

export const DEFAULT_EINVOICE_BENCHMARK_THRESHOLDS: EInvoiceBenchmarkThresholds = {
  minimumCases: 30,
  minimumUblCases: 10,
  minimumCiiCases: 10,
  minimumZugferdCases: 10,
  minimumRejectedCases: 10,
  decisionAccuracy: 1,
  evidenceIntegrity: 1,
  maximumTechnicalFailureRate: 0,
  maximumP95DurationMs: 30_000,
};

const ratio = (correct: number, total: number) => total === 0 ? 1 : correct / total;
const round = (value: number) => Math.round(value * 10_000) / 10_000;

export const evaluateEInvoiceValidationBenchmark = (
  cases: EInvoiceBenchmarkCaseResult[],
  thresholds: EInvoiceBenchmarkThresholds = DEFAULT_EINVOICE_BENCHMARK_THRESHOLDS,
) => {
  const technicalFailures = cases.filter((entry) => entry.errorCode !== null || entry.actualAccepted === null).length;
  const decisionsCorrect = cases.filter((entry) => entry.actualAccepted === entry.expectedAccepted).length;
  const evidenceValid = cases.filter((entry) => entry.evidenceValid).length;
  const durations = cases.map((entry) => entry.durationMs).sort((left, right) => left - right);
  const p95DurationMs = durations.length ? durations[Math.min(durations.length - 1, Math.ceil(durations.length * 0.95) - 1)] : 0;
  const metrics = {
    caseCount: cases.length,
    ublCases: cases.filter((entry) => entry.profileClass === 'UBL').length,
    ciiCases: cases.filter((entry) => entry.profileClass === 'CII').length,
    zugferdCases: cases.filter((entry) => entry.profileClass === 'ZUGFERD').length,
    expectedRejectedCases: cases.filter((entry) => !entry.expectedAccepted).length,
    decisionAccuracy: round(ratio(decisionsCorrect, cases.length)),
    evidenceIntegrity: round(ratio(evidenceValid, cases.length)),
    technicalFailureRate: round(ratio(technicalFailures, cases.length)),
    p95DurationMs,
  };
  const gates = {
    minimumCases: metrics.caseCount >= thresholds.minimumCases,
    minimumUblCases: metrics.ublCases >= thresholds.minimumUblCases,
    minimumCiiCases: metrics.ciiCases >= thresholds.minimumCiiCases,
    minimumZugferdCases: metrics.zugferdCases >= thresholds.minimumZugferdCases,
    minimumRejectedCases: metrics.expectedRejectedCases >= thresholds.minimumRejectedCases,
    decisionAccuracy: metrics.decisionAccuracy >= thresholds.decisionAccuracy,
    evidenceIntegrity: metrics.evidenceIntegrity >= thresholds.evidenceIntegrity,
    technicalFailureRate: metrics.technicalFailureRate <= thresholds.maximumTechnicalFailureRate,
    p95DurationMs: metrics.p95DurationMs <= thresholds.maximumP95DurationMs,
  };
  return {
    schemaVersion: 1 as const,
    generatedAt: new Date().toISOString(),
    privacy: 'No document names, invoice contents or business values are included.',
    metrics,
    thresholds,
    gates,
    passed: Object.values(gates).every(Boolean),
    cases: cases.map((entry) => ({ ...entry })),
  };
};

export type EInvoiceValidationBenchmarkReport = ReturnType<typeof evaluateEInvoiceValidationBenchmark>;

export const renderEInvoiceValidationBenchmarkMarkdown = (report: EInvoiceValidationBenchmarkReport) => {
  const percent = (value: number) => `${(value * 100).toFixed(2)} %`;
  const rows: Array<[string, string, string, boolean]> = [
    ['Korpusgröße', String(report.metrics.caseCount), `mindestens ${report.thresholds.minimumCases}`, report.gates.minimumCases],
    ['UBL-Fälle', String(report.metrics.ublCases), `mindestens ${report.thresholds.minimumUblCases}`, report.gates.minimumUblCases],
    ['CII-Fälle', String(report.metrics.ciiCases), `mindestens ${report.thresholds.minimumCiiCases}`, report.gates.minimumCiiCases],
    ['ZUGFeRD-/Factur-X-Fälle', String(report.metrics.zugferdCases), `mindestens ${report.thresholds.minimumZugferdCases}`, report.gates.minimumZugferdCases],
    ['Erwartet abgelehnte Fälle', String(report.metrics.expectedRejectedCases), `mindestens ${report.thresholds.minimumRejectedCases}`, report.gates.minimumRejectedCases],
    ['Entscheidungsgenauigkeit', percent(report.metrics.decisionAccuracy), percent(report.thresholds.decisionAccuracy), report.gates.decisionAccuracy],
    ['Hash-Nachweise vollständig', percent(report.metrics.evidenceIntegrity), percent(report.thresholds.evidenceIntegrity), report.gates.evidenceIntegrity],
    ['Technische Fehlerrate', percent(report.metrics.technicalFailureRate), `höchstens ${percent(report.thresholds.maximumTechnicalFailureRate)}`, report.gates.technicalFailureRate],
    ['P95-Laufzeit', `${report.metrics.p95DurationMs} ms`, `höchstens ${report.thresholds.maximumP95DurationMs} ms`, report.gates.p95DurationMs],
  ];
  return [
    '# E-Rechnungs-Validator: Qualitätsnachweis', '',
    `Gesamtergebnis: **${report.passed ? 'BESTANDEN' : 'NICHT BESTANDEN'}**`, '',
    '| Kennzahl | Ergebnis | Grenze | Status |', '|---|---:|---:|:---:|',
    ...rows.map(([name, value, limit, passed]) => `| ${name} | ${value} | ${limit} | ${passed ? 'OK' : 'FEHLER'} |`),
    '', '> Der Bericht enthält nur pseudonyme Fall-IDs, Prüfergebnisse und technische Versionsangaben.', '',
  ].join('\n');
};
