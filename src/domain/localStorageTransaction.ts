export type LocalStorageTransactionPhase =
  | "snapshot"
  | "write"
  | "rollback";

export class LocalStorageTransactionError extends Error {
  constructor(
    public readonly phase: LocalStorageTransactionPhase,
    public readonly cause: unknown,
    public readonly operationError?: unknown,
  ) {
    super(`Lokale Speichertransaktion fehlgeschlagen: ${phase}`);
    this.name = "LocalStorageTransactionError";
  }
}

type TransactionStorage = Pick<
  Storage,
  "getItem" | "setItem" | "removeItem"
>;

export function commitLocalStorageTransaction(
  storage: TransactionStorage,
  keys: string[],
  operation: () => void,
) {
  const uniqueKeys = [...new Set(keys)];
  const snapshots = new Map<string, string | null>();

  try {
    for (const key of uniqueKeys) snapshots.set(key, storage.getItem(key));
  } catch (error) {
    throw new LocalStorageTransactionError("snapshot", error);
  }

  try {
    operation();
  } catch (operationError) {
    let rollbackError: unknown;
    for (const key of uniqueKeys) {
      try {
        const previousValue = snapshots.get(key) ?? null;
        if (previousValue === null) storage.removeItem(key);
        else storage.setItem(key, previousValue);
      } catch (error) {
        rollbackError ??= error;
      }
    }

    if (rollbackError) {
      throw new LocalStorageTransactionError(
        "rollback",
        rollbackError,
        operationError,
      );
    }
    throw new LocalStorageTransactionError("write", operationError);
  }
}
