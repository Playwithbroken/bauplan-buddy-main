import {
  getLocalPdfHeaderFlow,
  getLocalPdfFilename,
  getLocalPdfRows,
  getLocalPdfColumnAnchor,
  downloadLocalPdf,
  getLocalPdfTableStartHeight,
} from "@/domain/localPdfExport";
const mockPdfSave = jest.fn();
const mockPdfAddImage = jest.fn();
const mockPdfText = jest.fn();
jest.mock('jspdf', () => ({ jsPDF: jest.fn().mockImplementation(() => ({
  internal: { pageSize: { getWidth: () => 210, getHeight: () => 297 } },
  setFillColor: jest.fn(), rect: jest.fn(), setTextColor: jest.fn(), setFont: jest.fn(), setFontSize: jest.fn(),
  text: mockPdfText, addImage: mockPdfAddImage, saveGraphicsState: jest.fn(), restoreGraphicsState: jest.fn(), clip: jest.fn(), discardPath: jest.fn(), setDrawColor: jest.fn(), line: jest.fn(), setLineWidth: jest.fn(), setPage: jest.fn(),
  getNumberOfPages: () => 1, splitTextToSize: (value: string) => [value], save: mockPdfSave,
})) }));

const layout = {
  logoSize: "medium" as const,
  logoPlacement: "beside" as const,
  letterhead: "Metallbau Muster GmbH",
  footer: "Berlin",
  paperSize: "A4" as const,
  orientation: "portrait" as const,
  marginPreset: "normal" as const,
};

describe("local PDF export", () => {
  it('embeds shared stationery for every local document kind and suppresses duplicate company furniture', async () => {
    const letterheadBackground = { name: 'Synthetic', dataUrl: 'data:image/jpeg;base64,/9j/2Q==', widthMm: 210, heightMm: 297 };
    for (const type of ['Angebot', 'Rechnung', 'Lieferschein', 'Bestellung'] as const) {
      mockPdfAddImage.mockClear(); mockPdfText.mockClear();
      await downloadLocalPdf({ type, id: 'MUSTER', title: 'Preview', layout: { ...layout, letterheadBackground }, sections: [] });
      expect(mockPdfAddImage).toHaveBeenCalledTimes(2);
      expect(mockPdfText.mock.calls.some(args => args[0] === layout.letterhead || args[0] === layout.footer)).toBe(false);
    }
    mockPdfAddImage.mockClear();
    await downloadLocalPdf({ type: 'Rechnung', id: 'MUSTER', title: 'Preview', layout: { ...layout, letterheadBackground, paper: 'letterhead' }, sections: [] });
    expect(mockPdfAddImage).not.toHaveBeenCalled();
  });
  it('reserves the table title, header and first row without demanding an entire oversized description', () => {
    expect(getLocalPdfTableStartHeight([1, 4, 1], [0, 1, 0], 100)).toBe(36);
    expect(getLocalPdfTableStartHeight([1, 100, 1], [0, 2, 0], 100)).toBe(32);
    expect(getLocalPdfTableStartHeight([1, 1], [0, 0], 100)).toBe(25);
  });
  it('checks the account again after PDF generation and prevents saving a late response', async () => {
    mockPdfSave.mockReset(); const guard = jest.fn(() => { throw new Error('pdf_account_changed'); });
    await expect(downloadLocalPdf({ type: 'Angebot', id: 'ANG-1', title: 'Synthetic', layout, sections: [] }, guard)).rejects.toThrow('pdf_account_changed');
    expect(guard).toHaveBeenCalledTimes(1); expect(mockPdfSave).not.toHaveBeenCalled();
  });
  it('valid exports still save once, after the optional account guard', async () => {
    const order: string[] = []; mockPdfSave.mockReset().mockImplementation(() => { order.push('save'); });
    await downloadLocalPdf({ type: 'Angebot', id: 'ANG-1', title: 'Synthetic', layout, sections: [] }, () => { order.push('guard'); });
    expect(order).toEqual(['guard', 'save']); expect(mockPdfSave).toHaveBeenCalledWith('bauplan-buddy-angebot-ANG-1.pdf');
  });
  it("anchors numeric cells at their own right edge, away from the description column", () => {
    expect(getLocalPdfColumnAnchor(100, 25, "right")).toBe(123);
    expect(getLocalPdfColumnAnchor(100, 25, "left")).toBe(102);
  });
  it("creates a stable, filesystem-safe filename", () => {
    expect(getLocalPdfFilename({ type: "Rechnung", id: "RE 12/2026" })).toBe(
      "bauplan-buddy-rechnung-RE-12-2026.pdf",
    );
    expect(getLocalPdfFilename({ type: "Lieferschein", id: "LS 12/2026" })).toBe(
      "bauplan-buddy-lieferschein-LS-12-2026.pdf",
    );
    expect(getLocalPdfFilename({ type: "Bestellung", id: "BE 12/2026" })).toBe(
      "bauplan-buddy-bestellung-BE-12-2026.pdf",
    );
  });

  it("keeps only printable rows", () => {
    expect(
      getLocalPdfRows([
        {
          title: "Abrechnung",
          rows: [
            { label: "Nummer", value: "RE-001" },
            { label: "Leer", value: "  " },
            { label: "Optional", value: undefined },
          ],
        },
      ]),
    ).toEqual([
      { label: "Nummer", value: "RE-001", section: "Abrechnung" },
    ]);
  });

  it("keeps a logo beside the letterhead in one shared header row", () => {
    const flow = getLocalPdfHeaderFlow(layout, {
      hasLogo: true,
      margin: 18,
      contentWidth: 174,
      cursorY: 18,
    });

    expect(flow.letterheadX).toBe(64);
    expect(flow.letterheadY).toBe(22);
    expect(flow.letterheadWidth).toBe(128);
    expect(flow.consumedHeight(9.6)).toBe(30);
  });

  it("places the letterhead below an above-positioned logo without overlap", () => {
    const flow = getLocalPdfHeaderFlow(
      { ...layout, logoPlacement: "above" },
      {
        hasLogo: true,
        margin: 18,
        contentWidth: 174,
        cursorY: 18,
      },
    );

    expect(flow.letterheadX).toBe(18);
    expect(flow.letterheadY).toBe(46);
    expect(flow.letterheadWidth).toBe(174);
    expect(flow.consumedHeight(9.6)).toBe(47.6);
  });
});
