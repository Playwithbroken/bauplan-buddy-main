import { createLocalStorageWorkspaceRepository } from "@/domain/localStorageWorkspaceRepository";
import { defaultQuotePipelineSettings } from "@/domain/quotePipeline";
import type { LocalWorkspace } from "@/domain/workspace";

const fallback: LocalWorkspace = {
  projects: [],
  quotes: [],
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
  workforceMembers: [],
  workforceCapacityEvents: [],
  projectRiskCatalog: [],
};

function createRepository() {
  return createLocalStorageWorkspaceRepository({
    storage: window.localStorage,
    key: "bauplan-workspace-repository-test",
    fallback,
    normalize: (value) =>
      value &&
      typeof value === "object" &&
      Array.isArray((value as LocalWorkspace).projects)
        ? (value as LocalWorkspace)
        : fallback,
  });
}

describe("localStorage workspace repository", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("persists and restores the shared workspace contract", () => {
    const repository = createRepository();
    const workspace: LocalWorkspace = {
      ...fallback,
      projects: [
        {
          id: "PRJ-001",
          title: "Testprojekt",
          subtitle: "Lokaler Test",
          status: "Aktiv",
          date: "2026-07-10",
        },
      ],
      tenderExperiences: [
        {
          id: "EXP-001",
          sourceProjectName: "Referenzprojekt",
          lineItem: {
            ordinal: "1.1.10",
            title: "Stahlgelaender",
            description: "Liefern und montieren",
            unit: "m",
            type: "normal",
          },
          recipe: {
            lineItemOrdinal: "1.1.10",
            materialCost: 75,
            laborHours: 1.1,
            laborRate: 62,
            equipmentCost: 8,
            subcontractorCost: 0,
            overheadPercent: 12,
            riskPercent: 4,
            marginPercent: 9,
          },
          acceptedAt: "2026-07-12T12:00:00.000Z",
        },
      ],
    };

    repository.write(workspace);

    expect(createRepository().read()).toEqual(workspace);
  });

  it("falls back safely when stored data cannot be parsed", () => {
    window.localStorage.setItem("bauplan-workspace-repository-test", "{");

    expect(createRepository().read()).toEqual(fallback);
  });

  it("reports a failed local write instead of silently losing data", () => {
    const storage = {
      getItem: jest.fn(() => null),
      setItem: jest.fn(() => {
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      }),
    };
    const repository = createLocalStorageWorkspaceRepository({
      storage,
      key: "bauplan-workspace-repository-test",
      fallback,
      normalize: () => fallback,
    });

    expect(() => repository.write(fallback)).toThrow(
      "Der lokale Datenspeicher konnte nicht aktualisiert werden.",
    );
  });
});
