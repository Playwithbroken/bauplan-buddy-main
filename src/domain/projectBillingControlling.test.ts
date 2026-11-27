import { buildProjectBillingControlling } from "@/domain/projectBillingControlling";
import type { WorkspaceItem } from "@/domain/workspace";

const project: WorkspaceItem = {
  id: "PRJ-1",
  title: "Produktionshalle",
  subtitle: "",
  status: "Aktiv",
  amount: 100_000,
  date: "2026-08-10",
};

function invoice(
  id: string,
  amount: number | undefined,
  overrides: Partial<WorkspaceItem> = {},
): WorkspaceItem {
  return {
    id,
    title: id,
    subtitle: "",
    status: "Finalisiert",
    amount,
    date: "2026-08-10",
    projectId: project.id,
    finalizedAt: "2026-08-10T10:00:00.000Z",
    ...overrides,
  };
}

describe("projectBillingControlling", () => {
  it("berechnet fakturiert, bezahlt, offen und noch nicht fakturiert netto", () => {
    expect(
      buildProjectBillingControlling(project, [
        invoice("RE-1", 30_000, {
          status: "Bezahlt",
          paidAt: "2026-08-11T10:00:00.000Z",
        }),
        invoice("RE-2", 20_000),
      ]),
    ).toMatchObject({
      billedNet: 50_000,
      paidNet: 30_000,
      openNet: 20_000,
      unbilledNet: 50_000,
      overbilledNet: 0,
      overpaidNet: 0,
      billingPercent: 50,
      finalizedInvoiceCount: 2,
      openInvoiceCount: 1,
      incompleteInvoiceCount: 0,
    });
  });

  it("schliesst Entwuerfe aus und zieht Gutschriften vom Rechnungsstand ab", () => {
    expect(
      buildProjectBillingControlling(project, [
        invoice("RE-1", 30_000),
        invoice("GS-1", -5_000, {
          status: "Gutschrift",
          correctionOfInvoiceId: "RE-1",
        }),
        invoice("RE-DRAFT", 90_000, {
          status: "Entwurf",
          finalizedAt: undefined,
        }),
      ]),
    ).toMatchObject({
      billedNet: 25_000,
      paidNet: 0,
      openNet: 25_000,
      unbilledNet: 75_000,
      finalizedInvoiceCount: 2,
      openInvoiceCount: 1,
    });
  });

  it("wertet eine stornierte Zahlungsbestaetigung wieder als offen", () => {
    expect(
      buildProjectBillingControlling(project, [
        invoice("RE-1", 10_000, {
          status: "Finalisiert",
          paidAt: "2026-08-11T10:00:00.000Z",
          paymentReversedAt: "2026-08-12T10:00:00.000Z",
        }),
      ]),
    ).toMatchObject({ paidNet: 0, openNet: 10_000, openInvoiceCount: 1 });
  });

  it("zeigt Ueberfakturierung und Ueberzahlung getrennt", () => {
    expect(
      buildProjectBillingControlling(project, [
        invoice("RE-1", 110_000, {
          status: "Bezahlt",
          paidAt: "2026-08-11T10:00:00.000Z",
        }),
      ]),
    ).toMatchObject({
      billedNet: 110_000,
      paidNet: 110_000,
      openNet: 0,
      unbilledNet: 0,
      overbilledNet: 10_000,
      overpaidNet: 0,
      billingPercent: 110,
    });
  });

  it("meldet finalisierte Rechnungen ohne belastbaren Nettobetrag", () => {
    expect(
      buildProjectBillingControlling(
        { ...project, amount: undefined },
        [invoice("RE-1", undefined)],
      ),
    ).toMatchObject({
      contractNet: null,
      billedNet: 0,
      unbilledNet: null,
      billingPercent: null,
      incompleteInvoiceCount: 1,
    });
  });
});
