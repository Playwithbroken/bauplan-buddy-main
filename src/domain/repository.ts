import type { LocalWorkspace, WorkspaceItem } from "@/domain/workspace";

/**
 * Persistence boundary for the product modules. Desktop and web adapters must
 * implement this contract; pages must not depend on their storage mechanism.
 */
export interface WorkspaceRepository {
  read(): LocalWorkspace;
  write(workspace: LocalWorkspace): void;
}

export interface EntityRepository<TItem extends WorkspaceItem> {
  list(): TItem[];
  findById(id: string): TItem | undefined;
  create(item: TItem): TItem;
  update(id: string, changes: Partial<TItem>): TItem;
  delete(id: string): void;
}
