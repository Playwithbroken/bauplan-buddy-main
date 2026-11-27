import {
  buildWeeklyCapacityPreview,
  buildQuotePipelineHistoryEntries,
  defaultQuotePipelineSettings,
  getWeightedQuoteAmount,
  getWinProbability,
  getQuotePipelineWarnings,
} from "@/domain/quotePipeline";
import type { WorkspaceItem } from "@/domain/workspace";

const quote = (
  updates: Partial<WorkspaceItem> = {},
): WorkspaceItem => ({
  id: "ANG-001",
  title: "Treppenanlage",
  subtitle: "Beispielkunde",
  status: "Gesendet",
  amount: 100_000,
  date: "2026-07-01",
  pipelineStatus: "Rückfrage vom Kunden",
  constructionHours: 40,
  workshopHours: 200,
  assemblyHours: 80,
  executionStart: "2026-08-03",
  executionEnd: "2026-08-14",
  ...updates,
});

describe("quote pipeline", () => {
  it("uses status defaults but accepts a manual probability", () => {
    expect(getWinProbability(quote())).toBe(40);
    expect(getWinProbability(quote({ winProbability: 55 }))).toBe(55);
  });

  it("calculates the weighted order value", () => {
    expect(getWeightedQuoteAmount(quote())).toBe(40_000);
    expect(
      getWeightedQuoteAmount(
        quote({ pipelineStatus: "Auftrag erhalten", winProbability: 20 }),
      ),
    ).toBe(100_000);
  });

  it("keeps secure, expected and maximum weekly load separate", () => {
    const rows = buildWeeklyCapacityPreview(
      [quote()],
      "workshop",
      defaultQuotePipelineSettings,
    ).filter((row) => row.maximum > 0);

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      secure: 0,
      expected: 40,
      maximum: 100,
    });
  });

  it("identifies overdue sales actions and expired validity", () => {
    expect(
      getQuotePipelineWarnings(
        quote({
          nextFollowUpDate: "2026-07-20",
          expectedDecisionDate: "2026-07-25",
          quoteValidUntil: "2026-07-10",
        }),
        "2026-07-30",
      ).map((warning) => warning.code),
    ).toEqual([
      "follow_up_overdue",
      "decision_overdue",
      "validity_expired",
    ]);
  });

  it("requires a reason for rejected and lost quotes", () => {
    expect(
      getQuotePipelineWarnings(
        quote({ pipelineStatus: "Verloren" }),
        "2026-07-30",
      )[0].code,
    ).toBe("rejection_reason_missing");
  });

  it("records status and probability changes with old and new values", () => {
    const entries = buildQuotePipelineHistoryEntries(
      quote({ winProbability: 40 }),
      {
        pipelineStatus: "Nachverhandlung",
        winProbability: 60,
      },
      "2026-07-30T12:00:00.000Z",
      () => "history-id",
    );

    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      field: "pipelineStatus",
      previousValue: "Rückfrage vom Kunden",
      nextValue: "Nachverhandlung",
    });
    expect(entries[1]).toMatchObject({
      field: "winProbability",
      previousValue: 40,
      nextValue: 60,
    });
  });
});
