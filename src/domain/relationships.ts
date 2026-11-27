import type { LocalWorkspace, WorkspaceCollection } from "@/domain/workspace";
import { workspaceItemCollections } from "@/domain/workspace";

export type WorkspaceRelation = "customerId" | "projectId";

export function updateWorkspaceRelation(
  workspace: LocalWorkspace,
  collection: WorkspaceCollection,
  id: string,
  relation: WorkspaceRelation,
  value: string,
): LocalWorkspace {
  const nextValue = value || undefined;
  return {
    ...workspace,
    [collection]: workspace[collection].map((item) =>
      item.id === id ? { ...item, [relation]: nextValue } : item,
    ),
  };
}

export function deleteWorkspaceItem(
  workspace: LocalWorkspace,
  collection: WorkspaceCollection,
  id: string,
): LocalWorkspace {
  const relationToClear =
    collection === "customers"
      ? "customerId"
      : collection === "projects"
        ? "projectId"
        : undefined;
  const nextWorkspace: LocalWorkspace = {
    ...workspace,
    [collection]: workspace[collection].filter((item) => item.id !== id),
    tenderPlanReviews:
      collection === "documents"
        ? workspace.tenderPlanReviews.filter(
            (review) => review.documentId !== id,
          )
        : workspace.tenderPlanReviews,
  };

  if (!relationToClear) return nextWorkspace;

  workspaceItemCollections.forEach((key) => {
    nextWorkspace[key] = nextWorkspace[key].map((item) =>
      item[relationToClear] === id
        ? { ...item, [relationToClear]: undefined }
        : item,
    );
  });

  return nextWorkspace;
}
