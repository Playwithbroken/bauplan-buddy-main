import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";

type InvoiceAuditSubject = {
  id: string;
  status?: string;
  invoiceNumber?: string;
  finalizedAt?: string;
  paidAt?: string;
  correctionOfInvoiceId?: string;
  correctionCreatedAt?: string;
};

type InvoiceAuditRecord = {
  id: string;
  action: string;
  entityId: string;
  entityNumber?: string;
  timestamp: string;
  entityType?: string;
  userEmail?: string;
  userRole?: string;
  details?: Record<string, unknown>;
  previousHash?: string;
  entryHash?: string;
};

function stableJsonStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map(stableJsonStringify).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableJsonStringify(record[key])}`)
    .join(",")}}`;
}

export function calculateLegacyLocalAuditHash(value: unknown) {
  const input = stableJsonStringify(value);
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

export function calculateLocalAuditHash(value: unknown) {
  const input = stableJsonStringify(value);
  return `sha256-v2-${bytesToHex(sha256(utf8ToBytes(input)))}`;
}

export function calculateStoredAuditHash(value: unknown, storedHash: unknown) {
  if (typeof storedHash !== "string") return null;
  if (/^sha256-v2-[a-f0-9]{64}$/.test(storedHash)) {
    return calculateLocalAuditHash(value);
  }
  if (/^fnv1a-[a-f0-9]{8}$/.test(storedHash)) {
    return calculateLegacyLocalAuditHash(value);
  }
  return null;
}

export function buildInvoiceAuditHashPayload(entry: InvoiceAuditRecord) {
  return {
    id: entry.id,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    entityNumber: entry.entityNumber,
    timestamp: entry.timestamp,
    userEmail: entry.userEmail,
    userRole: entry.userRole,
    details: entry.details,
    previousHash: entry.previousHash,
  };
}

export function validateInvoiceAuditJournalChain(entries: InvoiceAuditRecord[]) {
  const invalidEntries: string[] = [];
  entries.forEach((entry, index) => {
    const expectedPreviousHash = entries[index + 1]?.entryHash;
    const expectedEntryHash = calculateStoredAuditHash(
      buildInvoiceAuditHashPayload(entry),
      entry.entryHash,
    );
    if (entry.previousHash !== expectedPreviousHash) {
      invalidEntries.push(`${entry.id}: previousHash`);
    }
    if (!expectedEntryHash || entry.entryHash !== expectedEntryHash) {
      invalidEntries.push(`${entry.id}: entryHash`);
    }
  });
  return {
    checked: entries.length,
    valid: invalidEntries.length === 0,
    invalidEntries,
  };
}

export type InvoiceAuditConsistencyIssue = {
  code:
    | "duplicate_audit_id"
    | "audit_timestamp_invalid"
    | "audit_order_invalid"
    | "duplicate_invoice_id"
    | "duplicate_invoice_number"
    | "finalized_at_invalid"
    | "finalization_audit_missing"
    | "finalization_audit_number_mismatch"
    | "finalization_audit_before_invoice"
    | "correction_source_invalid"
    | "correction_created_at_invalid"
    | "duplicate_correction"
    | "paid_at_invalid"
    | "payment_audit_missing"
    | "payment_audit_before_payment";
  invoiceId?: string;
  auditId?: string;
};

function timestamp(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function invoiceNumber(invoice: InvoiceAuditSubject) {
  return (invoice.invoiceNumber || invoice.id).trim();
}

function isFinalized(invoice: InvoiceAuditSubject) {
  return (
    Boolean(invoice.finalizedAt) ||
    invoice.status === "Finalisiert" ||
    invoice.status === "Bezahlt" ||
    invoice.status === "Gutschrift" ||
    Boolean(invoice.correctionOfInvoiceId)
  );
}

export function inspectInvoiceAuditConsistency(
  invoices: InvoiceAuditSubject[],
  auditJournal: InvoiceAuditRecord[],
) {
  const issues: InvoiceAuditConsistencyIssue[] = [];
  const invoiceIds = new Set<string>();
  const invoiceNumbers = new Set<string>();
  const auditIds = new Set<string>();
  let previousAuditTimestamp: number | null = null;

  for (const entry of auditJournal) {
    if (auditIds.has(entry.id)) {
      issues.push({ code: "duplicate_audit_id", auditId: entry.id });
    }
    auditIds.add(entry.id);
    const entryTimestamp = timestamp(entry.timestamp);
    if (entryTimestamp === null) {
      issues.push({ code: "audit_timestamp_invalid", auditId: entry.id });
    } else if (
      previousAuditTimestamp !== null &&
      entryTimestamp > previousAuditTimestamp
    ) {
      issues.push({ code: "audit_order_invalid", auditId: entry.id });
    }
    if (entryTimestamp !== null) previousAuditTimestamp = entryTimestamp;
  }

  const correctionsBySource = new Map<string, number>();
  for (const invoice of invoices) {
    if (invoiceIds.has(invoice.id)) {
      issues.push({ code: "duplicate_invoice_id", invoiceId: invoice.id });
    }
    invoiceIds.add(invoice.id);

    const normalizedNumber = invoiceNumber(invoice).toLocaleLowerCase("de-DE");
    if (invoiceNumbers.has(normalizedNumber)) {
      issues.push({ code: "duplicate_invoice_number", invoiceId: invoice.id });
    }
    invoiceNumbers.add(normalizedNumber);

    if (invoice.correctionOfInvoiceId) {
      correctionsBySource.set(
        invoice.correctionOfInvoiceId,
        (correctionsBySource.get(invoice.correctionOfInvoiceId) ?? 0) + 1,
      );
      const source = invoices.find(
        (candidate) => candidate.id === invoice.correctionOfInvoiceId,
      );
      if (!source || !isFinalized(source)) {
        issues.push({ code: "correction_source_invalid", invoiceId: invoice.id });
      }
      if (timestamp(invoice.correctionCreatedAt) === null) {
        issues.push({ code: "correction_created_at_invalid", invoiceId: invoice.id });
      }
    }

    if (isFinalized(invoice)) {
      const finalizedTimestamp = timestamp(invoice.finalizedAt);
      if (finalizedTimestamp === null) {
        issues.push({ code: "finalized_at_invalid", invoiceId: invoice.id });
      }
      const expectedAction = invoice.correctionOfInvoiceId
        ? "invoice.correction_created"
        : "invoice.finalized";
      const auditEntry = auditJournal.find(
        (entry) => entry.entityId === invoice.id && entry.action === expectedAction,
      );
      if (!auditEntry) {
        issues.push({ code: "finalization_audit_missing", invoiceId: invoice.id });
      } else {
        if (auditEntry.entityNumber !== invoiceNumber(invoice)) {
          issues.push({
            code: "finalization_audit_number_mismatch",
            invoiceId: invoice.id,
            auditId: auditEntry.id,
          });
        }
        const auditTimestamp = timestamp(auditEntry.timestamp);
        if (
          finalizedTimestamp !== null &&
          (auditTimestamp === null || auditTimestamp < finalizedTimestamp)
        ) {
          issues.push({
            code: "finalization_audit_before_invoice",
            invoiceId: invoice.id,
            auditId: auditEntry.id,
          });
        }
      }
    }

    if (invoice.paidAt) {
      const paidTimestamp = timestamp(invoice.paidAt);
      if (paidTimestamp === null) {
        issues.push({ code: "paid_at_invalid", invoiceId: invoice.id });
      }
      const paymentEntry = auditJournal.find(
        (entry) =>
          entry.entityId === invoice.id && entry.action === "invoice.payment_confirmed",
      );
      if (!paymentEntry) {
        issues.push({ code: "payment_audit_missing", invoiceId: invoice.id });
      } else {
        const paymentAuditTimestamp = timestamp(paymentEntry.timestamp);
        if (
          paidTimestamp !== null &&
          (paymentAuditTimestamp === null || paymentAuditTimestamp < paidTimestamp)
        ) {
          issues.push({
            code: "payment_audit_before_payment",
            invoiceId: invoice.id,
            auditId: paymentEntry.id,
          });
        }
      }
    }
  }

  for (const [sourceId, correctionCount] of correctionsBySource) {
    if (correctionCount > 1) {
      issues.push({ code: "duplicate_correction", invoiceId: sourceId });
    }
  }

  return { valid: issues.length === 0, issues };
}
