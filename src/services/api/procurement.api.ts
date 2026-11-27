import { apiClient, type ApiRequestOptions } from '@/services/apiClient';
import {
  PROCUREMENT_MIGRATION_CONFIRMATION,
  PROCUREMENT_ROLLOUT_AUTHORIZE_CONFIRMATION,
  PROCUREMENT_ROLLOUT_REVOKE_CONFIRMATION,
  PROCUREMENT_WRITE_AUTHORIZE_CONFIRMATION,
  PROCUREMENT_WRITE_REVOKE_CONFIRMATION,
  type ProcurementMigrationSource,
} from '@/domain/procurementMigration';

interface ApiEnvelope<T> {
  data: T;
}

export type ProcurementOrderStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'ORDERED'
  | 'PARTIALLY_RECEIVED'
  | 'RECEIVED'
  | 'CANCELLED';

export type SupplierInvoiceStatus =
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'PAID';

export type SupplierInvoiceMatchStatus =
  | 'MATCHED'
  | 'REVIEW_REQUIRED'
  | 'BLOCKED';

export interface ProcurementOrderLineRecord {
  id: string;
  inventoryItemId: string;
  quantity: string;
  receivedQuantity: string;
  requiredDate?: string | null;
  unitPrice: string;
  totalPrice: string;
  inventoryItem?: { id: string; sku?: string; name: string; unit: string };
}

export interface ProcurementOrderRecord {
  id: string;
  number: string;
  supplierId: string;
  projectId: string | null;
  projectName?: string | null;
  projectNumber?: string | null;
  parentOrderId?: string | null;
  status: ProcurementOrderStatus;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  costCenter?: string | null;
  orderDate?: string;
  expectedDate: string | null;
  totalAmount: string;
  currency: string;
  version: number;
  updatedAt: string;
  notes?: string | null;
  deliveryAddress?: string | null;
  requestedBy?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  lines: ProcurementOrderLineRecord[];
  dispatches?: ProcurementOrderDispatchRecord[];
  supplier?: {
    id: string; name: string; code: string; status?: 'ACTIVE' | 'INACTIVE' | 'BLOCKED';
    contactPerson?: string | null; email?: string | null; phone?: string | null;
    address?: string | null; paymentTerms?: string | null;
  };
}

export interface SupplierOrderConfirmationRecord {
  id: string;
  purchaseOrderId: string;
  dispatchId: string;
  confirmationNumber: string;
  status: 'CONFIRMED' | 'DEVIATION' | 'REJECTED';
  confirmedExpectedDate: string | null;
  confirmedTotalAmount: string;
  confirmedCurrency: string;
  notes: string | null;
  receivedAt: string;
  recordedBy: string;
  isCurrentRevision: boolean;
  appliesToCurrentOrder?: boolean;
  sourceDocument?: { id: string; fileName: string; sha256: string } | null;
  confirmedLines?: Array<{ orderLineId: string; quantity: number; unit: string; unitPrice: number; confirmedExpectedDate: string | null; deviations: string[] }> | null;
}

export interface SupplierOrderDocumentExtraction {
  schemaVersion: 1;
  kind: 'PURCHASE_ORDER' | 'SUPPLIER_ORDER_CONFIRMATION';
  format: 'PDF_TEXT' | 'OCR';
  documentNumber?: string;
  documentDate?: string;
  supplierName?: string;
  orderReferences: string[];
  expectedDate?: string;
  currency?: string;
  netAmount?: number;
  confidence: number;
  positions: Array<{ lineNumber: number; description: string; quantity: number; unit: string; unitPrice: number; netAmount: number; expectedDate?: string }>;
  reviewReasons: string[];
}
export interface SupplierOrderDocumentReview {
  itemId: string;
  sha256: string;
  extractionHash: string;
  bookingEnabled: boolean;
  schemaReady: boolean;
  extraction: SupplierOrderDocumentExtraction;
  proposal: null | {
    decision: 'REVIEW_REQUIRED' | 'READY_FOR_CONFIRMATION';
    orderId: string | null; orderNumber: string | null; expectedOrderVersion: number | null;
    dispatchId: string | null; dispatchOrderVersion: number | null;
    status: 'CONFIRMED' | 'DEVIATION'; reasons: string[]; deviations: string[];
    lines: Array<SupplierOrderDocumentExtraction['positions'][number] & { orderLineId: string | null; orderedQuantity: number | null; orderedUnitPrice: number | null; confirmedExpectedDate: string | null; deviations: string[] }>;
  };
}

export interface ProcurementOrderDispatchRecord {
  id: string;
  orderVersion: number;
  channel: 'EMAIL' | 'PORTAL' | 'HANDOVER' | 'OTHER';
  status: 'RECORDED' | 'QUEUED' | 'SENDING' | 'SENT' | 'FAILED';
  recipient: string;
  subject: string | null;
  note: string | null;
  snapshotHash: string;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string | null;
  lastError: string | null;
  providerMessageId: string | null;
  sentAt: string | null;
  sentBy: string;
  createdAt: string;
  updatedAt: string;
  confirmations: SupplierOrderConfirmationRecord[];
}

export interface GoodsReceiptRecord {
  id: string;
  number: string;
  purchaseOrderId: string;
  supplierDeliveryNoteNumber: string | null;
  receiptDate: string;
  receivedBy: string;
  status: 'PENDING' | 'COMPLETED' | 'REJECTED';
  lines: Array<{
    id: string;
    purchaseOrderLineId: string;
    receivedQuantity: string;
  }>;
}

export interface SupplierInvoiceRecord {
  openPriceClarifications?: number;
  id: string;
  number: string;
  invoiceNumber: string;
  purchaseOrderId: string | null;
  directProjectId?: string | null;
  directProject?: { id: string; number: string; name: string } | null;
  directAssignmentReason?: string | null;
  supplierId: string;
  invoiceDate: string;
  supplier?: { id: string; name: string; code: string } | null;
  dueDate: string;
  status: SupplierInvoiceStatus;
  matchStatus: SupplierInvoiceMatchStatus;
  netAmount: string;
  taxRate?: string;
  taxTreatment?: 'STANDARD' | 'REVERSE_CHARGE_13B';
  currency: string;
  version: number;
  approvedBy: string | null;
  approvedAt: string | null;
  paidBy: string | null;
  paidAt: string | null;
  hasBankAllocation?: boolean;
  originalDocument?: SupplierInvoiceOriginalRecord | null;
  orderAllocations?: Array<{ id: string; purchaseOrderId: string; allocatedNetAmount: string; createdAt: string }>;
  lines: Array<{
    id: string;
    purchaseOrderLineId: string;
    description: string;
    unit: string;
    quantity: string;
    unitPrice: string;
    priceDeviationPercent: string;
  }>;
}

export interface SupplierInvoiceOriginalRecord {
  id: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  sha256: string;
  createdAt: string;
  createdBy: string;
}

