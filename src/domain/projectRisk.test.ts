import { assessProjectRisk, phaseNeedsDelayAction } from "@/domain/projectRisk";
import type { WorkspaceItem } from "@/domain/workspace";

const project: WorkspaceItem = {
  id: "PRJ-1", title: "Halle", subtitle: "", status: "Aktiv", date: "2026-07-31",
  projectBuffers: { phaseDays: 2, deliveryDays: 3, projectDays: 2, capacityHours: 10, managementReserveDays: 1 },
  projectPhases: [{ id: "PRJ-1-PH-01", name: "Fertigung", order: 1, plannedStart: "2026-08-03", plannedEnd: "2026-08-07", actualEnd: "2026-08-11", workdays: 5, plannedHours: 40, area: "workshop", predecessorIds: [], status: "Abgeschlossen", delayReason: "Maschine", countermeasure: "Schicht", delayOwner: "Leitung" }],
  projectRisks: [{ id: "PRJ-1-RSK-1", title: "Lieferung", category: "delivery", level: "Hoch", status: "Offen", phaseIds: [], impactDays: 5, impactHours: 0, reason: "Lieferant", countermeasure: "Alternative", owner: "Einkauf", identifiedAt: "2026-07-31T12:00:00.000Z" }],
};

describe("project risk and buffers", () => {
  it("derives buffer consumption and an endangered end date from evidence", () => {
    const result = assessProjectRisk(project);
    expect(result.phaseDelayDays).toBe(4);
    expect(result.deliveryRemaining).toBe(-2);
    expect(result.reserveRemaining).toBe(-3);
    expect(result.endDateAtRisk).toBe(true);
    expect(result.warnings).toContain("Endtermin gefaehrdet: Auch die Managementreserve reicht nicht aus.");
  });
  it("requires an action for delayed or blocked phases", () => {
    expect(phaseNeedsDelayAction(project.projectPhases![0])).toBe(true);
    expect(phaseNeedsDelayAction({ plannedStart: "2026-08-03", plannedEnd: "2026-08-07", status: "Geplant" })).toBe(false);
  });
});
