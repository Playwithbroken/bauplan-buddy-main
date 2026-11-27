import type { WorkspaceRepository } from "@/domain/repository";
import type { LocalWorkspace } from "@/domain/workspace";

type LocalStorageLike = Pick<Storage, "getItem" | "setItem">;

export class WorkspacePersistenceError extends Error {
  constructor(
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = "WorkspacePersistenceError";
  }
}

export interface LocalStorageWorkspaceRepositoryOptions {
  storage: LocalStorageLike;
  key: string;
  fallback: LocalWorkspace;
  normalize(value: unknown): LocalWorkspace;
}

/**
 * Current desktop persistence adapter. Parsing and schema recovery stay here
 * so product components depend only on WorkspaceRepository.
 */
export function createLocalStorageWorkspaceRepository(
  options: LocalStorageWorkspaceRepositoryOptions,
): WorkspaceRepository {
  return {
    read() {
      try {
        const raw = options.storage.getItem(options.key);
        return options.normalize(raw ? JSON.parse(raw) : options.fallback);
      } catch {
        return options.fallback;
      }
    },
    write(workspace) {
      try {
        options.storage.setItem(options.key, JSON.stringify(workspace));
      } catch (error) {
        throw new WorkspacePersistenceError(
          "Der lokale Datenspeicher konnte nicht aktualisiert werden.",
          error,
        );
      }
    },
  };
}
