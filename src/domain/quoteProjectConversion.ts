import { getQuoteAmounts } from "@/domain/quoteConditions";
import { isWonQuote } from "@/domain/quotePipeline";
import type {
  CommercialLineItem,
  LocalWorkspace,
  WorkspaceItem,
} from "@/domain/workspace";

export type QuoteProjectConversionPreview = {
  quote: WorkspaceItem;
  existingProject: WorkspaceItem | null;
  project: WorkspaceItem | null;
  eligible: boolean;
  reason: "ready" | "not_won" | "already_converted";
};

export type QuoteProjectConversionResult = {
  workspace: LocalWorkspace;
  project: WorkspaceItem | null;
  created: boolean;
  reason: "created" | "not_found" | "not_won" | "already_converted";
};

function cloneLineItems(
  items: CommercialLineItem[] | undefined,
  projectId: string,
) {
  return items?.map((item, index) => ({
    ...item,
    id: `${projectId}-POS-${String(index + 1).padStart(3, "0")}`,
  }));
}

function findConvertedProject(
  quote: WorkspaceItem,
  projects: WorkspaceItem[],
) {
  return (
    projects.find((project) => project.quoteId === quote.id) ??
    projects.find((project) => project.id === quote.projectId) ??
    null
  );
}

function buildProject(
  quote: WorkspaceItem,
  projectId: string,
  convertedAt: string,
): WorkspaceItem {
  const quoteAmounts = getQuoteAmounts(quote);
  return {
    id: projectId,
    title: quote.title,
    subtitle: `Aus Angebot ${quote.id}`,
    status: "Aktiv",
    amount:
      quoteAmounts.amountAfterDiscount ??
      quoteAmounts.baseAmount ??
      quote.amount,
    lineItems: cloneLineItems(quote.lineItems, projectId),
    date: quote.executionStart || convertedAt,
    customerId: quote.customerId,
    quoteId: quote.id,
    executionStart: quote.executionStart,
    executionEnd: quote.executionEnd,
    constructionHours: quote.constructionHours,
    workshopHours: quote.workshopHours,
    assemblyHours: quote.assemblyHours,
  };
}

export function previewQuoteProjectConversion(
  quote: WorkspaceItem,
  projects: WorkspaceItem[],
  projectId: string,
  convertedAt: string,
): QuoteProjectConversionPreview {
  const existingProject = findConvertedProject(quote, projects);
  if (existingProject) {
    return {
      quote,
      existingProject,
      project: existingProject,
      eligible: false,
      reason: "already_converted",
    };
  }
  if (!isWonQuote(quote)) {
    return {
      quote,
      existingProject: null,
      project: null,
      eligible: false,
      reason: "not_won",
    };
  }
  return {
    quote,
    existingProject: null,
    project: buildProject(quote, projectId, convertedAt),
    eligible: true,
    reason: "ready",
  };
}

export function convertWonQuoteToProject(
  workspace: LocalWorkspace,
  quoteId: string,
  projectId: string,
  convertedAt: string,
): QuoteProjectConversionResult {
  const quote = workspace.quotes.find((item) => item.id === quoteId);
  if (!quote) {
    return {
      workspace,
      project: null,
      created: false,
      reason: "not_found",
    };
  }

  const preview = previewQuoteProjectConversion(
    quote,
    workspace.projects,
    projectId,
    convertedAt,
  );
  if (preview.reason === "already_converted") {
    const existingProject = preview.existingProject;
    const repairedWorkspace =
      existingProject && quote.projectId !== existingProject.id
        ? {
            ...workspace,
            quotes: workspace.quotes.map((item) =>
              item.id === quote.id
                ? { ...item, projectId: existingProject.id }
                : item,
            ),
          }
        : workspace;
    return {
      workspace: repairedWorkspace,
      project: existingProject,
      created: false,
      reason: "already_converted",
    };
  }
  if (!preview.eligible || !preview.project) {
    return {
      workspace,
      project: null,
      created: false,
      reason: "not_won",
    };
  }

  return {
    workspace: {
      ...workspace,
      projects: [preview.project, ...workspace.projects],
      quotes: workspace.quotes.map((item) =>
        item.id === quote.id
          ? { ...item, projectId: preview.project?.id }
          : item,
      ),
    },
    project: preview.project,
    created: true,
    reason: "created",
  };
}
