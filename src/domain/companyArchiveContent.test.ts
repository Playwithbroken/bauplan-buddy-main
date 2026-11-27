import { Buffer } from "node:buffer";
import { zipSync } from "fflate";
import { analyzeCompanyArchiveReviewSources } from "@/domain/companyArchiveContent";
import {
  createCompanyArchiveLearningReview,
  inspectCompanyArchiveZip,
} from "@/domain/companyArchiveZip";

function fileFromBytes(name: string, bytes: Uint8Array) {
  return {
    name,
    size: bytes.byteLength,
    arrayBuffer: async () =>
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  };
}

describe("company archive content analysis", () => {
  it("extracts only selected sources and keeps GAEB positions pending", async () => {
    const XLSX = await import("@e965/xlsx");
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([
        ["Kalkulation", "BI2290"],
        ["Material", "Personal", "Auftragswert"],
        ["Einheitspreis", 125.5],
        ["Auftragswert", "103.733,00 EUR"],
      ]),
      "Vorkalkulation",
    );
    const workbookOutput = XLSX.write(workbook, {
      type: "array",
      bookType: "xlsx",
    }) as ArrayBuffer | Uint8Array;
    const workbookBytes = workbookOutput instanceof Uint8Array
      ? workbookOutput
      : new Uint8Array(workbookOutput);
    const project = "Kunde/Projekt";
    const gaeb = `<?xml version="1.0" encoding="UTF-8"?>
      <GAEB><Prj><PrjNo>BI2290</PrjNo><PrjName>Testprojekt</PrjName>
      <BoQ><BoQNo>01</BoQNo><BoQName>Stahlbau</BoQName><BoQCtgy>
      <RNoPart>01</RNoPart><LblTx>Metallbau</LblTx><Item>
      <RNoPart>0010</RNoPart><Qty>12.5</Qty><QU>m</QU>
      <Description><CompleteText>Geländer liefern und montieren</CompleteText></Description>
      </Item></BoQCtgy></BoQ></Prj></GAEB>`;
    const zipped = zipSync({
      [`${project}/Ausschreibung bzw. Anfrage/Leistung.x83`]: Uint8Array.from(Buffer.from(gaeb)),
      [`${project}/Kalkulationen/Vorkalkulation.xlsx`]: workbookBytes,
      [`${project}/Pläne Auftraggeber/Lageplan.pdf`]: Uint8Array.from(Buffer.from("plan stays unopened")),
      [`${project}/Fotos/teueres-foto.jpg`]: Uint8Array.from(Buffer.from("confidential photo bytes")),
    });
    const archive = fileFromBytes("Projekt.zip", zipped);
    const inspection = await inspectCompanyArchiveZip(archive);
    const candidate = inspection.index.projects.find((item) => item.learningCandidate);
    expect(candidate).toBeDefined();
    const review = createCompanyArchiveLearningReview(
      inspection,
      candidate!,
      "2026-08-10T10:00:00.000Z",
    );

    const analysis = await analyzeCompanyArchiveReviewSources(
      archive,
      review,
      "2026-08-10T11:00:00.000Z",
    );

    expect(analysis.sources).toHaveLength(2);
    expect(analysis.sources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "tender", status: "parsed", itemCount: 1 }),
        expect.objectContaining({
          kind: "calculation",
          status: "parsed",
          indicators: expect.arrayContaining(["Material", "Personal/Lohn", "Auftragswert"]),
        }),
      ]),
    );
    expect(analysis.positionProposals).toEqual([
      expect.objectContaining({
        ordinal: "0.01.0010",
        title: "Geländer liefern und montieren",
        quantity: 12.5,
        unit: "m",
        decision: "pending",
      }),
    ]);
    expect(analysis.calculationCandidates).toEqual([
      expect.objectContaining({
        sourcePath: expect.stringContaining("Vorkalkulation.xlsx"),
        label: "Vorkalkulation",
        indicators: expect.arrayContaining(["Material", "Personal/Lohn"]),
      }),
    ]);
    expect(analysis.positionMappings).toEqual([]);
    expect(analysis.commercialEvidence).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          valueType: "unit_price",
          amount: 125.5,
          decision: "pending",
        }),
        expect.objectContaining({
          valueType: "project_total",
          amount: 103733,
          decision: "pending",
        }),
      ]),
    );
    expect(analysis.approvedExperiences).toEqual([]);
    expect(JSON.stringify(analysis)).not.toContain("plan stays unopened");
    expect(JSON.stringify(analysis)).not.toContain("confidential photo bytes");
    expect(JSON.stringify(analysis)).not.toContain("unitPrice");
  });

  it("rejects a differently named archive before extracting content", async () => {
    const zipped = zipSync({
      "Kunde/Projekt/Ausschreibung bzw. Anfrage/LV.x83": Uint8Array.from(Buffer.from("<GAEB />")),
      "Kunde/Projekt/Kalkulationen/Kalkulation.xlsx": Uint8Array.from([1]),
      "Kunde/Projekt/Pläne Auftraggeber/Plan.pdf": Uint8Array.from([1]),
    });
    const archive = fileFromBytes("Richtig.zip", zipped);
    const inspection = await inspectCompanyArchiveZip(archive);
    const candidate = inspection.index.projects.find((item) => item.learningCandidate);
    expect(candidate).toBeDefined();
    const review = createCompanyArchiveLearningReview(
      inspection,
      candidate!,
      "2026-08-10T10:00:00.000Z",
    );

    await expect(
      analyzeCompanyArchiveReviewSources(fileFromBytes("Falsch.zip", zipped), review),
    ).rejects.toThrow("ursprüngliche Archiv");
  });
});