type DirectInvoiceProject = { id: string; name: string; number: string };
export type DirectInvoiceOptions = {
  suppliers: Array<{ id: string; name: string; code: string }>;
  projects: DirectInvoiceProject[];
};
export type DirectInvoiceInput = {
  supplierId: string; projectId: string; expectedSha256: string; assignmentReason: string;
  invoiceNumber: string; invoiceDate: string; dueDate: string; netAmount: string; currency: string; taxRate: string;
  taxTreatment: 'STANDARD' | 'REVERSE_CHARGE_13B'; taxEvidence?: string;
};
export type DirectInvoiceConfirmation = { projectId: string; netAmount: string; originalSha256: string };
export type DirectInvoiceProjectChange = {
  expectedVersion: number; previousProjectId: string; projectId: string; originalSha256: string; reason: string;
};
type DirectInvoiceProjectChangeResult = {
  invoiceId: string; invoiceVersion: number; invoiceStatus: 'PENDING_REVIEW'; directProject: DirectInvoiceProject; directAssignmentReason: string;
};

export interface DocumentInboxRecord {
  id: string;
  source: 'UPLOAD' | 'EMAIL' | 'API';
  status: 'RECEIVED' | 'PROCESSING' | 'REVIEW_REQUIRED' | 'LINKED' | 'REJECTED';
  fileName: string;
  mimeType: string;
  byteSize: number;
  sha256: string;
  senderEmail: string | null;
  emailSubject: string | null;
  documentType: string | null;
  extractionScore: number | null;
  linkedEntityType: string | null;
  linkedEntityId: string | null;
  createdBy: string;
  receivedAt: string;
  updatedAt: string;
}

export interface ReprocessDocumentInboxInput {
  expectedUpdatedAt: string;
  reason: string;
  confirmation: 'REPROCESS_DOCUMENT_INBOX_ITEM';
}

export interface DocumentInboxSearchInput { query?: string; status?: string; kind?: string; limit?: number; cursor?: string }
export interface DocumentInboxPage { items: DocumentInboxRecord[]; page: { total: number; limit: number; hasMore: boolean; nextCursor: string | null } }
function validateDocumentInboxPage(value: DocumentInboxPage, input: DocumentInboxSearchInput): DocumentInboxPage {
  const page = value?.page;
  if (!Array.isArray(value?.items) || !page || !Number.isSafeInteger(page.total) || page.total < value.items.length || !Number.isSafeInteger(page.limit) || page.limit < 1 || page.limit > 100
    || page.limit !== (input.limit ?? 50) || value.items.length > page.limit || typeof page.hasMore !== 'boolean'
    || (page.hasMore ? typeof page.nextCursor !== 'string' || !page.nextCursor || page.nextCursor.length > 1024 || page.nextCursor === input.cursor || value.items.length !== page.limit : page.nextCursor !== null)
    || (!input.cursor && !page.hasMore && page.total !== value.items.length)) throw new Error('document_inbox_page_invalid');
  const ids = new Set<string>();
  for (const item of value.items) {
    if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id) || typeof item.fileName !== 'string' || typeof item.mimeType !== 'string'
      || !['UPLOAD', 'EMAIL', 'API'].includes(item.source) || !['RECEIVED', 'PROCESSING', 'REVIEW_REQUIRED', 'LINKED', 'REJECTED'].includes(item.status)
      || !Number.isSafeInteger(item.byteSize) || item.byteSize < 0 || !/^[a-f0-9]{64}$/i.test(item.sha256)
      || !['senderEmail', 'emailSubject', 'documentType', 'linkedEntityType', 'linkedEntityId'].every(key => item[key as keyof DocumentInboxRecord] === null || typeof item[key as keyof DocumentInboxRecord] === 'string')
      || (item.extractionScore !== null && (typeof item.extractionScore !== 'number' || !Number.isFinite(item.extractionScore) || item.extractionScore < 0 || item.extractionScore > 1))
      || typeof item.createdBy !== 'string' || typeof item.receivedAt !== 'string' || typeof item.updatedAt !== 'string' || !Number.isFinite(Date.parse(item.receivedAt)) || !Number.isFinite(Date.parse(item.updatedAt)) || 'content' in item || 'rawMime' in item) throw new Error('document_inbox_page_invalid');
    ids.add(item.id);
  }
  return value;
}

export interface DocumentInboxEmailRecord {
  id: string;
  messageId: string;
  senderEmail: string | null;
  subject: string | null;
  receivedAt: string;
  status: 'PROCESSED' | 'REJECTED' | 'IGNORED';
  rawSha256: string;
  rawByteSize: number;
  rejectionReason: string | null;
  processedAt: string;
  attachmentCount: number;
}

export interface DeliveryNoteReview {
  itemId: string; sha256: string; extractionHash: string; bookingEnabled: boolean;
  allocationCandidates?: Array<{ orderId: string; number: string; version: number; supplierName: string;
    lines: Array<{ orderLineId: string; description: string; unit: string; openQuantity: number }> }>;
  multiOrderBookingEnabled?: boolean;
  multiOrderProposal?: { decision: 'REVIEW_REQUIRED' | 'READY_FOR_CONFIRMATION'; reasons: string[];
    expectedOrderVersions: Array<{ orderId: string; version: number }>;
    lines: Array<{ deliveryLineNumber: number; orderId: string; orderNumber: string; orderLineId: string | null;
      deliveredQuantity: number; remainingQuantity: number | null; issues: string[] }> } | null;
  extraction: { deliveryNoteNumber?: string; deliveryDate?: string; supplierName?: string; orderReferences: string[];
    positions: Array<{ lineNumber: number; description: string; deliveredQuantity: number; unit: string }> };
  proposal: { decision: 'REVIEW_REQUIRED' | 'READY_FOR_CONFIRMATION'; orderId: string | null; expectedOrderVersion: number | null;
    reasons: string[]; lines: Array<{ deliveryLineNumber: number; orderLineId: string | null; deliveredQuantity: number; remainingQuantity: number | null; issues: string[] }> };
}

export interface DocumentInboxInvoiceExtraction {
  id: string;
  fileName: string;
  status: DocumentInboxRecord['status'];
  extractionScore: number | null;
  eInvoiceValidation: {
    id: string;
    sequence: number;
    accepted: boolean;
    standard: string;
    documentSha256: string;
    reportXmlSha256: string;
    reportHtmlSha256: string;
    validatedAt: string;
    validatedBy: string;
    exitCode: number | null;
    policy: Record<string, string>;
  } | null;
  extraction: {
    format: 'UBL' | 'CII' | 'ZUGFERD' | 'PDF_TEXT' | 'OCR';
    invoiceNumber?: string;
    invoiceDate?: string;
    dueDate?: string;
    supplierName?: string;
    currency?: string;
    netAmount?: number;
    taxAmount?: number;
    grossAmount?: number;
    taxRate?: number;
    buyerReference?: string;
    projectReferences?: string[];
    orderReferences: string[];
    positions: Array<{ lineNumber: number; description: string; quantity?: number; unit?: string; unitPrice?: number; netAmount?: number;
      priceBasis?: { amount?: number; quantity?: number; unit?: string; reviewRequired: boolean } }>;
    missingFields: string[];
    confidence: number;
  };
}

