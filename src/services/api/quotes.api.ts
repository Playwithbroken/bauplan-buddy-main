import {
  apiClient,
  type ApiRequestOptions,
} from '@/services/apiClient';
import type { QuotePipelinePilotReadiness } from '@/domain/quotePipelineDiagnostics';
import type { QuotePurchaseCostEvidence, QuotePurchaseCostSelection } from '../../../backend/common/src/purchaseCostEvidence';
import type { LaborExperienceSelection } from '../../../backend/common/src/laborExperience';
import type { MaterialExperienceSelection } from '../../../backend/common/src/materialExperience';
import { QUOTE_TENDER_CONTENT_TYPE, type QuoteTenderOriginal, type QuoteTenderOrigin, type QuoteTenderUpload } from '../../../backend/common/src/quoteTenderOrigin';
import { digestTenderFile } from '@/domain/quoteTenderFile';
import { readQuotePositionCalculation, type QuoteCalculationInputs, type QuotePositionCalculation } from '../../../backend/common/src/calculationRecipes';
import type {
  QuotePipelinePilotDecision,
  QuotePipelinePilotProtocol,
} from '@/domain/quotePipelinePilotProtocol';

interface ApiEnvelope<T> {
  data: T;
}

export interface CalculationHistoryPage {
  records: import('@/domain/tenderLearning').TenderExperienceRecord[];
  nextCursor: string | null;
  basis: 'accepted-quote-sales-prices';
}

export interface Quote {
  hasTenderOriginals?: boolean;
  revisable?: boolean;
  superseded?: boolean;
  previousRevision?: { sourceQuoteId: string; sourceNumber: string; sourceVersion: string; reason: string; createdAt: string; positionLinks?: Array<{ sourceItemId: string; targetItemId: string }> | null } | null;
  nextRevision?: { targetQuoteId: string; targetNumber: string } | null;
  documentAdjustment?: import('@/domain/documentAdjustment').DocumentAdjustment | null;
  documentTemplate?: import('@/domain/documentTemplates').DocumentTemplate;
  id: string;
  number: string;
  customerId: string;
  customerName: string;
  customerNumber?: string | null;
  customerAddress?: string | null;
  customerContact?: string | null;
  customerPhone?: string | null;
  customerEmail?: string | null;
  projectName: string;
  amount: number;
  currency?: string;
  status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired';
  date: string;
  validUntil: string;
  positions: QuotePosition[];
  createdAt: string;
  updatedAt: string;
  source?: 'manual' | 'excel_metallbau';
  templateId?: string | null;
  calculationRunId?: string | null;
  approvalStatus?: string;
  sentAt?: string | null;
  linkedProjectId?: string | null;
  editable?: boolean;
}

export interface QuotePosition {
  priceAdjustment?: import('@/domain/quoteDraft').QuotePriceAdjustment | null;
  tenderOrigin?: QuoteTenderOrigin;
  tenderOriginal?: QuoteTenderOriginal;
  metadata?: { calculationReference?: import('@/domain/tenderLearning').TenderSuggestionAdoption };
  title?: string;
  id: string;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  total: number;
  category?: string;
}

export interface CreateQuoteInput {
  tenderOriginals?: QuoteTenderUpload[];
  documentAdjustment?: import('@/domain/documentAdjustment').DocumentAdjustment | null;
  documentTemplate?: import('@/domain/documentTemplates').DocumentTemplate;
  customerId: string;
  customerName: string;
  projectName: string;
  validUntil: string;
  positions: (Omit<QuotePosition, 'id' | 'tenderOriginal'> & {
    tenderOriginalKey?: string;
    purchaseCostSource?: QuotePurchaseCostSelection;
    laborExperience?: LaborExperienceSelection;
    materialExperience?: MaterialExperienceSelection;
    calculationBasis?: QuoteCalculationInputs;
  })[];
  source?: 'manual' | 'excel_metallbau';
  templateId?: string | null;
  calculationRunId?: string | null;
  approvalStatus?: string;
  sentAt?: string | null;
}

