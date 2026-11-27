import { defaultQuotePipelineSettings } from "@/domain/quotePipeline";
import type { WorkspaceRepository } from "@/domain/repository";
import type { LocalWorkspace } from "@/domain/workspace";
import {
  createWorkspaceEntityRepository,
  WorkspaceEntityConflictError,
  WorkspaceEntityNotFoundError,
} from "@/domain/workspaceEntityRepository";

function createWorkspace(): LocalWorkspace {
  return {
    projects: [],
    quotes: [
      {
        id: "ANG-001",
        title: "Angebot",
        subtitle: "Kunde",
        status: "Entwurf",
        date: "2026-08-19",
        projectId: "PRJ-001",
      },
    ],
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
}

function createMemoryRepository(initial = createWorkspace()) {
  let workspace = initial;
  const repository: WorkspaceRepository = {
    read: () => workspace,
    write: (next) => {
      workspace = next;
    },
  };
  return { repository, read: () => workspace };
}

describe("workspace entity repository", () => {
  it("creates, reads and updates one collection through the shared contract", () => {
    const memory = createMemoryRepository();
    const projects = createWorkspaceEntityRepository(
      memory.repository,
      "projects",
    );
    projects.create({
      id: "PRJ-001",
      title: "Werkhalle Nord",
      subtitle: "Stahlbau",
      status: "Aktiv",
      date: "2026-08-19",
    });

    expect(projects.findById("PRJ-001")?.title).toBe("Werkhalle Nord");
    expect(
      projects.update("PRJ-001", {
        id: "PRJ-MANIPULIERT",
        status: "Pausiert",
      }),
    ).toMatchObject({ id: "PRJ-001", status: "Pausiert" });
    expect(memory.read().projects).toHaveLength(1);
  });

  it("rejects duplicate creates and updates of unknown records", () => {
    const memory = createMemoryRepository();
    const projects = createWorkspaceEntityRepository(
      memory.repository,
      "projects",
    );
    const project = {
      id: "PRJ-001",
      title: "Werkhalle Nord",
      subtitle: "Stahlbau",
      status: "Aktiv",
      date: "2026-08-19",
    };
    projects.create(project);

    expect(() => projects.create(project)).toThrow(
      WorkspaceEntityConflictError,
    );
    expect(() => projects.update("PRJ-404", { status: "Aktiv" })).toThrow(
      WorkspaceEntityNotFoundError,
    );
  });

  it("preserves newer quote fields when a basic edit updates only selected fields", () => {
    const memory = createMemoryRepository();
    const quotes = createWorkspaceEntityRepository(
      memory.repository,
      "quotes",
    );

    memory.repository.write({
      ...memory.read(),
      quotes: memory.read().quotes.map((quote) => ({
        ...quote,
        pipelineStage: "won" as const,
        pipelineNote: "Freigabe vom 20.08.2026",
      })),
    });

    quotes.update("ANG-001", { title: "Angebot Werkhalle" });

    expect(memory.read().quotes[0]).toMatchObject({
      title: "Angebot Werkhalle",
      pipelineStage: "won",
      pipelineNote: "Freigabe vom 20.08.2026",
    });
  });

  it("deletes through the existing relationship-aware workspace rule", () => {
    const workspace = createWorkspace();
    workspace.projects = [
      {
        id: "PRJ-001",
        title: "Werkhalle Nord",
        subtitle: "Stahlbau",
        status: "Aktiv",
        date: "2026-08-19",
      },
    ];
    const memory = createMemoryRepository(workspace);
    const projects = createWorkspaceEntityRepository(
      memory.repository,
      "projects",
    );

    projects.delete("PRJ-001");

    expect(memory.read().projects).toEqual([]);
    expect(memory.read().quotes[0].projectId).toBeUndefined();
    expect(() => projects.delete("PRJ-001")).toThrow(
      WorkspaceEntityNotFoundError,
    );
  });
});
