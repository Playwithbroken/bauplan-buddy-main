import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import test from 'node:test';

const testDirectory = dirname(fileURLToPath(import.meta.url));
const backendDirectory = resolve(testDirectory, '../../..');
const schema = readFileSync(resolve(backendDirectory, 'prisma/schema.prisma'), 'utf8');
const documentInboxEmailMigration = readFileSync(resolve(backendDirectory, 'prisma/migrations/20260915020000_document_inbox_email/migration.sql'), 'utf8');
const ancillaryCostMigration = readFileSync(resolve(backendDirectory, 'prisma/migrations/20260921010000_supplier_invoice_ancillary_costs/migration.sql'), 'utf8');
const eInvoiceValidationMigration = readFileSync(resolve(backendDirectory, 'prisma/migrations/20260922010000_document_einvoice_validation/migration.sql'), 'utf8');
const migration = readFileSync(
  resolve(
    backendDirectory,
    'prisma/migrations/20260830010000_procurement_three_way_match/migration.sql',
  ),
  'utf8',
);
const importMigration = readFileSync(
  resolve(
    backendDirectory,
    'prisma/migrations/20260830020000_procurement_local_import/migration.sql',
  ),
  'utf8',
);
const rolloutMigration = readFileSync(
  resolve(
    backendDirectory,
    'prisma/migrations/20260831010000_procurement_rollout_governance/migration.sql',
  ),
  'utf8',
);
const runtimeParityMigration = readFileSync(
  resolve(
    backendDirectory,
    'prisma/migrations/20260901010000_procurement_runtime_parity_gate/migration.sql',
  ),
  'utf8',
);
const writeRolloutMigration = readFileSync(
  resolve(
    backendDirectory,
    'prisma/migrations/20260901020000_procurement_write_rollout/migration.sql',
  ),
  'utf8',
);
const followUpOrderMigration = readFileSync(
  resolve(
    backendDirectory,
    'prisma/migrations/20260905010000_procurement_follow_up_orders/migration.sql',
  ),
  'utf8',
);
const dispatchMigration = readFileSync(
  resolve(
    backendDirectory,
    'prisma/migrations/20260907010000_purchase_order_dispatch_confirmation/migration.sql',
  ),
  'utf8',
);
const emailQueueMigration = readFileSync(
  resolve(backendDirectory, 'prisma/migrations/20260907020000_purchase_order_email_queue/migration.sql'),
  'utf8',
);
const invoiceOriginalMigration = readFileSync(
  resolve(backendDirectory, 'prisma/migrations/20260909010000_supplier_invoice_original/migration.sql'),
  'utf8',
);
const businessPartnerMigration = readFileSync(
  resolve(backendDirectory, 'prisma/migrations/20260909020000_business_partner_master_data/migration.sql'),
  'utf8',
);
const documentInboxMigration = readFileSync(
  resolve(backendDirectory, 'prisma/migrations/20260910030000_document_inbox/migration.sql'),
  'utf8',
);
const supplierInvoiceTaxMigration = readFileSync(
  resolve(backendDirectory, 'prisma/migrations/20260911010000_supplier_invoice_tax_treatment/migration.sql'),
  'utf8',
);
const supplierInvoiceMultiOrderMigration = readFileSync(
  resolve(backendDirectory, 'prisma/migrations/20260911020000_supplier_invoice_multi_order/migration.sql'),
  'utf8',
);
const deliveryNoteSignatureMigration = readFileSync(
  resolve(backendDirectory, 'prisma/migrations/20260913010000_delivery_note_acceptance_signature/migration.sql'),
  'utf8',
);
const deliveryNoteCommercialMigration = readFileSync(
  resolve(backendDirectory, 'prisma/migrations/20260913020000_delivery_note_commercial_snapshot/migration.sql'),
  'utf8',
);
const workSheetMigration = readFileSync(
  resolve(backendDirectory, 'prisma/migrations/20260911030000_work_sheets_and_position_templates/migration.sql'),
  'utf8',
);

