import { buildAnonymizedPipelineRehearsalFixture } from "@/domain/quotePipelineRehearsal";
import type { WorkspaceItem } from "@/domain/workspace";

const quote = (updates: Partial<WorkspaceItem> = {}): WorkspaceItem => ({
  id: "ANG-FIRMA-2026-17",
  title: "Goldbeck Halle vertraulich",
  subtitle: "Beispiel Metallbau GmbH",
  status: "Gesendet",
  amount: 987654.32,
  date: "2026-07-01",
  customerId: "goldbeck-intern",
  quoteValidUntil: "2026-08-31",
  pipelineStatus: "Nachverhandlung",
  winProbability: 65,
  expectedDecisionDate: "2026-08-15",
  responsibleEstimator: "Erika Musterfrau",
  constructionHours: 180,
  workshopHours: 420,
  assemblyHours: 180,
  pipelineNotes: "Vertrauliche Preisverhandlung",
  ...updates,
});

describe("anonymized quote pipeline rehearsal fixture", () => {
  it("removes identities, free text, commercial values and original dates", () => {
    const fixture = buildAnonymizedPipelineRehearsalFixture(
      [quote()],
      {
        planningYear: 2026,
        targetUtilizationPercent: 85,
        constructionWeeklyHours: 180,
        workshopWeeklyHours: 420,
        assemblyWeeklyHours: 200,
      },
      [
        {
          localQuoteId: "ANG-FIRMA-2026-17",
          remoteQuoteId: "remote-secret-id",
          remoteQuoteNumber: "ANG-2026-4711",
          confirmedAt: "2026-07-31T10:00:00.000Z",
        },
      ],
    );
    const serialized = JSON.stringify(fixture);

    for (const secret of [
      "Goldbeck",
      "Metallbau GmbH",
      "ANG-FIRMA-2026-17",
      "goldbeck-intern",
      "Erika Musterfrau",
      "Vertrauliche Preisverhandlung",
      "remote-secret-id",
      "ANG-2026-4711",
      "987654.32",
      "2026-08-31",
    ]) {
      expect(serialized).not.toContain(secret);
    }
    expect(fixture).toEqual(
      expect.objectContaining({
        schemaVersion: 1,
        kind: "bauplan-quote-pipeline-rehearsal",
        sourceRecordCount: 1,
      }),
    );
    expect(fixture.quotes[0]).toEqual(
      expect.objectContaining({
        localQuoteId: "LOCAL-0001",
        title: "Angebot 0001",
        customerId: "CUSTOMER-001",
        totalAmount: 10137,
        pipelineStatus: "Nachverhandlung",
        winProbability: 65,
        responsibleEstimator: "PERSON-001",
        notesPresent: true,
        confirmedMapping: {
          remoteQuoteId: "REMOTE-0001",
          remoteQuoteNumber: "ANG-TEST-0001",
        },
      }),
    );
  });

  it("preserves equality relationships without retaining source values", () => {
    const fixture = buildAnonymizedPipelineRehearsalFixture(
      [
        quote(),
        quote({
          id: "ANG-FIRMA-2026-18",
          title: "Zweites Angebot",
          date: "2026-07-02",
          responsibleEstimator: "Erika Musterfrau",
        }),
      ],
      {
        planningYear: 2026,
        targetUtilizationPercent: 85,
        constructionWeeklyHours: 180,
        workshopWeeklyHours: 420,
        assemblyWeeklyHours: 200,
      },
      [],
    );

    expect(fixture.quotes[0].customerId).toBe(fixture.quotes[1].customerId);
    expect(fixture.quotes[0].totalAmount).toBe(
      fixture.quotes[1].totalAmount,
    );
    expect(fixture.quotes[0].responsibleEstimator).toBe(
      fixture.quotes[1].responsibleEstimator,
    );
    expect(fixture.quotes[0].quoteDate).not.toBe(
      fixture.quotes[1].quoteDate,
    );
    expect(fixture.quotes[0].capacity.constructionHours).toBe(
      fixture.quotes[0].capacity.assemblyHours,
    );
  });
});