export type QuotePurchaseCostSources = {
  organizationId: string;
  quoteId: string;
  quoteNumber: string;
  sources: { positionId: string; position: number; evidence: QuotePurchaseCostEvidence }[];
  calculations?: { positionId: string; position: number; title: string; unit: string; basis: QuotePositionCalculation & {
    laborExperience?: { projectNumber: string; quoteNumber: string; position: number; hoursPerUnit: string; bookingIds: string[] };
    materialExperience?: { projectNumber: string; quoteNumber: string; position: number; materialPerUnit: string; evidence: {
      entryId: string; invoiceId: string; invoiceNumber: string; supplierInvoiceNumber: string; originalSha256: string; assignedNet: string;
    }[] };
  } }[];
};

function isPurchaseCostEvidence(value: unknown): value is QuotePurchaseCostEvidence {
  if (!value || typeof value !== 'object') return false;
  const evidence = value as Partial<QuotePurchaseCostEvidence>;
  const asText = (part: unknown): part is string => typeof part === 'string' && part.length > 0;
  return evidence.schemaVersion === 1 &&
    [evidence.lineId, evidence.invoiceId, evidence.invoiceNumber, evidence.supplierInvoiceNumber, evidence.supplierName,
      evidence.sku, evidence.itemName, evidence.unit].every(asText) &&
    asText(evidence.invoiceDate) && /^\d{4}-\d{2}-\d{2}$/.test(evidence.invoiceDate) &&
    asText(evidence.originalSha256) && /^[a-f0-9]{64}$/.test(evidence.originalSha256) &&
    asText(evidence.quantity) && /^\d{1,15}(?:\.\d{1,3})?$/.test(evidence.quantity) &&
    asText(evidence.lineNet) && /^\d{1,16}\.\d{2}$/.test(evidence.lineNet) &&
    asText(evidence.effectiveUnitNet) && /^\d{1,7}\.\d{4}$/.test(evidence.effectiveUnitNet);
}

export type UpdateQuoteInput = {
  documentAdjustment?: import('@/domain/documentAdjustment').DocumentAdjustment | null;
  expectedUpdatedAt: string;
  projectName: string;
  validUntil: string | null;
  positions: (Omit<QuotePosition, 'id' | 'tenderOrigin' | 'tenderOriginal'> & { id?: string })[];
  status?: never;
} | {
  status: 'accepted' | 'rejected';
  documentAdjustment?: never;
  expectedUpdatedAt?: string;
  projectName?: never;
  validUntil?: never;
  positions?: never;
};

