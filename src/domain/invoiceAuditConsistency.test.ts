import {
  buildInvoiceAuditHashPayload,
  calculateLegacyLocalAuditHash,
  calculateLocalAuditHash,
  calculateStoredAuditHash,
  inspectInvoiceAuditConsistency,
  validateInvoiceAuditJournalChain,
} from "@/domain/invoiceAuditConsistency";
import { TextEncoder as NodeTextEncoder } from "node:util";

Object.defineProperty(globalThis, "TextEncoder", {
  configurable: true,
  value: NodeTextEncoder,
});

const finalizedInvoice = {
  id: "INV-1",
  invoiceNumber: "RE-001",
  status: "Finalisiert",
  finalizedAt: "2026-08-24T10:00:00.000Z",
};

const finalizedAudit = {
  id: "AUD-1",
  action: "invoice.finalized",
  entityId: "INV-1",
  entityNumber: "RE-001",
  timestamp: "2026-08-24T10:00:01.000Z",
};

describe("invoice audit consistency", () => {
  it("writes stable SHA-256 v2 hashes and still verifies legacy hashes", () => {
    const firstPayload = { b: 2, a: { value: "Prüfung" } };
    const samePayload = { a: { value: "Prüfung" }, b: 2 };
    const shaHash = calculateLocalAuditHash(firstPayload);
    const legacyHash = calculateLegacyLocalAuditHash(firstPayload);

    expect(shaHash).toMatch(/^sha256-v2-[a-f0-9]{64}$/);
    expect(calculateLocalAuditHash(samePayload)).toBe(shaHash);
    expect(legacyHash).toMatch(/^fnv1a-[a-f0-9]{8}$/);
    expect(calculateStoredAuditHash(samePayload, shaHash)).toBe(shaHash);
    expect(calculateStoredAuditHash(samePayload, legacyHash)).toBe(legacyHash);
    expect(calculateStoredAuditHash(firstPayload, "unknown-123")).toBeNull();
  });

  it("verifies a mixed legacy and SHA-256 journal without rewriting history", () => {
    const legacyBase = {
      id: "AUD-OLD",
      action: "invoice.created",
      entityType: "invoice",
      entityId: "INV-1",
      entityNumber: "RE-001",
      timestamp: "2026-08-24T09:00:00.000Z",
      details: {},
    };
    const legacyEntry = {
      ...legacyBase,
      entryHash: calculateLegacyLocalAuditHash(
        buildInvoiceAuditHashPayload(legacyBase),
      ),
    };
    const currentBase = {
      id: "AUD-NEW",
      action: "invoice.finalized",
      entityType: "invoice",
      entityId: "INV-1",
      entityNumber: "RE-001",
      timestamp: "2026-08-24T10:00:00.000Z",
      details: {},
      previousHash: legacyEntry.entryHash,
    };
    const currentEntry = {
      ...currentBase,
      entryHash: calculateLocalAuditHash(
        buildInvoiceAuditHashPayload(currentBase),
      ),
    };

    expect(
      validateInvoiceAuditJournalChain([currentEntry, legacyEntry]),
    ).toEqual({ checked: 2, valid: true, invalidEntries: [] });
    expect(
      validateInvoiceAuditJournalChain([
        { ...currentEntry, entityNumber: "RE-MANIPULIERT" },
        legacyEntry,
      ]).valid,
    ).toBe(false);
  });

  it("accepts a final invoice with its matching audit evidence", () => {
    expect(
      inspectInvoiceAuditConsistency([finalizedInvoice], [finalizedAudit]),
    ).toEqual({ valid: true, issues: [] });
  });

  it("rejects final invoices without matching or chronological evidence", () => {
    const missing = inspectInvoiceAuditConsistency([finalizedInvoice], []);
    expect(missing.valid).toBe(false);
    expect(missing.issues).toContainEqual({
      code: "finalization_audit_missing",
      invoiceId: "INV-1",
    });

    const early = inspectInvoiceAuditConsistency([finalizedInvoice], [
      { ...finalizedAudit, timestamp: "2026-08-24T09:59:59.000Z" },
    ]);
    expect(early.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "finalization_audit_before_invoice" }),
      ]),
    );
  });

  it("rejects duplicate numbers, duplicate corrections and invalid sources", () => {
    const correction = {
      id: "COR-1",
      invoiceNumber: "GS-001",
      status: "Gutschrift",
      finalizedAt: "2026-08-24T11:00:00.000Z",
      correctionCreatedAt: "2026-08-24T11:00:00.000Z",
      correctionOfInvoiceId: "INV-1",
    };
    const result = inspectInvoiceAuditConsistency(
      [
        finalizedInvoice,
        { ...finalizedInvoice, id: "INV-2" },
        correction,
        { ...correction, id: "COR-2", invoiceNumber: "GS-002" },
      ],
      [
        {
          id: "AUD-3",
          action: "invoice.correction_created",
          entityId: "COR-2",
          entityNumber: "GS-002",
          timestamp: "2026-08-24T11:00:02.000Z",
        },
        {
          id: "AUD-2",
          action: "invoice.correction_created",
          entityId: "COR-1",
          entityNumber: "GS-001",
          timestamp: "2026-08-24T11:00:01.000Z",
        },
        finalizedAudit,
      ],
    );
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "duplicate_invoice_number" }),
        expect.objectContaining({ code: "duplicate_correction" }),
        expect.objectContaining({ code: "finalization_audit_missing" }),
      ]),
    );
  });

  it("requires payment evidence and newest-first audit chronology", () => {
    const result = inspectInvoiceAuditConsistency(
      [{ ...finalizedInvoice, status: "Bezahlt", paidAt: "2026-08-24T12:00:00.000Z" }],
      [
        finalizedAudit,
        {
          id: "AUD-2",
          action: "invoice.updated",
          entityId: "INV-1",
          entityNumber: "RE-001",
          timestamp: "2026-08-24T13:00:00.000Z",
        },
      ],
    );
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "audit_order_invalid" }),
        expect.objectContaining({ code: "payment_audit_missing" }),
      ]),
    );
  });
});
