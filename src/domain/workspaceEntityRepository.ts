import type {
  EntityRepository,
  WorkspaceRepository,
} from "@/domain/repository";
import { deleteWorkspaceItem } from "@/domain/relationships";
import type {
  WorkspaceCollection,
  WorkspaceItem,
} from "@/domain/workspace";

export class WorkspaceEntityNotFoundError extends Error {
  constructor(collection: WorkspaceCollection, id: string) {
    super(`Eintrag ${id} wurde in ${collection} nicht gefunden.`);
    this.name = "WorkspaceEntityNotFoundError";
  }
}

export class WorkspaceEntityConflictError extends Error {
  constructor(collection: WorkspaceCollection, id: string) {
    super(`Eintrag ${id} ist in ${collection} bereits vorhanden.`);
    this.name = "WorkspaceEntityConflictError";
  }
}

export function createWorkspaceEntityRepository<
  TItem extends WorkspaceItem = WorkspaceItem,
>(
  workspaceRepository: WorkspaceRepository,
  collection: WorkspaceCollection,
): EntityRepository<TItem> {
  const list = () =>
    [...workspaceRepository.read()[collection]] as TItem[];

  return {
    list,
    findById(id) {
      return list().find((item) => item.id === id);
    },
    create(item) {
      const workspace = workspaceRepository.read();
      if (workspace[collection].some((existing) => existing.id === item.id)) {
        throw new WorkspaceEntityConflictError(collection, item.id);
      }
      workspaceRepository.write({
        ...workspace,
        [collection]: [item, ...workspace[collection]],
      });
      return item;
    },
    update(id, changes) {
      const workspace = workspaceRepository.read();
      const current = workspace[collection].find((item) => item.id === id);
      if (!current) throw new WorkspaceEntityNotFoundError(collection, id);
      const { id: _ignoredId, ...safeChanges } = changes;
      const updated = { ...current, ...safeChanges, id } as TItem;
      workspaceRepository.write({
        ...workspace,
        [collection]: workspace[collection].map((item) =>
          item.id === id ? updated : item,
        ),
      });
      return updated;
    },
    delete(id) {
      const workspace = workspaceRepository.read();
      if (!workspace[collection].some((item) => item.id === id)) {
        throw new WorkspaceEntityNotFoundError(collection, id);
      }
      workspaceRepository.write(deleteWorkspaceItem(workspace, collection, id));
    },
  };
}