export interface DocumentInboxMatchProposal {
  decision: 'LIKELY_MATCH' | 'LIKELY_MULTI_MATCH' | 'REVIEW_REQUIRED' | 'NO_SAFE_MATCH';
  recommendedOrderId: string | null;
  recommendedOrderNumber: string | null;
  score: number;
  projectMatches?: Array<{ reference: string; project: { id: string; number: string; name: string } | null; ambiguous: boolean }>;
  documentChecks: Array<{ code: string; severity: 'INFO' | 'REVIEW_REQUIRED' | 'BLOCKED'; message: string }>;
  orderAllocations: Array<{ orderId: string; orderNumber: string; allocatedNetAmount: number; lineCount: number }>;
  ancillaryCostSuggestions: Array<{
    invoiceLineNumber: number;
    description: string;
    costType: 'FREIGHT' | 'SETUP' | 'COATING' | 'MATERIAL_SURCHARGE';
    netAmount: number;
    recommendedMethod: 'DIRECT' | 'EQUAL_ORDERS' | 'PROPORTIONAL_NET';
    options: Array<{
      method: 'DIRECT' | 'EQUAL_ORDERS' | 'PROPORTIONAL_NET';
      allocations: Array<{ orderId: string; orderNumber: string; projectId: string | null; baseNetAmount: number; allocatedNetAmount: number; sharePercent: number }>;
    }>;
  }>;
  candidates: Array<{ orderId: string; orderNumber: string; orderVersion: number; supplierName: string; projectId: string | null; score: number; reasons: string[]; deliveryNoteNumbers: string[] }>;
  lineComparisons: Array<{
    invoiceLineNumber: number; description: string; status: 'MATCHED' | 'REVIEW_REQUIRED' | 'BLOCKED' | 'UNASSIGNED'; reason: string;
    orderId?: string; orderNumber?: string; orderLineId?: string; orderDescription?: string; orderedQuantity?: number; receivedQuantity?: number;
    alreadyInvoicedQuantity?: number; availableQuantity?: number; invoiceQuantity?: number;
    orderUnitPrice?: number; invoiceUnitPrice?: number; priceDeviationPercent?: number | null;
  }>;
}

export interface ProcurementOverviewRecord {
  purchaseOrders: ProcurementOrderRecord[];
  goodsReceipts: GoodsReceiptRecord[];
  supplierInvoices: SupplierInvoiceRecord[];
}
export type ProcurementRecentInvoicePrice = { state: 'ambiguous' } | {
  state: 'compared'; invoiceNumber: string; invoiceDate: string; previousUnitNet: string; currentUnitNet: string;
  original?: { invoiceId: string; fileName: string; mimeType: string; byteSize: number; sha256: string };
  previousQuantity: string; quantityDiffers: boolean; direction: 'increased' | 'decreased' | 'unchanged'; changePercent: number;
  netImpact?: string;
};
export type ProcurementPriceClarification = {
  id: string; lineId: string; status: 'OPEN' | 'RESOLVED'; note: string; actorName: string; updatedAt: string;
};
export interface ProcurementInvoiceReview {
  invoiceId: string; invoiceNumber: string; invoiceVersion: number; invoiceStatus: SupplierInvoiceStatus;
  savedMatchStatus: SupplierInvoiceMatchStatus; currentMatchStatus: SupplierInvoiceMatchStatus | null;
  invoiceCurrency: string; invoiceNetAmount: string; orderId: string | null; orderNumber: string | null; orderVersion: number | null; orderCurrency: string | null;
  directProject?: { id: string; number: string; name: string };
  directAssignmentReason?: string;
  originalSha256?: string | null;
  checkedAt: string; priceTolerancePercent: number | null; warnings: Array<'CURRENCY_MISMATCH' | 'DUPLICATE_INVOICE_POSITION'>;
  /** Already returned by the read-only review route; optional for older responses. */
  financialConsistency?: { lineNetAmount: number; ancillaryNetAmount: number; allocatedNetAmount: number; invoiceNetAmount: number; totalsMatch: boolean };
  priceHistory?: { lookbackDays: number; unavailable: boolean;
    impact?: { comparedPositions: number; extraNet: string; savingsNet: string } };
  priceClarificationsAvailable?: boolean;
  lines: Array<{
    id: string; purchaseOrderLineId: string; description: string; unit: string;
    orderedQuantity: number; receivedQuantity: number; otherInvoicedQuantity: number; availableQuantity: number; invoiceQuantity: number;
    orderUnitPrice: number; invoiceUnitPrice: number; priceDeviationPercent: number | null;
    effectiveUnitPrice?: number; baseNetAmount?: number; allowanceNetAmount?: number; chargeNetAmount?: number; netAmount?: number;
    adjustments?: Array<{ kind: 'ALLOWANCE' | 'CHARGE'; amount: number; reason?: string }>;
    recentPrice?: ProcurementRecentInvoicePrice;
    priceClarification?: ProcurementPriceClarification;
    exceedsReceivedQuantity: boolean; priceOutsideTolerance: boolean | null; currentMatchStatus: SupplierInvoiceMatchStatus | null;
  }>;
}

export interface ProcurementSupplierInvoiceHistory {
  entries: Array<{
    id: string;
    action: 'SUPPLIER_INVOICE_CREATED' | 'SUPPLIER_INVOICE_ORIGINAL_STORED' | 'SUPPLIER_INVOICE_DIRECT_PROJECT_CHANGED'
      | 'SUPPLIER_INVOICE_APPROVED' | 'SUPPLIER_INVOICE_REJECTED' | 'SUPPLIER_INVOICE_PAID' | 'SUPPLIER_INVOICE_PRICE_CLARIFICATION';
    actorId: string;
    actorRole: string;
    occurredAt: string;
    fromStatus: SupplierInvoiceStatus | null;
    toStatus: SupplierInvoiceStatus | null;
    previousVersion: number | null;
    version: number | null;
    savedMatchStatus: SupplierInvoiceMatchStatus | null;
    currentMatchStatus: SupplierInvoiceMatchStatus | null;
    reason: string | null;
    orderVersion: number | null;
    priceDeviationOverride: boolean | null;
    priceClarificationStatus?: string | null;
    position?: string | null;
    actorName?: string | null;
    originalFileName?: string | null;
    originalMimeType?: string | null;
    originalByteSize?: number | null;
    originalSha256?: string | null;
    previousProject?: DirectInvoiceProject | null;
    project?: DirectInvoiceProject | null;
  }>;
  nextCursor: string | null;
}

export interface ProcurementMigrationPreview {
  schemaVersion: 1;
  sourceHash: string;
  hashAlgorithm: 'sha256';
  canonicalization: 'bauplan-procurement-import-v1';
  importable: boolean;
  target: {
    empty: boolean;
    purchaseOrders: number;
    goodsReceipts: number;
    supplierInvoices: number;
    importedAt: string | null;
  };
  source: {
    purchaseOrders: number;
    goodsReceipts: number;
    supplierInvoices: number;
  };
  missingProjectIds: string[];
}

