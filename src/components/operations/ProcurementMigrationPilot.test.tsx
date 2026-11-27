import { fireEvent, render, screen } from "@testing-library/react";
import ProcurementMigrationPilot from "@/components/operations/ProcurementMigrationPilot";
import { DialogManagerProvider } from "@/contexts/DialogManagerContext";
import { getEnvVar } from "@/utils/env";

jest.mock("@/utils/env", () => ({
  getEnvVar: jest.fn(),
}));

const getEnvVarMock = jest.mocked(getEnvVar);

describe("ProcurementMigrationPilot", () => {
  beforeEach(() => {
    getEnvVarMock.mockImplementation((key) =>
      key === "VITE_PROCUREMENT_MIGRATION_PILOT" ? "true" : undefined,
    );
  });

  it("bleibt ohne ausdrückliches Pilotflag verborgen", () => {
    getEnvVarMock.mockReturnValue(undefined);

    render(
      <DialogManagerProvider>
        <ProcurementMigrationPilot
          currentUserRole="Admin"
          purchaseOrders={[]}
          goodsReceipts={[]}
          supplierInvoices={[]}
        />
      </DialogManagerProvider>,
    );

    expect(
      screen.queryByRole("button", { name: "Servermigration prüfen" }),
    ).not.toBeInTheDocument();
  });

  it("bleibt für Rollen ohne Administrationsrecht verborgen", () => {
    render(
      <DialogManagerProvider>
        <ProcurementMigrationPilot
          currentUserRole="Projektleitung"
          purchaseOrders={[]}
          goodsReceipts={[]}
          supplierInvoices={[]}
        />
      </DialogManagerProvider>,
    );

    expect(
      screen.queryByRole("button", { name: "Servermigration prüfen" }),
    ).not.toBeInTheDocument();
  });

  it("zeigt Admins den Piloten und sperrt eine leere Übertragung", () => {
    render(
      <DialogManagerProvider>
        <ProcurementMigrationPilot
          currentUserRole="Admin"
          purchaseOrders={[]}
          goodsReceipts={[]}
          supplierInvoices={[]}
        />
      </DialogManagerProvider>,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Servermigration prüfen" }),
    );

    expect(
      screen.getByRole("button", { name: "Vorschau erstellen" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Jetzt einmalig übertragen" }),
    ).toBeDisabled();
  });
});