test('supplier invoices are tenant-scoped with optimistic versions', () => {
  assert.match(schema, /model SupplierInvoice \{/);
  assert.match(schema, /version\s+Int\s+@default\(1\)/);
  assert.match(schema, /@@unique\(\[organizationId, supplierId, invoiceNumber\]\)/);
  assert.match(schema, /model ProcurementAuditEvent \{/);
});

test('migration backfills receipt tenants and installs composite constraints', () => {
  assert.match(migration, /UPDATE "GoodsReceipt" receipt/);
  assert.match(migration, /goods receipt without tenant/);
  assert.match(migration, /SupplierInvoice_organizationId_purchaseOrderId_fkey/);
  assert.match(migration, /ProcurementAuditEvent_organizationId_entityType_entityId_idx/);
});

test('local import migration stores source identities and a single tenant receipt', () => {
  assert.match(importMigration, /PurchaseOrder_organizationId_sourceLocalId_key/);
  assert.match(importMigration, /ProcurementImportReceipt_organizationId_key/);
  assert.match(importMigration, /Supplier_organizationId_code_key/);
});

test('rollout governance is revisioned, explicit and reversible without deleting imports', () => {
  assert.match(rolloutMigration, /rolloutRevision/);
  assert.match(rolloutMigration, /rolloutAuthorizedAt/);
  assert.match(rolloutMigration, /rolloutRevokedAt/);
  assert.doesNotMatch(rolloutMigration, /DELETE FROM/);
});

test('runtime parity gate preserves the canonical source timestamp without deleting data', () => {
  assert.match(runtimeParityMigration, /sourceExportedAt/);
  assert.doesNotMatch(runtimeParityMigration, /DELETE FROM/);
});

test('write rollout is separately revisioned and reversible without deleting records', () => {
  assert.match(writeRolloutMigration, /writeRevision/);
  assert.match(writeRolloutMigration, /writeAuthorizedAt/);
  assert.match(writeRolloutMigration, /writeRevokedAt/);
  assert.doesNotMatch(writeRolloutMigration, /DELETE FROM/);
});

test('follow-up orders retain a tenant-scoped database relationship', () => {
  assert.match(schema, /parentOrderId\s+String\?/);
  assert.match(schema, /PurchaseOrderFollowUps/);
  assert.match(followUpOrderMigration, /PurchaseOrder_organizationId_parentOrderId_fkey/);
  assert.match(followUpOrderMigration, /FOREIGN KEY \("organizationId", "parentOrderId"\)/);
  assert.doesNotMatch(followUpOrderMigration, /DELETE FROM/);
});

test('dispatch snapshots and supplier confirmations are immutable tenant-scoped records', () => {
  assert.match(schema, /model PurchaseOrderDispatch \{/);
  assert.match(schema, /snapshotHash\s+String/);
  assert.match(schema, /model SupplierOrderConfirmation \{/);
  assert.match(dispatchMigration, /PurchaseOrderDispatch_organizationId_purchaseOrderId_fkey/);
  assert.match(dispatchMigration, /SupplierOrderConfirmation_organizationId_dispatchId_fkey/);
  assert.match(dispatchMigration, /FOREIGN KEY \("organizationId", "dispatchId"\)/);
  assert.doesNotMatch(dispatchMigration, /DELETE FROM/);
});

test('email dispatches use an idempotent retry state machine and nullable confirmed send time', () => {
  assert.match(schema, /enum PurchaseOrderDispatchStatus \{/);
  assert.match(schema, /idempotencyKey\s+String\?/);
  assert.match(schema, /sentAt\s+DateTime\?/);
  assert.match(emailQueueMigration, /PurchaseOrderDispatch_organizationId_idempotencyKey_key/);
  assert.match(emailQueueMigration, /ALTER COLUMN "sentAt" DROP NOT NULL/);
  assert.doesNotMatch(emailQueueMigration, /DELETE FROM/);
});

test('supplier invoice originals are tenant-scoped, hash-checked and immutable', () => {
  assert.match(schema, /model SupplierInvoiceOriginal \{/);
  assert.match(schema, /content\s+Bytes/);
  assert.match(schema, /@@unique\(\[organizationId, sha256\]\)/);
  assert.match(invoiceOriginalMigration, /SupplierInvoiceOriginal_content_size_check/);
  assert.match(invoiceOriginalMigration, /SupplierInvoiceOriginal_immutable/);
  assert.match(invoiceOriginalMigration, /BEFORE UPDATE OR DELETE/);
  assert.doesNotMatch(invoiceOriginalMigration, /ON DELETE CASCADE/);
});

test('business partners centrally link customers and suppliers without discarding legacy records', () => {
  assert.match(schema, /model BusinessPartner \{/);
  assert.match(schema, /roles\s+BusinessPartnerRole\[\]/);
  assert.match(schema, /@@unique\(\[organizationId, number\]\)/);
  assert.match(schema, /customer\s+BusinessPartner\s+@relation\("QuoteCustomer"/);
  assert.match(schema, /@@unique\(\[organizationId, businessPartnerId\]\)/);
  assert.match(businessPartnerMigration, /'NEEDS_REVIEW'/);
  assert.match(businessPartnerMigration, /FROM "Quote"/);
  assert.match(businessPartnerMigration, /FROM "Supplier" supplier/);
  assert.match(businessPartnerMigration, /Quote_customer_fkey/);
  assert.match(businessPartnerMigration, /DeliveryNote_customer_fkey/);
  assert.doesNotMatch(businessPartnerMigration, /DELETE FROM/);
});

test('document inbox originals are tenant-scoped, deduplicated and immutable', () => {
  assert.match(schema, /model DocumentInboxItem \{/);
  assert.match(schema, /@@unique\(\[organizationId, sha256\]\)/);
  assert.match(documentInboxMigration, /DocumentInboxItem_content_size_check/);
  assert.match(documentInboxMigration, /DocumentInboxItem_original_immutable/);
  assert.match(documentInboxMigration, /document inbox original is immutable/);
  assert.match(documentInboxMigration, /ON DELETE CASCADE/);
});

test('inbound emails retain immutable source evidence and tenant-scoped attachment identity', () => {
  assert.match(schema, /model DocumentInboxEmail \{/);
  assert.match(schema, /rawMime\s+Bytes\?/);
  assert.match(schema, /@@unique\(\[organizationId, messageId\]\)/);
  assert.match(schema, /@@unique\(\[organizationId, rawSha256\]\)/);
  assert.match(schema, /@@unique\(\[organizationId, emailId, emailAttachmentId\]\)/);
  assert.match(documentInboxEmailMigration, /FOREIGN KEY \("organizationId", "emailId"\).*REFERENCES "DocumentInboxEmail"\("organizationId", "id"\)/s);
  assert.match(documentInboxEmailMigration, /ON DELETE RESTRICT/);
  assert.match(documentInboxEmailMigration, /DocumentInboxEmail_immutable/);
  assert.match(documentInboxEmailMigration, /BEFORE UPDATE OR DELETE/);
  assert.match(documentInboxEmailMigration, /NEW\."emailAttachmentId" IS DISTINCT FROM OLD\."emailAttachmentId"/);
  assert.doesNotMatch(documentInboxEmailMigration, /DELETE FROM/);
});

test('supplier invoice reverse charge decisions retain evidence and a server-side constraint', () => {
  assert.match(schema, /taxTreatment\s+InvoiceTaxTreatment\s+@default\(STANDARD\)/);
  assert.match(schema, /taxEvidence\s+String\?/);
  assert.match(supplierInvoiceTaxMigration, /SupplierInvoice_reverse_charge_evidence_check/);
  assert.match(supplierInvoiceTaxMigration, /REVERSE_CHARGE_13B/);
  assert.match(supplierInvoiceTaxMigration, /"taxRate" = 0/);
  assert.doesNotMatch(supplierInvoiceTaxMigration, /DELETE FROM/);
});

test('supplier invoices retain auditable allocations across multiple orders', () => {
  assert.match(schema, /model SupplierInvoiceOrderAllocation \{/);
  assert.match(schema, /allocatedNetAmount\s+Decimal/);
  assert.match(supplierInvoiceMultiOrderMigration, /SupplierInvoiceOrderAllocation_org_invoice_order_key/);
  assert.match(supplierInvoiceMultiOrderMigration, /FOREIGN KEY \("organizationId", "supplierInvoiceId"\)/);
  assert.match(supplierInvoiceMultiOrderMigration, /INSERT INTO "SupplierInvoiceOrderAllocation"/);
  assert.doesNotMatch(supplierInvoiceMultiOrderMigration, /DELETE FROM/);
});

test('confirmed invoice ancillary costs retain immutable tenant-scoped allocations', () => {
  assert.match(schema, /model SupplierInvoiceAncillaryCost \{/);
  assert.match(schema, /model SupplierInvoiceAncillaryCostAllocation \{/);
  assert.match(schema, /confirmedBy\s+String/);
  assert.match(schema, /allocationMethod\s+SupplierInvoiceAncillaryAllocationMethod/);
  assert.match(schema, /@@unique\(\[organizationId, supplierInvoiceId, invoiceLineNumber\]\)/);
  assert.match(ancillaryCostMigration, /SupplierInvoiceAncillaryCost_invoice_fkey/);
  assert.match(ancillaryCostMigration, /SupplierInvoiceAncillaryCostAllocation_cost_fkey/);
  assert.match(ancillaryCostMigration, /SupplierInvoiceAncillaryCostAllocation_order_fkey/);
  assert.match(ancillaryCostMigration, /allocation must equal cost amount/);
  assert.match(ancillaryCostMigration, /SupplierInvoiceAncillaryCost_immutable/);
  assert.doesNotMatch(ancillaryCostMigration, /DELETE FROM/);
});

test('e-invoice standard validation retains immutable tenant-scoped reports', () => {
  assert.match(schema, /model DocumentInboxEInvoiceValidation \{/);
  assert.match(schema, /reportXml\s+Bytes/);
  assert.match(schema, /reportHtml\s+Bytes/);
  assert.match(schema, /@@unique\(\[organizationId, documentInboxItemId, sequence\]\)/);
  assert.match(eInvoiceValidationMigration, /DocumentInboxEInvoiceValidation_document_fkey/);
  assert.match(eInvoiceValidationMigration, /FOREIGN KEY \("organizationId", "documentInboxItemId"\)/);
  assert.match(eInvoiceValidationMigration, /DocumentInboxEInvoiceValidation_immutable/);
  assert.match(eInvoiceValidationMigration, /BEFORE UPDATE OR DELETE/);
  assert.match(eInvoiceValidationMigration, /document inbox e-invoice validation evidence is immutable/);
  assert.doesNotMatch(eInvoiceValidationMigration, /DELETE FROM/);
});

test('work sheets use tenant templates, immutable confirmed lines and one invoice link', () => {
  assert.match(schema, /model CommercialPositionTemplate \{/);
  assert.match(schema, /@@unique\(\[organizationId, code\]\)/);
  assert.match(schema, /model WorkSheet \{/);
  assert.match(schema, /invoiceId\s+String\?/);
  assert.match(schema, /customerConfirmedName\s+String\?/);
  assert.match(schema, /customerSignatureSha256\s+String\?/);
  assert.match(schema, /issuerSnapshot\s+Json\?/);
  assert.match(workSheetMigration, /WorkSheet_state_check/);
  assert.match(workSheetMigration, /WorkSheetLine_final_immutable/);
  assert.match(workSheetMigration, /WorkSheet_final_evidence_immutable/);
  assert.match(workSheetMigration, /pricedAt/);
  assert.match(workSheetMigration, /confirmed work sheet evidence is immutable/);
  assert.doesNotMatch(workSheetMigration, /DELETE FROM/);
});

test('accepted delivery notes retain immutable digital signature evidence', () => {
  assert.match(schema, /acceptanceSignature\s+Bytes\?/);
  assert.match(schema, /acceptanceSignatureMimeType\s+String\?/);
  assert.match(schema, /acceptanceSignatureSha256\s+String\?/);
  assert.match(deliveryNoteSignatureMigration, /DeliveryNote_acceptance_signature_check/);
  assert.match(deliveryNoteSignatureMigration, /DeliveryNote_acceptance_signature_immutable/);
  assert.match(deliveryNoteSignatureMigration, /delivery acceptance signature is immutable/);
  assert.doesNotMatch(deliveryNoteSignatureMigration, /DELETE FROM/);
});

test('delivery note prices are immutable optional snapshots', () => {
  assert.match(schema, /unitPriceSnapshot\s+Decimal\?/);
  assert.match(schema, /currencySnapshot\s+String/);
  assert.match(deliveryNoteCommercialMigration, /DeliveryNoteItem_commercial_snapshot_check/);
  assert.match(deliveryNoteCommercialMigration, /DeliveryNoteItem_commercial_snapshot_immutable/);
  assert.match(deliveryNoteCommercialMigration, /delivery note commercial snapshot is immutable/);
  assert.doesNotMatch(deliveryNoteCommercialMigration, /DELETE FROM/);
});
