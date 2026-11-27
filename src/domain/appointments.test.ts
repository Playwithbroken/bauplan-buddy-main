import { APPOINTMENT_STATUSES, getAppointmentSummary } from "@/domain/appointments";
import type { WorkspaceItem } from "@/domain/workspace";

describe("appointment domain", () => {
  it("uses the product status set", () => {
    expect(APPOINTMENT_STATUSES).toEqual(["Geplant", "Erledigt", "Abgesagt"]);
  });

  it("counts statuses and project/customer links consistently", () => {
    const appointments = [
      { status: "Geplant", projectId: "PRJ-001" },
      { status: "Erledigt", customerId: "KND-001" },
      { status: "Abgesagt" },
    ] as WorkspaceItem[];

    expect(getAppointmentSummary(appointments)).toEqual({
      planned: 1,
      completed: 1,
      canceled: 1,
      linked: 2,
    });
  });
});
