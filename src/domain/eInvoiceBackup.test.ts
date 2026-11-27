import {
  collectEInvoiceBackupArtifacts,
  normalizeEInvoiceBackupArtifact,
  restoreEInvoiceBackupArtifacts,
  sha256Base64,
} from "@/domain/eInvoiceBackup";
import type { WorkspaceItem } from "@/domain/workspace";
import { webcrypto } from "node:crypto";

Object.defineProperty(globalThis, "crypto", {
  configurable: true,
  value: webcrypto,
});

const xmlBase64 = "PHhtbD5vazwveG1sPg==";
const reportBase64 = "PHJlcG9ydD5vazwvcmVwb3J0Pg==";
const htmlBase64 = "PGh0bWw+b2s8L2h0bWw+";

async function createInvoice(): Promise<WorkspaceItem> {
  const documentSha256 = await sha256Base64(xmlBase64);
  const reportXmlSha256 = await sha256Base64(reportBase64);
  const reportHtmlSha256 = await sha256Base64(htmlBase64);
  return {
    id: "INV-1",
    title: "Rechnung",
    subtitle: "Kunde",
    status: "Finalisiert",
    date: "2026-08-19",
    invoiceNumber: "RE-2026-001",
    eInvoiceEvidence: {
      invoiceId: "INV-1",
      invoiceNumber: "RE-2026-001",
      profile: "XRECHNUNG",
      accepted: true,
      validatedAt: "2026-08-19T10:00:00.000Z",
      invoiceXmlPath: "C:\\evidence\\invoice.xml",
      reportXmlPath: "C:\\evidence\\report.xml",
      reportHtmlPath: "C:\\evidence\\report.html",
      documentSha256,
      reportXmlSha256,
      reportHtmlSha256,
      policy: { validatorVersion: "1.6.0" },
    },
  };
}

describe("E-invoice backup artifacts", () => {
  it("collects and restores a complete hash-matched evidence set", async () => {
    const invoice = await createInvoice();
    const fileByPath = new Map([
      [invoice.eInvoiceEvidence!.invoiceXmlPath, xmlBase64],
      [invoice.eInvoiceEvidence!.reportXmlPath, reportBase64],
      [invoice.eInvoiceEvidence!.reportHtmlPath, htmlBase64],
    ]);
    const collected = await collectEInvoiceBackupArtifacts(
      [invoice],
      async (path) => ({ ok: true, dataBase64: fileByPath.get(path) }),
      1024,
    );

    expect(collected.warnings).toEqual([]);
    expect(collected.artifacts).toHaveLength(3);

    const restored = await restoreEInvoiceBackupArtifacts(
      [invoice],
      collected.artifacts,
      async (filename) => ({ ok: true, path: `C:\\restored\\${filename}` }),
      1024,
    );
    expect(restored.warnings).toEqual([]);
    expect(restored.writtenPaths).toHaveLength(3);
    expect(restored.invoices[0].eInvoiceEvidence?.invoiceXmlPath).toContain(
      "invoice-xml.xml",
    );
  });

  it("reports partial paths when one evidence write fails", async () => {
    const invoice = await createInvoice();
    const collected = await collectEInvoiceBackupArtifacts(
      [invoice],
      async (path) => ({
        ok: true,
        dataBase64: path.endsWith("invoice.xml")
          ? xmlBase64
          : path.endsWith("report.xml")
            ? reportBase64
            : htmlBase64,
      }),
      1024,
    );
    let writeCount = 0;

    const restored = await restoreEInvoiceBackupArtifacts(
      [invoice],
      collected.artifacts,
      async (filename) => {
        writeCount += 1;
        return writeCount === 2
          ? { ok: false }
          : { ok: true, path: `C:\\restored\\${filename}` };
      },
      1024,
    );

    expect(restored.invoices[0].eInvoiceEvidence).toBeUndefined();
    expect(restored.writtenPaths).toHaveLength(1);
    expect(restored.warnings[0]).toContain("deaktiviert");
  });

  it("removes evidence when an artifact is missing or changed", async () => {
    const invoice = await createInvoice();
    const collected = await collectEInvoiceBackupArtifacts(
      [invoice],
      async (path) => ({
        ok: true,
        dataBase64: path.endsWith("invoice.xml") ? "PHhtbD50YW1wZXJlZDwveG1sPg==" : reportBase64,
      }),
      1024,
    );
    expect(collected.artifacts).toEqual([]);
    expect(collected.warnings).toHaveLength(1);

    const restored = await restoreEInvoiceBackupArtifacts(
      [invoice],
      [],
      async () => ({ ok: true, path: "C:\\restored\\file.xml" }),
      1024,
    );
    expect(restored.invoices[0].eInvoiceEvidence).toBeUndefined();
    expect(restored.warnings[0]).toContain("deaktiviert");
  });

  it("rejects unknown invoices, invalid hashes and inconsistent sizes", async () => {
    const hash = await sha256Base64(xmlBase64);
    const base = {
      invoiceId: "INV-1",
      kind: "invoice-xml",
      filename: "invoice.xml",
      mimeType: "application/xml",
      size: 13,
      sha256: hash,
      dataBase64: xmlBase64,
    };
    expect(
      normalizeEInvoiceBackupArtifact(base, new Set(["INV-1"]), 1024),
    ).toMatchObject({ invoiceId: "INV-1", kind: "invoice-xml" });
    expect(
      normalizeEInvoiceBackupArtifact(
        { ...base, invoiceId: "INV-2" },
        new Set(["INV-1"]),
        1024,
      ),
    ).toBeNull();
    expect(
      normalizeEInvoiceBackupArtifact(
        { ...base, sha256: "bad" },
        new Set(["INV-1"]),
        1024,
      ),
    ).toBeNull();
    expect(
      normalizeEInvoiceBackupArtifact(
        { ...base, size: 12 },
        new Set(["INV-1"]),
        1024,
      ),
    ).toBeNull();
  });
});
