import { zipSync } from "fflate";
import { Buffer } from "node:buffer";
import {
  createCompanyArchiveLearningReview,
  inspectCompanyArchiveZip,
  normalizeCompanyArchiveLearningReview,
} from "@/domain/companyArchiveZip";

function archiveFile(entries: Record<string, string>, name = "Firma.zip") {
  const zipped = zipSync(
    Object.fromEntries(
      Object.entries(entries).map(([path, value]) => [
        path,
        Uint8Array.from(Buffer.from(value, "utf8")),
      ]),
    ),
  );
  const bytes = Uint8Array.from(zipped);
  return {
    name,
    size: bytes.byteLength,
    arrayBuffer: async () => bytes.buffer,
  };
}

describe("company archive ZIP inspection", () => {
  it("indexes a complete project without extracting source contents", async () => {
    const project = "Goldbeck\\BI2290 - Bohnenkamp";
    const archiveProject = "Goldbeck/BI2290 - Bohnenkamp";
    const result = await inspectCompanyArchiveZip(
      archiveFile({
        [`${archiveProject}/Ausschreibung bzw. Anfrage/BI2290.X83`]: "tender",
        [`${archiveProject}/Kalkulationen/Pos. 01.02.0001.xls`]: "calculation",
        [`${archiveProject}/Pläne Auftraggeber/Grundriss.pdf`]: "plan",
        [`${archiveProject}/Auftrag bzw. Nachträge/Vertrag.pdf`]: "order",
      }),
    );

    expect(result).toMatchObject({ entryCount: 4 });
    expect(result.index.learningCandidates).toBe(1);
    expect(result.index.projects[0]).toMatchObject({
      projectPath: project,
      learningCandidate: true,
    });
    expect(result.warnings).toEqual(["manual_content_review_required"]);
  });

  it("creates a pending review with source provenance and hard safeguards", async () => {
    const result = await inspectCompanyArchiveZip(
      archiveFile({
        "Kunde/Projekt/Ausschreibung bzw. Anfrage/LV.pdf": "tender",
        "Kunde/Projekt/Kalkulationen/Kalkulation.xlsx": "calculation",
        "Kunde/Projekt/Pläne Auftraggeber/Plan.pdf": "plan",
      }),
    );
    const review = createCompanyArchiveLearningReview(
      result,
      result.index.projects[0],
      "2026-08-10T10:00:00.000Z",
    );

    expect(review).toMatchObject({
      schemaVersion: 2,
      status: "source_review",
      gates: {
        sourceReviewComplete: false,
        positionMappingComplete: false,
        commercialApprovalComplete: false,
      },
      safeguards: {
        sourceFilesRemainLocal: true,
        pricesAppliedAutomatically: false,
        requiresPositionMapping: true,
        requiresCommercialApproval: true,
      },
    });
    expect(review.evidence.planFiles).toHaveLength(1);
  });

  it("migrates a valid version-one review without weakening safeguards", () => {
    const migrated = normalizeCompanyArchiveLearningReview({
      schemaVersion: 1,
      archiveName: "Firma.zip",
      createdAt: "2026-08-10T10:00:00.000Z",
      status: "pending_review",
      projectPath: "Kunde\\Projekt",
      evidence: {
        tenderFiles: ["LV.pdf"],
        calculationFiles: ["Kalkulation.xlsx"],
        planFiles: ["Plan.pdf"],
        orderFiles: [],
      },
      safeguards: {
        sourceFilesRemainLocal: true,
        pricesAppliedAutomatically: false,
        requiresPositionMapping: true,
        requiresCommercialApproval: true,
      },
    });

    expect(migrated).toMatchObject({
      schemaVersion: 2,
      status: "source_review",
      createdAt: "2026-08-10T10:00:00.000Z",
      updatedAt: "2026-08-10T10:00:00.000Z",
      gates: {
        sourceReviewComplete: false,
        positionMappingComplete: false,
        commercialApprovalComplete: false,
      },
    });
    expect(migrated?.id).toMatch(/^archive-review-/);
  });

  it("preserves validated source analysis and individual decisions", () => {
    const normalized = normalizeCompanyArchiveLearningReview({
      schemaVersion: 2,
      archiveName: "Firma.zip",
      createdAt: "2026-08-10T10:00:00.000Z",
      updatedAt: "2026-08-10T11:00:00.000Z",
      status: "source_review",
      projectPath: "Kunde\\Projekt",
      evidence: {
        tenderFiles: ["LV.x83"],
        calculationFiles: ["Kalkulation.xlsx"],
        planFiles: ["Plan.pdf"],
        orderFiles: [],
      },
      gates: {},
      analysis: {
        analyzedAt: "2026-08-10T11:00:00.000Z",
        sources: [{
          path: "LV.x83",
          kind: "tender",
          status: "parsed",
          format: "x83",
          itemCount: 1,
          warnings: [],
        }],
        positionProposals: [{
          id: "position-1",
          sourcePath: "LV.x83",
          ordinal: "1.1.1",
          title: "Geländer",
          description: "",
          quantity: 2,
          unit: "m",
          type: "normal",
          confidence: "high",
          warnings: [],
          decision: "confirmed",
        }],
        calculationCandidates: [{
          id: "calculation-1",
          sourcePath: "Kalkulation.xlsx",
          label: "Kalkulation",
          sheetNames: ["Vorkalkulation"],
          indicators: ["Material"],
        }],
        positionMappings: [{
          positionProposalId: "position-1",
          calculationCandidateId: "calculation-1",
          mappedAt: "2026-08-10T11:30:00.000Z",
        }],
      },
    });

    expect(normalized?.analysis?.positionProposals[0].decision).toBe("confirmed");
    expect(normalized?.analysis?.positionMappings).toEqual([
      expect.objectContaining({ calculationCandidateId: "calculation-1" }),
    ]);
  });

  it("downgrades forged downstream gates when position mapping is incomplete", () => {
    const normalized = normalizeCompanyArchiveLearningReview({
      schemaVersion: 2,
      archiveName: "Firma.zip",
      createdAt: "2026-08-10T10:00:00.000Z",
      updatedAt: "2026-08-10T11:00:00.000Z",
      status: "approved",
      projectPath: "Kunde\\Projekt",
      evidence: {
        tenderFiles: ["LV.x83"],
        calculationFiles: ["Kalkulation.xlsx"],
        planFiles: ["Plan.pdf"],
        orderFiles: [],
      },
      gates: {
        sourceReviewComplete: true,
        positionMappingComplete: true,
        commercialApprovalComplete: true,
      },
      analysis: {
        analyzedAt: "2026-08-10T11:00:00.000Z",
        sources: [{
          path: "LV.x83",
          kind: "tender",
          status: "parsed",
          format: "x83",
          itemCount: 1,
          warnings: [],
        }],
        positionProposals: [{
          id: "position-1",
          sourcePath: "LV.x83",
          ordinal: "1.1.1",
          title: "Geländer",
          description: "",
          quantity: 1,
          unit: "m",
          type: "normal",
          confidence: "high",
          warnings: [],
          decision: "confirmed",
        }],
        calculationCandidates: [],
        positionMappings: [],
      },
    });

    expect(normalized).toMatchObject({
      status: "position_mapping",
      gates: {
        sourceReviewComplete: true,
        positionMappingComplete: false,
        commercialApprovalComplete: false,
      },
    });
  });

  it("rejects non-ZIP input and reports incomplete archives", async () => {
    await expect(
      inspectCompanyArchiveZip(
        (() => {
          const bytes = Uint8Array.from(Buffer.from("not a ZIP"));
          return {
          name: "Firma.zip",
            size: bytes.byteLength,
            arrayBuffer: async () => bytes.buffer,
          };
        })(),
      ),
    ).rejects.toThrow("kein gültiges ZIP-Archiv");

    const incomplete = await inspectCompanyArchiveZip(
      archiveFile({
        "Kunde/Projekt/Ausschreibung bzw. Anfrage/LV.pdf": "tender",
      }),
    );
    expect(incomplete.warnings).toContain("no_learning_candidate");
  });
});