export interface ProcurementImportReceiptRecord {
  id: string;
  organizationId: string;
  schemaVersion: number;
  sourceHash: string;
  purchaseOrderCount: number;
  goodsReceiptCount: number;
  supplierInvoiceCount: number;
  importedBy: string;
  importedAt: string;
  sourceExportedAt: string | null;
  rolloutRevision: number;
  rolloutAuthorizedAt: string | null;
  rolloutAuthorizedBy: string | null;
  rolloutRevokedAt: string | null;
  rolloutRevokedBy: string | null;
  writeRevision: number;
  writeAuthorizedAt: string | null;
  writeAuthorizedBy: string | null;
  writeRevokedAt: string | null;
  writeRevokedBy: string | null;
}

export interface ProcurementMigrationIdentityCheck {
  expected: number;
  found: number;
  missingLocalIds: string[];
  unexpectedLocalIds: string[];
}

export interface ProcurementMigrationVerification {
  status: 'verified' | 'not_imported' | 'source_hash_mismatch' | 'record_mismatch';
  verified: boolean;
  sourceHash: string;
  sourceHashMatches: boolean;
  receiptCountsMatch: boolean;
  checks: {
    purchaseOrders: ProcurementMigrationIdentityCheck;
    goodsReceipts: ProcurementMigrationIdentityCheck;
    supplierInvoices: ProcurementMigrationIdentityCheck;
  };
  receipt: ProcurementImportReceiptRecord | null;
  rollout: {
    active: boolean;
    revision: number;
    authorizedAt: string | null;
    revokedAt: string | null;
  } | null;
}

export interface ProcurementRolloutStatus {
  imported: boolean;
  active: boolean;
  revision: number;
  authorizedAt: string | null;
  revokedAt: string | null;
  sourceExportedAt: string | null;
  writeAccess: {
    active: boolean;
    revision: number;
    authorizedAt: string | null;
    revokedAt: string | null;
  } | null;
  counts: {
    purchaseOrders: number;
    goodsReceipts: number;
    supplierInvoices: number;
  };
}

export interface ProcurementOrderOptions {
  suppliers: Array<{ id: string; name: string; code: string }>;
  inventoryItems: Array<{ id: string; sku: string; name: string; unit: string; unitPrice: string }>;
  projects: Array<{ id: string; number: string; name: string; deliveryAddress?: string | null }>;
}

export interface CreateProcurementSupplierInput {
  name: string; code: string; contactPerson?: string; email?: string;
  phone?: string; address?: string; paymentTerms?: string;
}
export type BusinessPartnerRole = 'CUSTOMER' | 'SUPPLIER';
export interface CreateBusinessPartnerInput {
  number: string; legalName: string; displayName?: string; roles: BusinessPartnerRole[];
  vatId?: string; taxNumber?: string; email?: string; phone?: string; website?: string;
  eInvoiceAddress?: string; eInvoiceAddressScheme?: string; leitwegId?: string;
  paymentTermsDays?: number; paymentTermsText?: string;
  address?: { type?: 'REGISTERED' | 'BILLING' | 'DELIVERY' | 'OTHER'; label?: string; street: string; additionalLine?: string; postalCode: string; city: string; region?: string; countryCode?: string; isDefault?: boolean };
  addresses?: Array<{ type: 'REGISTERED' | 'BILLING' | 'DELIVERY' | 'OTHER'; label?: string; street: string; additionalLine?: string; postalCode: string; city: string; region?: string; countryCode?: string; isDefault?: boolean }>;
  contact?: { firstName?: string; lastName: string; role?: string; email?: string; phone?: string; isPrimary?: boolean };
}
export interface BusinessPartnerRecord {
  id: string; number: string; legalName: string; displayName: string | null; roles: BusinessPartnerRole[];
  status: 'ACTIVE' | 'BLOCKED' | 'NEEDS_REVIEW' | 'ARCHIVED'; vatId: string | null; taxNumber: string | null;
  email: string | null; phone: string | null; website: string | null; eInvoiceAddress: string | null;
  eInvoiceAddressScheme: string | null; leitwegId: string | null; paymentTermsDays: number | null;
  paymentTermsText: string | null; version: number; createdAt: string; updatedAt: string;
  addresses: Array<{ id: string; type: 'REGISTERED' | 'BILLING' | 'DELIVERY' | 'OTHER'; label: string | null; street: string; additionalLine: string | null; postalCode: string; city: string; region: string | null; countryCode: string; isDefault: boolean }>;
  contacts: Array<{ id: string; firstName: string | null; lastName: string; role: string | null; email: string | null; phone: string | null; isPrimary: boolean }>;
}
export interface BusinessPartnerOption {
  id: string; number: string; legalName: string; displayName: string | null;
  email: string | null; phone: string | null; paymentTermsDays: number | null; paymentTermsText: string | null;
  addresses: Array<{ type: 'REGISTERED' | 'BILLING' | 'DELIVERY' | 'OTHER'; street: string; additionalLine: string | null; postalCode: string; city: string; region: string | null; countryCode: string; isDefault: boolean }>;
  contacts: Array<{ firstName: string | null; lastName: string; email: string | null; phone: string | null; isPrimary: boolean }>;
}
export interface UpdateBusinessPartnerInput extends CreateBusinessPartnerInput {
  expectedVersion: number;
  confirmation: 'UPDATE_BUSINESS_PARTNER';
}
export interface ProcurementSupplierRecord {
  updatedAt: string;
  id: string; name: string; code: string; status: 'ACTIVE' | 'INACTIVE' | 'BLOCKED';
  contactPerson: string | null; email: string | null; phone: string | null;
  address: string | null; paymentTerms: string | null;
}
export interface CreateProcurementInventoryItemInput {
  sku: string; name: string; category: string; unit: string; unitPrice: number; supplierId?: string;
}
export interface ProcurementInventoryItemRecord {
  updatedAt: string;
  id: string; sku: string; name: string; category: string; unit: string; unitPrice: string; supplierId: string | null;
}
export interface ProcurementMasterData {
  businessPartners: BusinessPartnerRecord[];
  suppliers: ProcurementSupplierRecord[];
  inventoryItems: ProcurementInventoryItemRecord[];
}
export interface ProcurementMasterDataHistory {
  entries: Array<{
    id: string; action: 'SUPPLIER_CREATED' | 'SUPPLIER_STATUS_CHANGED' | 'INVENTORY_ITEM_CREATED' | 'INVENTORY_PRICE_CHANGED';
    actorId: string; actorRole: string; occurredAt: string;
    fromValue: string | null; toValue: string | null; reason: string | null;
  }>;
  nextCursor: string | null;
}
export interface ChangeProcurementSupplierStatusInput {
  status: ProcurementSupplierRecord['status'];
  expectedUpdatedAt: string;
  reason: string;
  confirmation: 'CHANGE_SUPPLIER_STATUS';
}
export interface ChangeProcurementInventoryPriceInput {
  unitPrice: number;
  expectedUpdatedAt: string;
  reason: string;
  confirmation: 'CHANGE_INVENTORY_PRICE';
}

