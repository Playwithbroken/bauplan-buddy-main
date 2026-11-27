import {
  buildPipelineMigrationPatch,
  buildPipelineMigrationPreviewRequest,
  confirmPipelineMigrationMapping,
  removePipelineMigrationMapping,
} from "@/domain/quotePipelineMigration";
import type { WorkspaceItem } from "@/domain/workspace";

const localQuote = (
  updates: Partial<WorkspaceItem> = {},
): WorkspaceItem => ({
  id: "ANG-2026-0001",
  title: "Eingangsanlage",
  subtitle: "Kunde",
  status: "Gesendet",
  amount: 12_500,
  date: "2026-07-01",
  customerId: "customer-1",
  quoteValidUntil: "2026-08-01",
  ...updates,
});

describe("quote pipeline migration", () => {
  it("builds the strict versioned server preview request", () => {
    expect(
      buildPipelineMigrationPreviewRequest([
        localQuote({ quoteId: "server-quote-1" }),
      ]),
    ).toEqual({
      schemaVersion: 1,
      records: [
        {
          localQuoteId: "ANG-2026-0001",
          identifiers: ["server-quote-1", "ANG-2026-0001"],
          customerId: "customer-1",
          totalAmount: 12_500,
          validUntil: "2026-08-01",
        },
      ],
    });
  });

  it("deduplicates identifiers and represents missing relations explicitly", () => {
    expect(
      buildPipelineMigrationPreviewRequest([
        localQuote({
          quoteId: "ANG-2026-0001",
          customerId: undefined,
          quoteValidUntil: undefined,
        }),
      ]).records[0],
    ).toEqual(
      expect.objectContaining({
        identifiers: ["ANG-2026-0001"],
        customerId: null,
        validUntil: null,
      }),
    );
  });

  it("uses a confirmed server id as an exact preview identifier", () => {
    const request = buildPipelineMigrationPreviewRequest(
      [localQuote()],
      [
        {
          localQuoteId: "ANG-2026-0001",
          remoteQuoteId: "server-quote-1",
          remoteQuoteNumber: "ANG-2026-0042",
          confirmedAt: "2026-07-31T08:00:00.000Z",
        },
      ],
    );
    expect(request.records[0].identifiers).toEqual([
      "server-quote-1",
      "ANG-2026-0001",
    ]);
  });

  it("persists unique confirmations and allows removing them", () => {
    const mapping = {
      localQuoteId: "ANG-2026-0001",
      remoteQuoteId: "server-quote-1",
      remoteQuoteNumber: "ANG-2026-0042",
      confirmedAt: "2026-07-31T08:00:00.000Z",
    };
    const confirmed = confirmPipelineMigrationMapping([], mapping);
    expect(confirmed).toEqual([mapping]);
    expect(
      removePipelineMigrationMapping(confirmed, "ANG-2026-0001"),
    ).toEqual([]);
    expect(() =>
      confirmPipelineMigrationMapping(confirmed, {
        ...mapping,
        localQuoteId: "ANG-2026-0002",
      }),
    ).toThrow("bereits ANG-2026-0001 zugeordnet");
  });

  it("maps German local values to the backend contract", () => {
    expect(
      buildPipelineMigrationPatch(
        localQuote({
          pipelineStatus: "Nachverhandlung",
          winProbability: 65,
          competitionSituation: "Stark",
          workshopHours: 180,
          pipelineNotes: "Entscheidung im August",
        }),
      ),
    ).toEqual(
      expect.objectContaining({
        expectedUpdatedAt: null,
        pipelineStatus: "NEGOTIATION",
        winProbability: 65,
        competitionSituation: "HIGH",
        notes: "Entscheidung im August",
        capacity: {
          constructionHours: 0,
          workshopHours: 180,
          assemblyHours: 0,
        },
      }),
    );
  });
});
