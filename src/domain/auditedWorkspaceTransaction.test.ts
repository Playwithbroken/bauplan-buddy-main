import {
  AuditedWorkspaceTransactionError,
  commitAuditedWorkspaceTransaction,
} from "@/domain/auditedWorkspaceTransaction";

describe("audited workspace transaction", () => {
  it("writes the audit journal before exposing the workspace change", () => {
    const order: string[] = [];

    commitAuditedWorkspaceTransaction({
      nextWorkspace: { invoices: ["RE-001"] },
      previousJournal: [],
      nextJournal: ["invoice.created"],
      writeJournal: () => order.push("journal"),
      writeWorkspace: () => order.push("workspace"),
    });

    expect(order).toEqual(["journal", "workspace"]);
  });

  it("does not write the workspace if the journal write fails", () => {
    const writeWorkspace = jest.fn();

    expect(() =>
      commitAuditedWorkspaceTransaction({
        nextWorkspace: { invoices: ["RE-001"] },
        previousJournal: [],
        nextJournal: ["invoice.created"],
        writeJournal: () => {
          throw new Error("journal full");
        },
        writeWorkspace,
      }),
    ).toThrow(
      expect.objectContaining<Partial<AuditedWorkspaceTransactionError>>({
        phase: "journal_write",
      }),
    );
    expect(writeWorkspace).not.toHaveBeenCalled();
  });

  it("restores the previous journal if the workspace write fails", () => {
    const writtenJournals: string[][] = [];

    expect(() =>
      commitAuditedWorkspaceTransaction({
        nextWorkspace: { invoices: ["RE-001"] },
        previousJournal: ["previous"],
        nextJournal: ["invoice.created", "previous"],
        writeJournal: (journal) => writtenJournals.push(journal),
        writeWorkspace: () => {
          throw new Error("workspace full");
        },
      }),
    ).toThrow(
      expect.objectContaining<Partial<AuditedWorkspaceTransactionError>>({
        phase: "workspace_write",
      }),
    );
    expect(writtenJournals).toEqual([
      ["invoice.created", "previous"],
      ["previous"],
    ]);
  });

  it("reports a failed journal rollback as the critical phase", () => {
    let journalWrites = 0;

    expect(() =>
      commitAuditedWorkspaceTransaction({
        nextWorkspace: { invoices: ["RE-001"] },
        previousJournal: ["previous"],
        nextJournal: ["invoice.created", "previous"],
        writeJournal: () => {
          journalWrites += 1;
          if (journalWrites === 2) throw new Error("rollback failed");
        },
        writeWorkspace: () => {
          throw new Error("workspace full");
        },
      }),
    ).toThrow(
      expect.objectContaining<Partial<AuditedWorkspaceTransactionError>>({
        phase: "journal_rollback",
      }),
    );
  });
});