export interface CreateProcurementOrderInput {
  supplierId: string;
  projectId?: string;
  expectedDate?: string;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  costCenter?: string;
  currency?: string;
  notes?: string;
  deliveryAddress?: string;
  sourceDocument?: { itemId: string; expectedSha256: string; expectedExtractionHash: string; confirmation: 'IMPORT_PURCHASE_ORDER_DOCUMENT' };
  lines: Array<{
    inventoryItemId: string;
    quantity: number;
    unitPrice: number;
    requiredDate?: string;
    notes?: string;
  }>;
}

export interface CreateGoodsReceiptInput {
  expectedVersion: number;
  supplierDeliveryNoteNumber?: string;
  receiptDate?: string;
  notes?: string;
  lines: Array<{ purchaseOrderLineId: string; quantity: number }>;
}

export interface CreateSupplierInvoiceInput {
  purchaseOrderId: string;
  expectedOrderVersion: number;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  currency?: string;
  lines: Array<{
    purchaseOrderLineId: string;
    quantity: number;
    unitPrice: number;
  }>;
}

export interface RejectSupplierInvoiceInput {
  expectedVersion: number;
  reason: string;
  confirmation: 'REJECT_SUPPLIER_INVOICE';
}

export interface RejectProcurementOrderInput {
  expectedVersion: number;
  reason: string;
  confirmation: 'REJECT_PURCHASE_ORDER';
}

export interface CancelProcurementOrderInput {
  expectedVersion: number;
  reason: string;
  confirmation: 'CANCEL_PURCHASE_ORDER';
}

export interface RescheduleProcurementOrderInput {
  expectedVersion: number;
  expectedDate: string | null;
  reason: string;
  confirmation: 'CHANGE_ORDER_EXPECTED_DATE';
}

export interface AmendProcurementOrderInput {
  expectedVersion: number;
  reason: string;
  confirmation: 'AMEND_PURCHASE_ORDER';
  lines: Array<{ purchaseOrderLineId: string; quantity: number; unitPrice: number }>;
}

export interface CreateProcurementFollowUpOrderInput {
  expectedVersion: number;
  reason: string;
  confirmation: 'CREATE_FOLLOW_UP_ORDER';
  expectedDate?: string;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  notes?: string;
  lines: Array<{ inventoryItemId: string; quantity: number; unitPrice: number; requiredDate?: string; notes?: string }>;
}

export interface RecordPurchaseOrderDispatchInput {
  expectedOrderVersion: number;
  channel: ProcurementOrderDispatchRecord['channel'];
  recipient: string;
  note?: string;
  orientation: 'portrait' | 'landscape';
  confirmation: 'RECORD_ORDER_DISPATCH';
}

export interface QueuePurchaseOrderEmailInput {
  expectedOrderVersion: number;
  idempotencyKey: string;
  recipient: string;
  subject?: string;
  note?: string;
  orientation: 'portrait' | 'landscape';
  confirmation: 'QUEUE_ORDER_EMAIL';
}

export interface RecordSupplierOrderConfirmationInput {
  expectedOrderVersion: number;
  confirmationNumber: string;
  accepted: boolean;
  confirmedExpectedDate: string | null;
  confirmedTotalAmount: number;
  confirmedCurrency: string;
  notes?: string;
  confirmation: 'RECORD_SUPPLIER_CONFIRMATION';
}

export interface ProcurementPurchaseOrderHistory {
  entries: Array<{
    id: string;
    action: 'ORDER_CREATED' | 'ORDER_APPROVED' | 'ORDER_REJECTED' | 'ORDER_CANCELLED' | 'ORDER_EXPECTED_DATE_CHANGED' | 'ORDER_COMMERCIAL_AMENDED' | 'ORDER_FOLLOW_UP_CREATED' | 'ORDER_DISPATCHED' | 'ORDER_EMAIL_QUEUED' | 'ORDER_EMAIL_SENT' | 'ORDER_EMAIL_FAILED' | 'SUPPLIER_ORDER_CONFIRMATION_RECORDED';
    actorId: string;
    actorRole: string;
    occurredAt: string;
    fromStatus: ProcurementOrderStatus | null;
    toStatus: ProcurementOrderStatus | null;
    previousVersion: number | null;
    version: number | null;
    reason: string | null;
    previousExpectedDate: string | null;
    expectedDate: string | null;
    previousTotalAmount: string | null;
    totalAmount: string | null;
    lineChanges: Array<{
      purchaseOrderLineId: string | null;
      inventoryItemId: string | null;
      sku: string | null;
      itemName: string | null;
      previousQuantity: string | null;
      quantity: string | null;
      previousUnitPrice: string | null;
      unitPrice: string | null;
      previousTotalPrice: string | null;
      totalPrice: string | null;
    }>;
    parentOrderId: string | null;
    parentOrderNumber: string | null;
    followUpOrderId: string | null;
    followUpOrderNumber: string | null;
    dispatchId: string | null;
    dispatchChannel: string | null;
    recipient: string | null;
    snapshotHash: string | null;
    orderVersion: number | null;
    confirmationId: string | null;
    confirmationNumber: string | null;
    confirmationStatus: string | null;
    isCurrentRevision: boolean | null;
    deliveryStatus: string | null;
    deliveryAttempt: number | null;
    deliveryError: string | null;
    providerMessageId: string | null;
  }>;
  nextCursor: string | null;
}

const noRetry: ApiRequestOptions = { retries: 0 };

