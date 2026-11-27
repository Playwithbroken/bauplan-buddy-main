export type AuditedWorkspaceTransactionPhase =
  | "journal_write"
  | "workspace_write"
  | "journal_rollback";

export class AuditedWorkspaceTransactionError extends Error {
  constructor(
    readonly phase: AuditedWorkspaceTransactionPhase,
    readonly transactionCause?: unknown,
  ) {
    super(`Auditierte Workspace-Transaktion fehlgeschlagen: ${phase}.`);
    this.name = "AuditedWorkspaceTransactionError";
  }
}

type AuditedWorkspaceTransactionOptions<TWorkspace, TJournal> = {
  nextWorkspace: TWorkspace;
  previousJournal: TJournal;
  nextJournal: TJournal;
  writeWorkspace: (workspace: TWorkspace) => void;
  writeJournal: (journal: TJournal) => void;
};

/**
 * Commits the journal before the workspace so an invoice change cannot become
 * visible without its audit entry. localStorage writes are atomic per key; if
 * the workspace write fails, the previous journal is restored immediately.
 */
export function commitAuditedWorkspaceTransaction<TWorkspace, TJournal>({
  nextWorkspace,
  previousJournal,
  nextJournal,
  writeWorkspace,
  writeJournal,
}: AuditedWorkspaceTransactionOptions<TWorkspace, TJournal>) {
  try {
    writeJournal(nextJournal);
  } catch (cause) {
    throw new AuditedWorkspaceTransactionError("journal_write", cause);
  }

  try {
    writeWorkspace(nextWorkspace);
  } catch (cause) {
    try {
      writeJournal(previousJournal);
    } catch (rollbackCause) {
      throw new AuditedWorkspaceTransactionError(
        "journal_rollback",
        rollbackCause,
      );
    }
    throw new AuditedWorkspaceTransactionError("workspace_write", cause);
  }
}