export interface QuoteEmailDispatch {
  id: string;
  quoteId: string;
  recipient: string;
  status: 'QUEUED' | 'SENDING' | 'SENT' | 'FAILED';
  attempts: number;
  maxAttempts: number;
  sentAt?: string | null;
  lastError?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CreateQuoteRevisionInput = { expectedUpdatedAt: string; idempotencyKey: string; reason: string; confirmation: 'CREATE_QUOTE_REVISION' };

export type ApiQuotePipelineStatus =
  | 'CALCULATION_IN_PROGRESS'
  | 'OFFER_SUBMITTED'
  | 'OFFER_UNDER_REVIEW'
  | 'CUSTOMER_QUESTION'
  | 'NEGOTIATION'
  | 'DECISION_PENDING'
  | 'VERBALLY_ACCEPTED'
  | 'ORDER_RECEIVED'
  | 'POSTPONED'
  | 'CANCELLED'
  | 'LOST';

export type ApiCompetitionSituation = 'UNKNOWN' | 'LOW' | 'NORMAL' | 'HIGH';

export interface QuotePipelineRecord {
  quoteId: string;
  quoteNumber: string;
  customerId: string;
  quoteStatus: string;
  totalAmount: number;
  currency: string;
  validUntil: string | null;
  pipelineStatus: ApiQuotePipelineStatus;
  winProbability: number;
  expectedDecisionDate: string | null;
  lastCustomerContact: string | null;
  nextFollowUpDate: string | null;
  executionStart: string | null;
  executionEnd: string | null;
  responsibleEstimator: string | null;
  competitionSituation: ApiCompetitionSituation;
  rejectionReason: string | null;
  notes: string | null;
  capacity: {
    constructionHours: number;
    workshopHours: number;
    assemblyHours: number;
  };
  createdAt: string | null;
  updatedAt: string | null;
}

export interface QuotePipelineSettingsRecord {
  planningYear: number;
  targetUtilizationPercent: number;
  constructionWeeklyHours: number;
  workshopWeeklyHours: number;
  assemblyWeeklyHours: number;
  updatedAt: string | null;
}

export interface QuotePipelineHistoryRecord {
  id: string;
  field: 'PIPELINE_STATUS' | 'WIN_PROBABILITY';
  previousValue: string | null;
  nextValue: string | null;
  changedBy: string | null;
  timestamp: string;
}

export type PipelineMigrationRowStatus =
  | 'ready'
  | 'server_has_data'
  | 'review_required'
  | 'unmatched'
  | 'ambiguous';

export interface QuotePipelineMigrationPreviewRequest {
  schemaVersion: 1;
  records: Array<{
    localQuoteId: string;
    identifiers: string[];
    customerId: string | null;
    totalAmount: number;
    validUntil: string | null;
  }>;
}

export interface QuotePipelineMigrationPreview {
  schemaVersion: 1;
  summary: {
    total: number;
    ready: number;
    blocked: number;
  };
  rows: Array<{
    localQuoteId: string;
    status: PipelineMigrationRowStatus;
    remoteQuoteId: string | null;
    remoteQuoteNumber: string | null;
  }>;
}

export type UpdateQuotePipelineInput = {
  expectedUpdatedAt: string | null;
  capacity?: Partial<QuotePipelineRecord['capacity']>;
} & Partial<
  Pick<
    QuotePipelineRecord,
    | 'pipelineStatus'
    | 'winProbability'
    | 'expectedDecisionDate'
    | 'lastCustomerContact'
    | 'nextFollowUpDate'
    | 'executionStart'
    | 'executionEnd'
    | 'responsibleEstimator'
    | 'competitionSituation'
    | 'rejectionReason'
    | 'notes'
  >
>;

export type UpdateQuotePipelineSettingsInput = {
  expectedUpdatedAt: string | null;
} & Partial<
  Omit<QuotePipelineSettingsRecord, 'updatedAt'>
>;

export interface UpdateQuotePipelinePilotPeriodInput {
  expectedRevision: number;
  startDate: string;
  endDate: string;
}

export interface RecordQuotePipelinePilotDecisionInput {
  expectedRevision: number;
  decision: QuotePipelinePilotDecision;
  decidedBy: string;
  readiness: QuotePipelinePilotReadiness;
}

export interface QuotePipelinePilotImportPreview {
  schemaVersion: 1;
  importable: true;
  expectedServerRevision: 0;
  sourceRevision: number;
  sourceHash: string;
  hashAlgorithm: 'sha256';
  canonicalization: 'bauplan-pilot-protocol-source-v1';
  period: NonNullable<QuotePipelinePilotProtocol['period']>;
  decisionCount: number;
  firstDecisionAt: string | null;
  lastDecisionAt: string | null;
}

const pilotProtocolImportPayload = (
  protocol: QuotePipelinePilotProtocol,
  confirmed: boolean,
) => ({
  expectedServerRevision: 0,
  ...(confirmed ? { confirmation: 'IMPORT_LOCAL_PILOT_PROTOCOL' } : {}),
  source: {
    schemaVersion: protocol.schemaVersion,
    revision: protocol.revision,
    createdAt: protocol.createdAt,
    updatedAt: protocol.updatedAt,
    period: protocol.period,
    decisions: protocol.decisions.map((record) => ({
      ...record,
      decision: record.decision.toUpperCase(),
      assessedStatus: record.assessedStatus.toUpperCase(),
    })),
  },
});

const unwrap = async <T>(promise: Promise<ApiEnvelope<T> | T>): Promise<T> => {
  const response = await promise;
  return (response as ApiEnvelope<T>).data ?? (response as T);
};

export const quotesApi = {
  getCalculationHistory: async (after?: string, options?: ApiRequestOptions) =>
    unwrap(apiClient.get<ApiEnvelope<CalculationHistoryPage> | CalculationHistoryPage>(
      `/quotes/calculation-history${after ? `?after=${encodeURIComponent(after)}` : ''}`, options,
    )),
  /**
   * Get all quotes
   */
  getAll: async (params?: { status?: string; search?: string }) => {
    return unwrap(apiClient.get<ApiEnvelope<Quote[]> | Quote[]>('/quotes', { params }));
  },

  /**
   * Get quote by ID
   */
  getById: async (id: string, options?: ApiRequestOptions) => {
    return unwrap(apiClient.get<ApiEnvelope<Quote> | Quote>(`/quotes/${encodeURIComponent(id)}`, options));
  },
  downloadTenderOriginal: async (id: string, original: QuoteTenderOriginal, options?: ApiRequestOptions) => {
    const blob = await apiClient.get<Blob>(`/quotes/${encodeURIComponent(id)}/tender-originals/${encodeURIComponent(original.id)}`, { ...options, retries: 0 });
    if (!(blob instanceof Blob) || blob.size !== original.byteSize || await digestTenderFile(blob) !== original.sha256) {
      throw new Error('quote_tender_original_integrity_failed');
    }
    return blob;
  },
  getPurchaseCostSources: async (organizationId: string, id: string, options?: ApiRequestOptions) => {
    const data = await unwrap(apiClient.get<ApiEnvelope<QuotePurchaseCostSources>>(
      `/quotes/${encodeURIComponent(id)}/purchase-cost-sources`, { ...options, retries: 0 },
    ));
    if (data?.organizationId !== organizationId || data.quoteId !== id || typeof data.quoteNumber !== 'string' ||
      !Array.isArray(data.sources) || data.sources.length > 500 || data.sources.some(source => !source ||
        typeof source.positionId !== 'string' || !Number.isSafeInteger(source.position) || source.position < 1 ||
        !isPurchaseCostEvidence(source.evidence))) throw new Error('Invalid quote purchase cost evidence');
    if (data.calculations !== undefined && (!Array.isArray(data.calculations) || data.calculations.length > 500 ||
      data.calculations.some(row => !row || typeof row.positionId !== 'string' || !Number.isSafeInteger(row.position) ||
        row.position < 1 || typeof row.title !== 'string' || typeof row.unit !== 'string' || !readQuotePositionCalculation(row.basis)))) {
      throw new Error('Invalid quote calculation basis');
    }
    return data;
  },

  /**
   * Create new quote
   */
  create: async (data: CreateQuoteInput, options?: ApiRequestOptions) => {
    if (data.tenderOriginals?.length) {
      const headers = new Headers(options?.headers);
      headers.delete('Content-Type');
      return unwrap(apiClient.post<ApiEnvelope<Quote> | Quote>('/quotes', data, { ...options,
        headers: { ...Object.fromEntries(headers), 'Content-Type': QUOTE_TENDER_CONTENT_TYPE }, timeout: options?.timeout ?? 60000, retries: 0 }));
    }
    return unwrap(apiClient.post<ApiEnvelope<Quote> | Quote>('/quotes', data, options));
  },

  /**
   * Update quote
   */
  update: async (id: string, data: UpdateQuoteInput) => {
    return unwrap(apiClient.patch<ApiEnvelope<Quote> | Quote>(`/quotes/${id}`, data, { retries: 0 }));
  },
  createRevision: async (id: string, data: CreateQuoteRevisionInput) => {
    return unwrap(apiClient.post<ApiEnvelope<Quote> | Quote>(`/quotes/${id}/revisions`, data, { retries: 0 }));
  },

  /**
   * Delete quote
   */
  delete: async (id: string) => {
    return apiClient.delete<void>(`/quotes/${id}`);
  },

  /**
   * Convert quote to project
   */
  convertToProject: async (id: string) => {
    return unwrap(
      apiClient.post<
        ApiEnvelope<{ jobId: string; status: string; createdAt: string }> | { jobId: string; status: string; createdAt: string }
      >(`/quotes/${encodeURIComponent(id)}/convert`, undefined, { retries: 0 })
    );
  },
  getConversionJob: async (id: string, options?: ApiRequestOptions) => unwrap(apiClient.get<ApiEnvelope<{
    jobId: string; status: 'queued' | 'running' | 'completed' | 'failed'; projectId?: string;
  }>>(`/quotes/conversion-jobs/${encodeURIComponent(id)}`, { ...options, retries: 0 })),

  /**
   * Send quote to customer
   */
  send: async (id: string, email: string) => {
    return unwrap(apiClient.post<ApiEnvelope<Quote> | Quote>(`/quotes/${id}/send`, { email }));
  },

  queueEmailDispatch: async (id: string, data: { recipient: string; expectedUpdatedAt: string; idempotencyKey: string; taxTreatment: 'STANDARD' | 'REVERSE_CHARGE_13B'; taxRate: number; orientation: 'portrait' | 'landscape'; note?: string }) =>
    unwrap(apiClient.post<ApiEnvelope<QuoteEmailDispatch> | QuoteEmailDispatch>(`/quotes/${id}/email-dispatches`, { ...data, confirmation: 'SEND_QUOTE_EMAIL' })),

  getEmailDispatch: async (quoteId: string, dispatchId: string) =>
    unwrap(apiClient.get<ApiEnvelope<QuoteEmailDispatch> | QuoteEmailDispatch>(`/quotes/${quoteId}/email-dispatches/${dispatchId}`)),

  listEmailDispatches: async (quoteId: string) =>
    unwrap(apiClient.get<ApiEnvelope<QuoteEmailDispatch[]> | QuoteEmailDispatch[]>(`/quotes/${quoteId}/email-dispatches`)),

  retryEmailDispatch: async (quoteId: string, dispatchId: string, idempotencyKey: string) =>
    unwrap(apiClient.post<ApiEnvelope<QuoteEmailDispatch> | QuoteEmailDispatch>(`/quotes/${quoteId}/email-dispatches/${dispatchId}/retry`, { confirmation: 'RETRY_QUOTE_EMAIL', idempotencyKey })),
};

export const quotePipelineApi = {
  getOverview: async (options?: ApiRequestOptions) =>
    unwrap(
      apiClient.get<
        ApiEnvelope<QuotePipelineRecord[]> | QuotePipelineRecord[]
      >('/quotes/pipeline/overview', options),
    ),

  getByQuoteId: async (quoteId: string) =>
    unwrap(
      apiClient.get<
        ApiEnvelope<QuotePipelineRecord> | QuotePipelineRecord
      >(`/quotes/${quoteId}/pipeline`),
    ),

  updateByQuoteId: async (
    quoteId: string,
    data: UpdateQuotePipelineInput,
    options?: ApiRequestOptions,
  ) =>
    unwrap(
      apiClient.patch<
        ApiEnvelope<QuotePipelineRecord> | QuotePipelineRecord
      >(`/quotes/${quoteId}/pipeline`, data, options),
    ),

  getHistory: async (quoteId: string) =>
    unwrap(
      apiClient.get<
        | ApiEnvelope<QuotePipelineHistoryRecord[]>
        | QuotePipelineHistoryRecord[]
      >(`/quotes/${quoteId}/pipeline/history`),
    ),

  getSettings: async (options?: ApiRequestOptions) =>
    unwrap(
      apiClient.get<
        | ApiEnvelope<QuotePipelineSettingsRecord>
        | QuotePipelineSettingsRecord
      >('/quotes/pipeline/settings', options),
    ),

  previewMigration: async (
    data: QuotePipelineMigrationPreviewRequest,
    options?: ApiRequestOptions,
  ) =>
    unwrap(
      apiClient.post<
        | ApiEnvelope<QuotePipelineMigrationPreview>
        | QuotePipelineMigrationPreview
      >('/quotes/pipeline/migration-preview', data, options),
    ),

  updateSettings: async (
    data: UpdateQuotePipelineSettingsInput,
    options?: ApiRequestOptions,
  ) =>
    unwrap(
      apiClient.patch<
        | ApiEnvelope<QuotePipelineSettingsRecord>
        | QuotePipelineSettingsRecord
      >('/quotes/pipeline/settings', data, options),
    ),

  getPilotProtocol: async (options?: ApiRequestOptions) =>
    unwrap(
      apiClient.get<
        ApiEnvelope<QuotePipelinePilotProtocol> | QuotePipelinePilotProtocol
      >('/quotes/pipeline/pilot-protocol', options),
    ),

  previewPilotProtocolImport: async (
    protocol: QuotePipelinePilotProtocol,
    options?: ApiRequestOptions,
  ) =>
    unwrap(
      apiClient.post<
        ApiEnvelope<QuotePipelinePilotImportPreview> | QuotePipelinePilotImportPreview
      >(
        '/quotes/pipeline/pilot-protocol/import-preview',
        pilotProtocolImportPayload(protocol, false),
        options,
      ),
    ),

  importPilotProtocol: async (
    protocol: QuotePipelinePilotProtocol,
    options?: ApiRequestOptions,
  ) =>
    unwrap(
      apiClient.post<
        ApiEnvelope<QuotePipelinePilotProtocol> | QuotePipelinePilotProtocol
      >(
        '/quotes/pipeline/pilot-protocol/import',
        pilotProtocolImportPayload(protocol, true),
        options,
      ),
    ),

  activatePilotRolloutAuthorization: async (
    expectedRevision: number,
    options?: ApiRequestOptions,
  ) =>
    unwrap(
      apiClient.post<
        ApiEnvelope<QuotePipelinePilotProtocol> | QuotePipelinePilotProtocol
      >(
        '/quotes/pipeline/pilot-protocol/rollout-authorization/activate',
        {
          expectedRevision,
          confirmation: 'AUTHORIZE_PIPELINE_SERVER_ROLLOUT',
        },
        options,
      ),
    ),

  revokePilotRolloutAuthorization: async (
    expectedRevision: number,
    options?: ApiRequestOptions,
  ) =>
    unwrap(
      apiClient.post<
        ApiEnvelope<QuotePipelinePilotProtocol> | QuotePipelinePilotProtocol
      >(
        '/quotes/pipeline/pilot-protocol/rollout-authorization/revoke',
        {
          expectedRevision,
          confirmation: 'REVOKE_PIPELINE_SERVER_ROLLOUT',
        },
        options,
      ),
    ),

  updatePilotPeriod: async (
    data: UpdateQuotePipelinePilotPeriodInput,
    options?: ApiRequestOptions,
  ) =>
    unwrap(
      apiClient.patch<
        ApiEnvelope<QuotePipelinePilotProtocol> | QuotePipelinePilotProtocol
      >('/quotes/pipeline/pilot-protocol/period', data, options),
    ),

  recordPilotDecision: async (
    data: RecordQuotePipelinePilotDecisionInput,
    options?: ApiRequestOptions,
  ) =>
    unwrap(
      apiClient.post<
        ApiEnvelope<QuotePipelinePilotProtocol> | QuotePipelinePilotProtocol
      >(
        '/quotes/pipeline/pilot-protocol/decisions',
        {
          expectedRevision: data.expectedRevision,
          decision: data.decision.toUpperCase(),
          decidedBy: data.decidedBy,
          assessment: {
            status: data.readiness.status.toUpperCase(),
            reasons: data.readiness.reasons,
            loadAttempts: data.readiness.sample.loadAttempts,
            writeAttempts: data.readiness.sample.writeAttempts,
          },
        },
        options,
      ),
    ),
};
