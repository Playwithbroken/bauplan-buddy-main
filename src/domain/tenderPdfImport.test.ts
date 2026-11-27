import { normalizePdfTextItems } from "./tenderPdfText";

describe("normalizePdfTextItems", () => {
  it("keeps extracted PDF text readable by preserving line breaks", () => {
    expect(
      normalizePdfTextItems([
        { str: "Projekt", hasEOL: false },
        { str: "10756", hasEOL: true },
        { str: "1.1.10", hasEOL: false },
        { str: "Stahlbau", hasEOL: false },
        { str: "3,000 to", hasEOL: true },
      ]),
    ).toBe("Projekt 10756\n1.1.10 Stahlbau 3,000 to");
  });

  it("skips empty fragments from PDF extraction", () => {
    expect(
      normalizePdfTextItems([
        { str: "" },
        { str: "  " },
        { str: "LV", hasEOL: false },
        { str: "Stahlbau", hasEOL: true },
      ]),
    ).toBe("LV Stahlbau");
  });
});
