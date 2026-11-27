import {
  buildCompanyArchiveIndex,
  classifyCompanyArchiveFile,
} from "@/domain/companyArchive";

describe("company archive", () => {
  const project = "L\\List Bau - 10756 - Laar - Logistikzentrum Borghese";

  it("builds one reviewed learning candidate from LV, calculation and plan", () => {
    const index = buildCompanyArchiveIndex([
      {
        relativePath: `${project}\\Ausschreibung bzw. Anfrage\\GAEB\\10756_LV.X83`,
        size: 215_000,
      },
      {
        relativePath: `${project}\\Kalkulationen\\1.2\\Pos. 1.2.10 Geländer.xls`,
        size: 472_000,
      },
      {
        relativePath: `${project}\\Pläne Auftraggeber\\10756_Grundriss.pdf`,
        size: 12_000_000,
      },
    ]);

    expect(index).toMatchObject({
      totalFiles: 3,
      excludedFiles: 0,
      learningCandidates: 1,
    });
    expect(index.projects[0]).toMatchObject({
      projectPath: project,
      learningCandidate: true,
      requiresReview: true,
    });
    expect(index.projects[0].tenderFiles).toHaveLength(1);
    expect(index.projects[0].calculationFiles).toHaveLength(1);
    expect(index.projects[0].planFiles).toHaveLength(1);
  });

  it("excludes Excel backups and empty files from learning", () => {
    const index = buildCompanyArchiveIndex([
      {
        relativePath: `${project}\\Kalkulationen\\Sicherungskopie von Pos. 1.2.10.xlk`,
        size: 472_000,
      },
      {
        relativePath: `${project}\\Kalkulationen\\Pos. 1.6.30 - Kopie.xls`,
        size: 100_000,
      },
      {
        relativePath: `${project}\\Kalkulationen\\Pos. 1.6.40.xls`,
        size: 0,
      },
    ]);

    expect(index.excludedFiles).toBe(3);
    expect(index.projects[0].calculationFiles).toHaveLength(0);
    expect(index.projects[0].learningCandidate).toBe(false);
  });

  it("never accepts absolute or traversing renderer paths", () => {
    expect(
      classifyCompanyArchiveFile({
        relativePath: "C:\\Windows\\System32\\hosts",
        size: 100,
      }).file,
    ).toMatchObject({
      usable: false,
      exclusionReason: "unsafe_path",
    });
    expect(
      classifyCompanyArchiveFile({
        relativePath: `${project}\\..\\secret.xls`,
        size: 100,
      }).file,
    ).toMatchObject({
      usable: false,
      exclusionReason: "unsafe_path",
    });
  });

  it("does not treat the copy template as a real project", () => {
    const index = buildCompanyArchiveIndex([
      {
        relativePath:
          "1 Angebotsstruktur - Ordnervorgabe zum Kopieren\\Kalkulationen\\Leeres Kalkulationsblatt.xls",
        size: 100_000,
      },
    ]);

    expect(index.projects).toEqual([]);
    expect(index.excludedFiles).toBe(1);
  });

  it("classifies correctly encoded German project folders", () => {
    const plan = classifyCompanyArchiveFile({
      relativePath: `${project}\\Pläne Auftraggeber\\Grundriss.pdf`,
      size: 12_000,
    });
    const order = classifyCompanyArchiveFile({
      relativePath: `${project}\\Auftrag bzw. Nachträge\\Auftrag.pdf`,
      size: 8_000,
    });

    expect(plan.file).toMatchObject({ category: "plan", usable: true });
    expect(order.file).toMatchObject({ category: "order", usable: true });
  });
});
