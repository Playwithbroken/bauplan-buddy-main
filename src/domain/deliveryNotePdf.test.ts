import { buildDeliveryNotePdfDocument, formatPostalAddressBlock } from "@/domain/deliveryNotePdf";
import type { OutgoingDeliveryNote } from "@/domain/operations";
import { parseDeliverySignatureDataUrl } from "@/domain/deliverySignature";

const layout = {
  logoSize: "medium" as const,
  logoPlacement: "beside" as const,
  letterhead: "Metallbau Muster GmbH",
  footer: "Berlin",
  paperSize: "A4" as const,
  orientation: "portrait" as const,
  marginPreset: "normal" as const,
};

describe("delivery note PDF", () => {
  const validSignature = `data:image/png;base64,${Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(120, 7),
  ]).toString("base64")}`;

  it("formats postal addresses line by line", () => {
    expect(formatPostalAddressBlock("Muster GmbH, Hauptstrasse 7, 12345 Stadt", "Muster GmbH"))
      .toBe("Hauptstrasse 7\n12345 Stadt");
  });

  it("validates and hashes local PNG signature evidence", () => {
    const evidence = parseDeliverySignatureDataUrl(validSignature);
    expect(evidence?.dataUrl).toBe(validSignature);
    expect(evidence?.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(parseDeliverySignatureDataUrl(validSignature)?.sha256).toBe(evidence?.sha256);
    expect(parseDeliverySignatureDataUrl("data:image/png;base64,dGV4dA==")).toBeNull();
    expect(parseDeliverySignatureDataUrl("data:image/jpeg;base64,AAAA")).toBeNull();
  });

  it("builds a German delivery document with acceptance evidence", () => {
    const note: OutgoingDeliveryNote = {
      id: "DN-1",
      number: "LS-2026-0001",
      projectId: "PRJ-1",
      customerId: "KND-1",
      status: "accepted",
      issueDate: "2026-08-28",
      deliveryDate: "2026-08-29",
      recipientName: "Bauleitung",
      deliveryAddress: "Baustelle 1",
      orderReference: "AUF-1",
      notes: "Ohne Schaden",
      lines: [{ id: "L-1", description: "Geländer", quantity: 2, unit: "St" }],
      acceptedAt: "2026-08-29T12:30:00.000Z",
      acceptedBy: "Projektleitung",
      acceptanceRecipient: "Erika Bauleitung",
      acceptanceSignatureDataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB",
      acceptanceSignatureSha256: "a".repeat(64),
      createdAt: "2026-08-28T10:00:00.000Z",
      updatedAt: "2026-08-29T12:30:00.000Z",
    };
    note.lines[0] = { ...note.lines[0], articleNumber: "ART-1", deliveredQuantity: 1, unitPriceSnapshot: 47, currencySnapshot: "EUR" };
    const document = buildDeliveryNotePdfDocument(note, undefined, undefined, layout, true);
    expect(document.type).toBe("Lieferschein");
    expect([
      ...document.sections.flatMap((section) => section.rows),
      ...(document.trailingSections ?? []).flatMap((section) => section.rows),
    ]).toEqual(
      expect.arrayContaining([
        { label: "Status", value: "Angenommen" },
        { label: "Angenommen von", value: "Projektleitung" },
        { label: "Tatsächlicher Empfänger", value: "Erika Bauleitung" },
      ]),
    );
    expect(document.images).toEqual([expect.objectContaining({ label: "Unterschrift des Empfängers" })]);
    expect(document.layout.orientation).toBe("portrait");
    expect(document.tables?.[0].rows[0]).toEqual(expect.objectContaining({
      article: "ART-1", ordered: "2 St", delivered: "1 St", remaining: "1 St", description: expect.stringContaining("E-Preis: 47,00 €"), unitPrice: "47,00 €", total: "47,00 €",
    }));
    const portraitDocument = buildDeliveryNotePdfDocument(note, undefined, undefined, layout, false);
    expect(portraitDocument.layout.orientation).toBe("portrait");
    expect(portraitDocument.businessHeader).toEqual(expect.objectContaining({ companyName: "Metallbau Muster GmbH" }));
    expect(portraitDocument.tables?.[0].columns.map((column) => column.key)).not.toContain("unitPrice");
    expect(portraitDocument.tables?.[0].columns.map((column) => column.key)).not.toContain("total");
    const landscapePricedDocument = buildDeliveryNotePdfDocument(note, undefined, undefined, { ...layout, orientation: "landscape" }, true);
    expect(landscapePricedDocument.layout.orientation).toBe("landscape");
    expect(landscapePricedDocument.tables?.[0].columns.map((column) => column.key)).toContain("unitPrice");
  });
});
