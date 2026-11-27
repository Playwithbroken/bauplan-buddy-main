import {
  buildWorkforceCapacityComparison,
  buildWorkforceWeeklyCapacity,
  normalizeWorkforceCapacityEvents,
  normalizeWorkforceMembers,
} from "@/domain/workforceCapacity";

const members = normalizeWorkforceMembers([
  {
    id: "MA-001",
    name: "Erika Stahl",
    area: "workshop",
    qualifications: ["Schweissen"],
    weeklyHours: 40,
    plannablePercent: 85,
    active: true,
  },
]);

describe("workforce weekly capacity", () => {
  it("calculates regular capacity at the explicit plannable percentage", () => {
    const rows = buildWorkforceWeeklyCapacity(
      members,
      [],
      "2026-08-03",
      "2026-08-07",
    );

    expect(rows).toEqual([
      expect.objectContaining({
        week: "2026-KW32",
        area: "workshop",
        grossHours: 40,
        netHours: 40,
        plannableHours: 34,
      }),
    ]);
  });

  it("subtracts absence once and adds overtime without utilization reduction", () => {
    const events = normalizeWorkforceCapacityEvents(
      [
        {
          id: "ABW-001",
          type: "vacation",
          start: "2026-08-03",
          end: "2026-08-03",
          memberId: "MA-001",
        },
        {
          id: "ABW-002",
          type: "holiday",
          start: "2026-08-03",
          end: "2026-08-03",
          area: "workshop",
        },
        {
          id: "ABW-003",
          type: "overtime",
          start: "2026-08-07",
          end: "2026-08-07",
          memberId: "MA-001",
          hoursPerDay: 2,
        },
      ],
      members,
    );
    const [row] = buildWorkforceWeeklyCapacity(
      members,
      events,
      "2026-08-03",
      "2026-08-07",
    );

    expect(row.absenceHours).toBe(8);
    expect(row.additionalHours).toBe(2);
    expect(row.netHours).toBe(34);
    expect(row.plannableHours).toBe(29.2);
  });

  it("marks demand above plannable capacity as a bottleneck", () => {
    const capacity = buildWorkforceWeeklyCapacity(
      members,
      [],
      "2026-08-03",
      "2026-08-07",
    );
    const comparison = buildWorkforceCapacityComparison(capacity, [
      {
        week: "2026-KW32",
        construction: 0,
        workshop: 41,
        assembly: 0,
      },
    ]);

    const workshop = comparison.find((row) => row.area === "workshop");
    expect(workshop?.balanceHours).toBe(-7);
    expect(workshop?.bottleneck).toBe(true);
    expect(workshop?.utilizationPercent).toBe(121);
  });

  it("reports demand in an area without staff as a bottleneck", () => {
    const [construction] = buildWorkforceCapacityComparison([], [
      {
        week: "2026-KW32",
        construction: 10,
        workshop: 0,
        assembly: 0,
      },
    ]);

    expect(construction).toMatchObject({
      area: "construction",
      plannableHours: 0,
      requiredHours: 10,
      balanceHours: -10,
      bottleneck: true,
    });
  });

  it("rejects invalid and orphaned local records", () => {
    expect(
      normalizeWorkforceMembers([
        { id: "MA-X", name: "", area: "workshop" },
      ]),
    ).toEqual([]);
    expect(
      normalizeWorkforceCapacityEvents(
        [
          {
            id: "ABW-X",
            type: "vacation",
            start: "2026-08-01",
            end: "2026-08-02",
            memberId: "UNKNOWN",
          },
        ],
        members,
      ),
    ).toEqual([]);
  });

  it("normalizes an optional internal full-cost rate defensively", () => {
    const [rated] = normalizeWorkforceMembers([
      {
        ...members[0],
        id: "MA-RATE",
        internalHourlyCostRate: 73.456,
      },
    ]);
    const [capped] = normalizeWorkforceMembers([
      {
        ...members[0],
        id: "MA-CAPPED",
        internalHourlyCostRate: 5000,
      },
    ]);
    const [invalid] = normalizeWorkforceMembers([
      {
        ...members[0],
        id: "MA-NO-RATE",
        internalHourlyCostRate: -1,
      },
    ]);

    expect(rated.internalHourlyCostRate).toBe(73.46);
    expect(capped.internalHourlyCostRate).toBe(1000);
    expect(invalid).not.toHaveProperty("internalHourlyCostRate");
  });
});