export const procurementApi = {
  async getOrderHistory(id: string, cursor?: string) {
    const suffix = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    const response = await apiClient.get<ApiEnvelope<ProcurementPurchaseOrderHistory>>(`/procurement/orders/${encodeURIComponent(id)}/history${suffix}`, noRetry);
    return response.data;
  },
  async getSupplierInvoiceHistory(id: string, cursor?: string) {
    const suffix = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    const response = await apiClient.get<ApiEnvelope<ProcurementSupplierInvoiceHistory>>(`/procurement/supplier-invoices/${encodeURIComponent(id)}/history${suffix}`, noRetry);
    return response.data;
  },
  async getInvoiceReview(id: string) {
    const response = await apiClient.get<ApiEnvelope<ProcurementInvoiceReview>>(`/procurement/supplier-invoices/${encodeURIComponent(id)}/review`, noRetry);
    return response.data;
  },
  async recordPriceClarification(id: string, lineId: string, input: {
    expectedVersion: number; expectedClarificationId: string | null; status: ProcurementPriceClarification['status']; note: string;
  }) {
    const response = await apiClient.post<ApiEnvelope<ProcurementPriceClarification>>(
      `/procurement/supplier-invoices/${encodeURIComponent(id)}/price-clarifications/${encodeURIComponent(lineId)}`, input, noRetry);
    return response.data;
  },
  async getMasterDataHistory(kind: 'supplier' | 'item', id: string, cursor?: string) {
    const suffix = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    const response = await apiClient.get<ApiEnvelope<ProcurementMasterDataHistory>>(`/procurement/master-data/${kind}/${encodeURIComponent(id)}/history${suffix}`, noRetry);
    return response.data;
  },
  async changeInventoryPrice(id: string, input: ChangeProcurementInventoryPriceInput) {
    const response = await apiClient.post<ApiEnvelope<ProcurementInventoryItemRecord>>(`/procurement/inventory-items/${encodeURIComponent(id)}/price`, input, noRetry);
    return response.data;
  },
  async changeSupplierStatus(id: string, input: ChangeProcurementSupplierStatusInput) {
    const response = await apiClient.post<ApiEnvelope<ProcurementSupplierRecord>>(`/procurement/suppliers/${encodeURIComponent(id)}/status`, input, noRetry);
    return response.data;
  },
  async getMasterData(options?: ApiRequestOptions) {
    const response = await apiClient.get<ApiEnvelope<ProcurementMasterData>>('/procurement/master-data', options);
    return response.data;
  },
  async getBusinessPartnerOptions(role: BusinessPartnerRole = 'CUSTOMER', options?: ApiRequestOptions) {
    const response = await apiClient.get<ApiEnvelope<BusinessPartnerOption[]>>(`/procurement/business-partners/options?role=${encodeURIComponent(role)}`, options);
    return response.data;
  },
  async createSupplier(input: CreateProcurementSupplierInput) {
    const response = await apiClient.post<ApiEnvelope<ProcurementSupplierRecord>>('/procurement/suppliers', input, noRetry);
    return response.data;
  },
  async createBusinessPartner(input: CreateBusinessPartnerInput) {
    const response = await apiClient.post<ApiEnvelope<BusinessPartnerRecord>>('/procurement/business-partners', input, noRetry);
    return response.data;
  },
  async updateBusinessPartner(id: string, input: UpdateBusinessPartnerInput) {
    const response = await apiClient.put<ApiEnvelope<BusinessPartnerRecord>>(`/procurement/business-partners/${encodeURIComponent(id)}`, input, noRetry);
    return response.data;
  },
  async createInventoryItem(input: CreateProcurementInventoryItemInput) {
    const response = await apiClient.post<ApiEnvelope<ProcurementInventoryItemRecord>>('/procurement/inventory-items', input, noRetry);
    return response.data;
  },
  async getOrderOptions(options?: ApiRequestOptions) {
    const response = await apiClient.get<ApiEnvelope<ProcurementOrderOptions>>('/procurement/order-options', options);
    return response.data;
  },

  async getMigrationRolloutStatus(options?: ApiRequestOptions) {
    const response = await apiClient.get<ApiEnvelope<ProcurementRolloutStatus>>(
      '/procurement/migration-rollout/status',
      options,
    );
    return response.data;
  },

  async previewMigration(source: ProcurementMigrationSource) {
    const response = await apiClient.post<ApiEnvelope<ProcurementMigrationPreview>>(
      '/procurement/migration-preview',
      { source },
      noRetry,
    );
    return response.data;
  },

  async importMigration(source: ProcurementMigrationSource, sourceHash: string) {
    const response = await apiClient.post<ApiEnvelope<ProcurementImportReceiptRecord>>(
      '/procurement/migration-import',
      { source, sourceHash, confirmation: PROCUREMENT_MIGRATION_CONFIRMATION },
      noRetry,
    );
    return response.data;
  },

  async verifyMigration(source: ProcurementMigrationSource) {
    const response = await apiClient.post<ApiEnvelope<ProcurementMigrationVerification>>(
      '/procurement/migration-verification',
      { source },
      noRetry,
    );
    return response.data;
  },

  async authorizeMigrationRollout(
    source: ProcurementMigrationSource,
    expectedRevision: number,
  ) {
    const response = await apiClient.post<ApiEnvelope<ProcurementImportReceiptRecord>>(
      '/procurement/migration-rollout/authorize',
      {
        source,
        expectedRevision,
        confirmation: PROCUREMENT_ROLLOUT_AUTHORIZE_CONFIRMATION,
      },
      noRetry,
    );
    return response.data;
  },

  async revokeMigrationRollout(expectedRevision: number) {
    const response = await apiClient.post<ApiEnvelope<ProcurementImportReceiptRecord>>(
      '/procurement/migration-rollout/revoke',
      {
        expectedRevision,
        confirmation: PROCUREMENT_ROLLOUT_REVOKE_CONFIRMATION,
      },
      noRetry,
    );
    return response.data;
  },

  async authorizeServerWrites(
    source: ProcurementMigrationSource,
    expectedRevision: number,
  ) {
    const response = await apiClient.post<ApiEnvelope<ProcurementImportReceiptRecord>>(
      '/procurement/migration-rollout/write-access/authorize',
      {
        source,
        expectedRevision,
        confirmation: PROCUREMENT_WRITE_AUTHORIZE_CONFIRMATION,
      },
      noRetry,
    );
    return response.data;
  },

  async revokeServerWrites(expectedRevision: number) {
    const response = await apiClient.post<ApiEnvelope<ProcurementImportReceiptRecord>>(
      '/procurement/migration-rollout/write-access/revoke',
      {
        expectedRevision,
        confirmation: PROCUREMENT_WRITE_REVOKE_CONFIRMATION,
      },
      noRetry,
    );
    return response.data;
  },

  async getOverview(options?: ApiRequestOptions) {
    const response = await apiClient.get<ApiEnvelope<ProcurementOverviewRecord>>(
      '/procurement/overview',
      options,
    );
    return response.data;
  },

  async createOrder(input: CreateProcurementOrderInput) {
    const response = await apiClient.post<ApiEnvelope<ProcurementOrderRecord>>(
      '/procurement/orders',
      input,
      noRetry,
    );
    return response.data;
  },

  async approveOrder(id: string, expectedVersion: number) {
    const response = await apiClient.post<ApiEnvelope<ProcurementOrderRecord>>(
      `/procurement/orders/${encodeURIComponent(id)}/approve`,
      { expectedVersion },
      noRetry,
    );
    return response.data;
  },

  async rejectOrder(id: string, input: RejectProcurementOrderInput) {
    const response = await apiClient.post<ApiEnvelope<ProcurementOrderRecord>>(
      `/procurement/orders/${encodeURIComponent(id)}/reject`,
      input,
      noRetry,
    );
    return response.data;
  },

  async cancelOrder(id: string, input: CancelProcurementOrderInput) {
    const response = await apiClient.post<ApiEnvelope<ProcurementOrderRecord>>(
      `/procurement/orders/${encodeURIComponent(id)}/cancel`,
      input,
      noRetry,
    );
    return response.data;
  },

  async rescheduleOrder(id: string, input: RescheduleProcurementOrderInput) {
    const response = await apiClient.post<ApiEnvelope<ProcurementOrderRecord>>(
      `/procurement/orders/${encodeURIComponent(id)}/expected-date`,
      input,
      noRetry,
    );
    return response.data;
  },

  async amendOrder(id: string, input: AmendProcurementOrderInput) {
    const response = await apiClient.post<ApiEnvelope<ProcurementOrderRecord>>(
      `/procurement/orders/${encodeURIComponent(id)}/commercial-amendment`,
      input,
      noRetry,
    );
    return response.data;
  },

  async createFollowUpOrder(id: string, input: CreateProcurementFollowUpOrderInput) {
    const response = await apiClient.post<ApiEnvelope<ProcurementOrderRecord>>(
      `/procurement/orders/${encodeURIComponent(id)}/follow-ups`,
      input,
      noRetry,
    );
    return response.data;
  },

  async recordOrderDispatch(id: string, input: RecordPurchaseOrderDispatchInput) {
    const response = await apiClient.post<ApiEnvelope<ProcurementOrderDispatchRecord>>(
      `/procurement/orders/${encodeURIComponent(id)}/dispatches`,
      input,
      noRetry,
    );
    return response.data;
  },

  async queueOrderEmail(id: string, input: QueuePurchaseOrderEmailInput) {
    const response = await apiClient.post<ApiEnvelope<ProcurementOrderDispatchRecord>>(
      `/procurement/orders/${encodeURIComponent(id)}/email-dispatches`, input, noRetry,
    );
    return response.data;
  },

  async recordSupplierOrderConfirmation(id: string, dispatchId: string, input: RecordSupplierOrderConfirmationInput) {
    const response = await apiClient.post<ApiEnvelope<SupplierOrderConfirmationRecord>>(
      `/procurement/orders/${encodeURIComponent(id)}/dispatches/${encodeURIComponent(dispatchId)}/confirmations`,
      input,
      noRetry,
    );
    return response.data;
  },

  async recordGoodsReceipt(id: string, input: CreateGoodsReceiptInput) {
    const response = await apiClient.post<ApiEnvelope<GoodsReceiptRecord>>(
      `/procurement/orders/${encodeURIComponent(id)}/goods-receipts`,
      input,
      noRetry,
    );
    return response.data;
  },

  async createSupplierInvoice(input: CreateSupplierInvoiceInput) {
    const response = await apiClient.post<ApiEnvelope<SupplierInvoiceRecord>>(
      '/procurement/supplier-invoices',
      input,
      noRetry,
    );
    return response.data;
  },

  async getDocumentInbox() {
    const response = await apiClient.get<ApiEnvelope<DocumentInboxRecord[]>>(
      '/procurement/document-inbox',
      noRetry,
    );
    return response.data;
  },

  async getDocumentInboxPage(input: DocumentInboxSearchInput = {}, options?: ApiRequestOptions): Promise<DocumentInboxPage> {
    const response = await apiClient.get<ApiEnvelope<DocumentInboxPage>>('/procurement/document-inbox/search', { ...options, retries: 0, params: { ...input } });
    return validateDocumentInboxPage(response.data, input);
  },

  async getDocumentInboxEmails(options?: ApiRequestOptions) {
    const response = await apiClient.get<ApiEnvelope<DocumentInboxEmailRecord[]>>(
      '/procurement/document-inbox/emails',
      { ...options, retries: 0 },
    );
    return response.data;
  },

  async downloadDocumentInboxOriginal(id: string) {
    const response = await apiClient.request<ArrayBuffer | Blob>(
      `/procurement/document-inbox/${encodeURIComponent(id)}/original`, { method: 'GET', retries: 0, timeout: 30_000 },
    );
    return response instanceof Blob ? response : new Blob([response]);
  },

  async downloadDocumentInboxEmailOriginal(id: string) {
    const response = await apiClient.request<ArrayBuffer | Blob>(
      `/procurement/document-inbox/emails/${encodeURIComponent(id)}/original`,
      { method: 'GET', retries: 0, timeout: 30_000 },
    );
    return response instanceof Blob
      ? response
      : new Blob([response], { type: 'message/rfc822' });
  },

  async getDocumentInboxExtraction(id: string) {
    const response = await apiClient.get<ApiEnvelope<DocumentInboxInvoiceExtraction>>(
      `/procurement/document-inbox/${encodeURIComponent(id)}/extraction`,
      noRetry,
    );
    return response.data;
  },

  async getDeliveryNoteReview(id: string) {
    const response = await apiClient.get<ApiEnvelope<DeliveryNoteReview>>(
      `/procurement/document-inbox/${encodeURIComponent(id)}/delivery-note-review`,
      { retries: 0, timeout: 60_000 },
    );
    return response.data;
  },

  async getOrderDocumentReview(id: string) {
    const response = await apiClient.get<ApiEnvelope<SupplierOrderDocumentReview>>(
      `/procurement/document-inbox/${encodeURIComponent(id)}/order-document-review`, { retries: 0, timeout: 60_000 },
    );
    return response.data;
  },

  async importSupplierConfirmation(id: string, input: {
    orderId: string; dispatchId: string; expectedOrderVersion: number; expectedSha256: string; expectedExtractionHash: string;
    confirmation: 'IMPORT_SUPPLIER_CONFIRMATION_DOCUMENT';
  }) {
    const response = await apiClient.post<ApiEnvelope<SupplierOrderConfirmationRecord>>(
      `/procurement/document-inbox/${encodeURIComponent(id)}/convert-to-supplier-confirmation`, input, { retries: 0, timeout: 60_000 },
    );
    return response.data;
  },

  async bookDeliveryNoteReceipt(id: string, input: {
    orderId: string; expectedOrderVersion: number; expectedSha256: string; expectedExtractionHash: string;
    confirmation: 'CONFIRM_DELIVERY_NOTE_GOODS_RECEIPT';
  }) {
    const response = await apiClient.post<ApiEnvelope<GoodsReceiptRecord>>(
      `/procurement/document-inbox/${encodeURIComponent(id)}/convert-to-goods-receipt`, input,
      { retries: 0, timeout: 60_000 },
    );
    return response.data;
  },

  async reviewDeliveryNoteAllocation(id: string, input: {
    expectedSha256: string; expectedExtractionHash: string;
    assignments: Array<{ deliveryLineNumber: number; orderId: string; orderLineId: string }>;
  }) {
    const response = await apiClient.post<ApiEnvelope<DeliveryNoteReview>>(
      `/procurement/document-inbox/${encodeURIComponent(id)}/delivery-note-review`, input, { retries: 0, timeout: 60_000 },
    );
    return response.data;
  },

  async bookDeliveryNoteBatch(id: string, input: {
    expectedSha256: string; expectedExtractionHash: string;
    expectedOrderVersions: Array<{ orderId: string; version: number }>;
    assignments: Array<{ deliveryLineNumber: number; orderId: string; orderLineId: string }>;
    confirmation: 'CONFIRM_MULTI_ORDER_GOODS_RECEIPT';
  }) {
    const response = await apiClient.post<ApiEnvelope<{ id: string; receipts: GoodsReceiptRecord[] }>>(
      `/procurement/document-inbox/${encodeURIComponent(id)}/convert-to-goods-receipt-batch`, input,
      { retries: 0, timeout: 60_000 },
    );
    return response.data;
  },

  async getDocumentInboxMatchProposal(id: string) {
    const response = await apiClient.get<ApiEnvelope<DocumentInboxMatchProposal>>(
      `/procurement/document-inbox/${encodeURIComponent(id)}/match-proposal`,
      noRetry,
    );
    return response.data;
  },

  async downloadEInvoiceValidationReport(itemId: string, validationId: string, format: 'xml' | 'html') {
    const response = await apiClient.request<ArrayBuffer | Blob>(
      `/procurement/document-inbox/${encodeURIComponent(itemId)}/einvoice-validation/${encodeURIComponent(validationId)}/report/${format}`,
      { method: 'GET', retries: 0, timeout: 30_000 },
    );
    return response instanceof Blob
      ? response
      : new Blob([response], { type: format === 'xml' ? 'application/xml' : 'text/html' });
  },

  async reprocessDocumentInbox(id: string, input: ReprocessDocumentInboxInput) {
    const response = await apiClient.post<ApiEnvelope<DocumentInboxRecord>>(
      `/procurement/document-inbox/${encodeURIComponent(id)}/reprocess`,
      input,
      noRetry,
    );
    return response.data;
  },

  async convertDocumentInboxToSupplierInvoice(id: string, input: {
    expectedOrderVersions: Array<{ orderId: string; version: number }>;
    ancillaryCostSelections?: Array<{
      invoiceLineNumber: number;
      allocationMethod: 'DIRECT' | 'EQUAL_ORDERS' | 'PROPORTIONAL_NET';
    }>;
    ancillaryCostConfirmation?: 'CONFIRM_ANCILLARY_COST_ALLOCATIONS';
    taxTreatment: 'STANDARD' | 'REVERSE_CHARGE_13B';
    taxEvidence?: string;
    reverseChargeConfirmation?: 'CONFIRM_REVERSE_CHARGE_13B';
    projectReview?: { reason: string; conflictingProjectIds: string[] };
    confirmation: 'CREATE_SUPPLIER_INVOICE_FROM_INBOX';
  }) {
    const response = await apiClient.post<ApiEnvelope<SupplierInvoiceRecord>>(
      `/procurement/document-inbox/${encodeURIComponent(id)}/convert-to-supplier-invoice`,
      input,
      noRetry,
    );
    return response.data;
  },

  async uploadDocumentInbox(file: File) {
    const extension = file.name.toLowerCase().split('.').pop();
    const fallbackMime = extension === 'pdf' ? 'application/pdf'
      : extension === 'xml' ? 'application/xml'
        : extension === 'step' || extension === 'stp' ? 'model/step'
        : extension === 'png' ? 'image/png'
          : extension === 'jpg' || extension === 'jpeg' ? 'image/jpeg'
            : extension === 'tif' || extension === 'tiff' ? 'image/tiff'
              : 'application/octet-stream';
    const response = await apiClient.request<ApiEnvelope<DocumentInboxRecord>>(
      '/procurement/document-inbox',
      {
        method: 'POST', body: file, retries: 0, timeout: 60_000,
        headers: {
          'Content-Type': file.type || fallbackMime,
          'X-File-Name': encodeURIComponent(file.name),
        },
      },
    );
    return response.data;
  },

  async downloadSupplierInvoiceOriginal(id: string) {
    return apiClient.request<Blob>(
      `/procurement/supplier-invoices/${encodeURIComponent(id)}/original`,
      { method: 'GET', retries: 0, timeout: 30_000, responseType: 'blob' },
    );
  },

  async uploadSupplierInvoiceOriginal(id: string, file: File) {
    const extension = file.name.toLowerCase().split('.').pop();
    const fallbackMime = extension === 'pdf' ? 'application/pdf'
      : extension === 'xml' ? 'application/xml'
        : extension === 'png' ? 'image/png'
          : extension === 'jpg' || extension === 'jpeg' ? 'image/jpeg'
            : extension === 'tif' || extension === 'tiff' ? 'image/tiff'
              : 'application/octet-stream';
    const response = await apiClient.request<ApiEnvelope<SupplierInvoiceOriginalRecord>>(
      `/procurement/supplier-invoices/${encodeURIComponent(id)}/original`,
      {
        method: 'PUT', body: file, retries: 0, timeout: 60_000,
        headers: {
        'Content-Type': file.type || fallbackMime,
          'X-File-Name': encodeURIComponent(file.name),
        },
      },
    );
    return response.data;
  },

  async getDirectInvoiceOptions(options?: ApiRequestOptions) {
    const response = await apiClient.get<ApiEnvelope<DirectInvoiceOptions>>('/procurement/direct-invoice-options', { ...options, retries: 0 });
    const data = response?.data;
    if (!data || !Array.isArray(data.suppliers) || !Array.isArray(data.projects)) throw new Error('direct_invoice_options_invalid');
    return data;
  },

  async createDirectInvoice(documentId: string, input: DirectInvoiceInput) {
    const response = await apiClient.post<ApiEnvelope<SupplierInvoiceRecord>>(
      `/procurement/document-inbox/${encodeURIComponent(documentId)}/convert-to-direct-invoice`,
      { ...input, confirmation: 'CONFIRM_INVOICE_WITHOUT_ORDER' }, noRetry,
    );
    if (!response?.data?.id || response.data.purchaseOrderId !== null || response.data.status !== 'PENDING_REVIEW'
      || response.data.directProjectId !== input.projectId) throw new Error('direct_invoice_save_unconfirmed');
    return response.data;
  },

  async changeDirectInvoiceProject(id: string, input: DirectInvoiceProjectChange) {
    const response = await apiClient.post<ApiEnvelope<DirectInvoiceProjectChangeResult>>(
      `/procurement/supplier-invoices/${encodeURIComponent(id)}/direct-project`, input, noRetry,
    );
    const result = response?.data;
    if (!result || result.invoiceId !== id || result.invoiceVersion !== input.expectedVersion + 1 ||
        result.invoiceStatus !== 'PENDING_REVIEW' || result.directProject?.id !== input.projectId ||
        typeof result.directProject.name !== 'string' || typeof result.directProject.number !== 'string' ||
        result.directAssignmentReason !== input.reason.trim()) throw new Error('direct_invoice_project_change_unconfirmed');
    return result;
  },

  async approveSupplierInvoice(id: string, expectedVersion: number, directProjectConfirmation?: DirectInvoiceConfirmation) {
    const response = await apiClient.post<ApiEnvelope<SupplierInvoiceRecord>>(
      `/procurement/supplier-invoices/${encodeURIComponent(id)}/approve`,
      { expectedVersion, ...(directProjectConfirmation ? { directProjectConfirmation } : {}) },
      noRetry,
    );
    return response.data;
  },

  async rejectSupplierInvoice(id: string, input: RejectSupplierInvoiceInput) {
    const response = await apiClient.post<ApiEnvelope<SupplierInvoiceRecord>>(
      `/procurement/supplier-invoices/${encodeURIComponent(id)}/reject`,
      input,
      noRetry,
    );
    return response.data;
  },

  async markSupplierInvoicePaid(id: string, expectedVersion: number) {
    const response = await apiClient.post<ApiEnvelope<SupplierInvoiceRecord>>(
      `/procurement/supplier-invoices/${encodeURIComponent(id)}/pay`,
      { expectedVersion },
      noRetry,
    );
    return response.data;
  },
};
