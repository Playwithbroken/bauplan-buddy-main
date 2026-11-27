import {
  convertWonQuoteToProject,
  previewQuoteProjectConversion,
} from "@/domain/quoteProjectConversion";
import type { LocalWorkspace, WorkspaceItem } from "@/domain/workspace";
import { defaultQuotePipelineSettings } from "@/domain/quotePipeline";

const quote = (updates: Partial<WorkspaceItem> = {}): WorkspaceItem => ({
  id: "ANG-042",
  title: "Stahlbau Halle",
  subtitle: "Beispielkunde",
  status: "Angenommen",
  amount: 125_000,
  lineItems: [
    {
      id: "POS-001",
      description: "Stahlkonstruktion",
      quantity: 10,
      unitPrice: 12_500,
      unit: "t",
    },
  ],
  date: "2026-07-01",
  customerId: "KND-007",
  pipelineStatus: "Auftrag erhalten",
  executionStart: "2026-09-01",
  executionEnd: "2026-10-15",
  workshopHours: 800,
  ...updates,
});

const workspace = (sourceQuote = quote()): LocalWorkspace => ({
  projects: [],
  quotes: [sourceQuote],
  invoices: [],
  customers: [],
  appointments: [],
  documents: [],
  tenderExperiences: [],
  tenderTabularProfiles: [],
  tenderPlanReviews: [],
  tenderPlanCalibrations: [],
  quotePipelineSettings: defaultQuotePipelineSettings,
  quotePipelineHistory: [],
  quotePipelineMigrationMappings: [],
});

describe("quote project conversion", () => {
  it("previews and creates a linked project from a won quote", () => {
    const preview = previewQuoteProjectConversion(
      quote(),
      [],
      "PRJ-014",
      "2026-07-31",
    );
    expect(preview).toMatchObject({
      eligible: true,
      reason: "ready",
      project: {
        id: "PRJ-014",
        title: "Stahlbau Halle",
        amount: 125_000,
        customerId: "KND-007",
        quoteId: "ANG-042",
        date: "2026-09-01",
        workshopHours: 800,
      },
    });

    const result = convertWonQuoteToProject(
      workspace(),
      "ANG-042",
      "PRJ-014",
      "2026-07-31",
    );
    expect(result.created).toBe(true);
    expect(result.workspace.projects).toHaveLength(1);
    expect(result.workspace.quotes[0].projectId).toBe("PRJ-014");
    expect(result.workspace.projects[0].lineItems).toEqual([
      expect.objectContaining({
        id: "PRJ-014-POS-001",
        description: "Stahlkonstruktion",
      }),
    ]);
    expect(result.workspace.projects[0].lineItems).not.toBe(
      result.workspace.quotes[0].lineItems,
    );
  });

  it("blocks quotes that have not been won", () => {
    const source = workspace(
      quote({ pipelineStatus: "Angebot abgegeben", status: "Gesendet" }),
    );
    const result = convertWonQuoteToProject(
      source,
      "ANG-042",
      "PRJ-014",
      "2026-07-31",
    );
    expect(result.reason).toBe("not_won");
    expect(result.workspace).toBe(source);
  });

  it("returns the existing project and never creates a duplicate", () => {
    const first = convertWonQuoteToProject(
      workspace(),
      "ANG-042",
      "PRJ-014",
      "2026-07-31",
    );
    const second = convertWonQuoteToProject(
      first.workspace,
      "ANG-042",
      "PRJ-015",
      "2026-08-01",
    );
    expect(second).toMatchObject({
      created: false,
      reason: "already_converted",
      project: { id: "PRJ-014" },
    });
    expect(second.workspace.projects).toHaveLength(1);
  });
});
