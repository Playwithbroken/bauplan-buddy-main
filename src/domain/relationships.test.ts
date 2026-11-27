import {
  deleteWorkspaceItem,
  updateWorkspaceRelation,
} from "@/domain/relationships";
import { defaultQuotePipelineSettings } from "@/domain/quotePipeline";
import type { LocalWorkspace } from "@/domain/workspace";

const workspace: LocalWorkspace = {
  customers: [
    {
      id: "KND-001",
      title: "Kunde",
      subtitle: "",
      status: "Aktiv",
      date: "2026-07-10",
    },
  ],
  projects: [
    {
      id: "PRJ-001",
      title: "Projekt",
      subtitle: "",
      status: "Aktiv",
      date: "2026-07-10",
      customerId: "KND-001",
    },
  ],
  quotes: [
    {
      id: "ANG-001",
      title: "Angebot",
      subtitle: "",
      status: "Entwurf",
      date: "2026-07-10",
      customerId: "KND-001",
      projectId: "PRJ-001",
    },
  ],
  invoices: [],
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

describe("workspace relationships", () => {
  it("updates a relationship without modifying unrelated records", () => {
    const next = updateWorkspaceRelation(
      workspace,
      "quotes",
      "ANG-001",
      "projectId",
      "PRJ-002",
    );

    expect(next.quotes[0]).toMatchObject({
      projectId: "PRJ-002",
      customerId: "KND-001",
    });
    expect(next.projects[0].customerId).toBe("KND-001");
  });

  it("clears references when a project or customer is deleted", () => {
    const withoutProject = deleteWorkspaceItem(
      workspace,
      "projects",
      "PRJ-001",
    );
    expect(withoutProject.projects).toEqual([]);
    expect(withoutProject.quotes[0]).toMatchObject({
      customerId: "KND-001",
      projectId: undefined,
    });

    const withoutCustomer = deleteWorkspaceItem(
      withoutProject,
      "customers",
      "KND-001",
    );
    expect(withoutCustomer.customers).toEqual([]);
    expect(withoutCustomer.quotes[0]).toMatchObject({
      customerId: undefined,
      projectId: undefined,
    });
  });

  it("removes plan reviews when their document is deleted", () => {
    const withPlanDocument: LocalWorkspace = {
      ...workspace,
      documents: [
        {
          id: "PLAN-001",
          title: "Plan.pdf",
          subtitle: "Importierter LV-Planbeleg",
          status: "Geprüft",
          date: "2026-07-14",
          documentKind: "tender-plan",
        },
      ],
      tenderPlanReviews: [
        {
          id: "lv::1.1::PLAN-001::p1",
          tenderKey: "lv",
          documentId: "PLAN-001",
          measurement: {
            id: "measurement-1",
            lineItemOrdinal: "1.1",
            quantity: 10,
            unit: "m",
            planName: "Plan",
            planRevision: "A",
            pageNumber: 1,
            method: "manual-length",
            confidence: "high",
            review: "confirmed",
            revisionStatus: "current",
          },
          createdAt: "2026-07-14T10:00:00.000Z",
          updatedAt: "2026-07-14T10:00:00.000Z",
        },
      ],
    };

    const next = deleteWorkspaceItem(withPlanDocument, "documents", "PLAN-001");

    expect(next.documents).toEqual([]);
    expect(next.tenderPlanReviews).toEqual([]);
  });
});
