import {
  buildPlanningDataFingerprint,
  buildSteeringMonthlyRows,
  buildSteeringProjectHealth,
  buildSteeringWeeklyRows,
  getPlanningApprovalStatus,
  steeringDashboardToCsv,
} from "@/domain/steeringDashboard";
import { normalizeWeeklyPlanningApprovals } from "@/domain/steeringDashboardNormalization";
import {
  getIsoWeekForDate,
  getPlanningReleaseGate,
  planningApprovalRoles,
} from "@/domain/planningApproval";
import type { LocalWorkspace, WorkspaceItem } from "@/domain/workspace";

function project(id = "PRJ-001"): WorkspaceItem {
  return {
    id,
    title: "Stahlbau Halle",
    subtitle: "Projekt",
    status: "Aktiv",
    date: "2026-01-01",
    projectPhases: [
      {
        id: `${id}-PHS-001`,
        name: "Konstruktion",
        order: 1,
        plannedStart: "2026-01-05",
        plannedEnd: "2026-01-09",
        workdays: 5,
        plannedHours: 40,
        area: "construction",
        predecessorIds: [],
        status: "Geplant",
      },
    ],
  };
}

function quote(id = "ANG-001"): WorkspaceItem {
  return {
    id,
    title: "Großangebot",
    subtitle: "Angebot",
    status: "Gesendet",
    date: "2026-01-01",
    pipelineStatus: "Angebot abgegeben",
    winProbability: 50,
    executionStart: "2026-01-05",
    executionEnd: "2026-01-09",
    constructionHours: 60,
    workshopHours: 0,
    assemblyHours: 0,
  };
}

function store(): LocalWorkspace {
  return {
    projects: [project()],
    quotes: [quote()],
    invoices: [],
    customers: [],
    appointments: [],
    documents: [],
    tenderExperiences: [],
    tenderTabularProfiles: [],
    tenderPlanReviews: [],
    tenderPlanCalibrations: [],
    quotePipelineSettings: {
      planningYear: 2026,
      targetUtilizationPercent: 85,
      constructionWeeklyHours: 40,
      workshopWeeklyHours: 0,
      assemblyWeeklyHours: 0,
    },
    quotePipelineHistory: [],
    quotePipelineMigrationMappings: [],
    workforceMembers: [
      {
        id: "MA-001",
        name: "Ada Beispiel",
        area: "construction",
        qualifications: ["CAD"],
        weeklyHours: 40,
        plannablePercent: 85,
        active: true,
      },
    ],
    workforceCapacityEvents: [],
    projectRiskCatalog: [],
    weeklyPlanningApprovals: [],
  };
}

describe("steering dashboard", () => {
  it.each([
    [0.01, 50.02, 100.03], [12.34, 62.35, 112.36],
    [1250.51, 1300.52, 1350.53], [1234567.89, 1234617.9, 1234667.91],
  ])("preserves cents for monthly money (%s) separately from hours", (amount, expected, maximum) => {
    const current = store();
    current.projects[0].amount = amount;
    current.quotes[0].amount = 100.02;
    const before = JSON.stringify(current);
    const row = buildSteeringMonthlyRows(buildSteeringWeeklyRows(current), current).find(item => item.month === "2026-01");
    expect(row).toMatchObject({ secureOrderVolume: amount, expectedOrderVolume: expected, maximumOrderVolume: maximum });
    expect(JSON.stringify(current)).toBe(before);
  });

  it("keeps one-decimal capacity precision while monthly money keeps both cents", () => {
    const current = store(); current.quotes = [];
    current.projects[0].amount = 42.09;
    current.projects[0].projectPhases![0].plannedHours = 40.06;
    const row = buildSteeringMonthlyRows(buildSteeringWeeklyRows(current), current).find(item => item.month === "2026-01");
    expect(row).toMatchObject({ secureHours: 40.1, secureOrderVolume: 42.09, expectedOrderVolume: 42.09, maximumOrderVolume: 42.09 });
  });

  it("combines project demand and quote probability without persisting totals", () => {
    const rows = buildSteeringWeeklyRows(store());
    const row = rows.find(
      (entry) => entry.week === "2026-KW02" && entry.area === "construction",
    );
    expect(row).toMatchObject({
      plannableHours: 34,
      secureHours: 40,
      expectedHours: 70,
      maximumHours: 100,
      scenarioHours: 40,
      maximumBottleneck: true,
    });
  });

  it("shows selected simultaneous wins and excludes converted quotes", () => {
    const current = store();
    expect(
      buildSteeringWeeklyRows(current, ["ANG-001"]).find(
        (entry) => entry.week === "2026-KW02" && entry.area === "construction",
      )?.scenarioHours,
    ).toBe(100);

    current.projects[0].quoteId = "ANG-001";
    const converted = buildSteeringWeeklyRows(current, ["ANG-001"]).find(
      (entry) => entry.week === "2026-KW02" && entry.area === "construction",
    );
    expect(converted?.expectedHours).toBe(40);
    expect(converted?.maximumHours).toBe(40);
  });

  it("aggregates months and identifies a project with an endangered end date", () => {
    const current = store();
    current.projects[0].projectBuffers = {
      phaseDays: 0,
      deliveryDays: 0,
      projectDays: 0,
      capacityHours: 0,
      managementReserveDays: 0,
    };
    current.projects[0].projectPhases![0].actualEnd = "2026-01-12";
    const month = buildSteeringMonthlyRows(buildSteeringWeeklyRows(current)).find(
      (row) => row.month === "2026-01",
    );
    expect(month?.expectedHours).toBeGreaterThan(0);
    expect(buildSteeringProjectHealth(current.projects)[0]).toMatchObject({
      plannedEnd: "2026-01-09",
      actualEnd: "2026-01-12",
      endDateAtRisk: true,
    });
  });

  it("invalidates approvals when planning data changes", () => {
    const current = store();
    const fingerprint = buildPlanningDataFingerprint(current);
    current.weeklyPlanningApprovals = [
      {
        id: "APR-001",
        week: "2026-KW02",
        role: "sales",
        status: "approved",
        responsible: "Ada Beispiel",
        note: "Geprüft",
        updatedAt: "2026-01-05T10:00:00.000Z",
        dataFingerprint: fingerprint,
      },
    ];
    expect(
      getPlanningApprovalStatus(
        current.weeklyPlanningApprovals,
        "2026-KW02",
        fingerprint,
      )[0].stale,
    ).toBe(false);
    current.quotes[0].constructionHours = 61;
    expect(
      getPlanningApprovalStatus(
        current.weeklyPlanningApprovals,
        "2026-KW02",
        buildPlanningDataFingerprint(current),
      )[0].stale,
    ).toBe(true);
  });

  it("normalizes one latest approval per week and role and exports weekly CSV", () => {
    const approvals = normalizeWeeklyPlanningApprovals([
      {
        id: "APR-old",
        week: "2026-KW02",
        role: "sales",
        status: "pending",
        responsible: "Ada",
        note: "",
        updatedAt: "2026-01-01T10:00:00.000Z",
        dataFingerprint: "plan-old",
      },
      {
        id: "APR-new",
        week: "2026-KW02",
        role: "sales",
        status: "approved",
        responsible: "Ada",
        note: "ok",
        updatedAt: "2026-01-02T10:00:00.000Z",
        dataFingerprint: "plan-new",
      },
      { id: "invalid" },
    ]);
    expect(approvals).toHaveLength(1);
    expect(approvals[0].id).toBe("APR-new");
    const current = store();
    const rows = buildSteeringWeeklyRows(current);
    const status = getPlanningApprovalStatus(approvals, "2026-KW02", "plan-new");
    expect(
      steeringDashboardToCsv({ week: "2026-KW02", rows, approvals: status }),
    ).toContain('"Konstruktion"');
  });

  it("requires three current role approvals before project scheduling", () => {
    const current = store();
    const week = getIsoWeekForDate("2026-09-01");
    expect(week).toBe("2026-KW36");
    expect(getPlanningReleaseGate(current, week!).missingRoles).toEqual([
      "Vertrieb",
      "Kalkulation",
      "Projektleitung",
    ]);
    const fingerprint = buildPlanningDataFingerprint(current);
    current.weeklyPlanningApprovals = planningApprovalRoles.map((role) => ({
      id: `APR-${role.id}`,
      week: week!,
      role: role.id,
      status: "approved",
      responsible: "Admin",
      note: "Geprüft",
      updatedAt: "2026-08-01T10:00:00.000Z",
      dataFingerprint: fingerprint,
    }));
    expect(getPlanningReleaseGate(current, week!).released).toBe(true);
  });

  it("calculates a large planning dataset within the beta performance budget", () => {
    const current = store();
    current.quotes = Array.from({ length: 1_000 }, (_, index) =>
      quote(`ANG-${String(index + 1).padStart(4, "0")}`),
    );
    const started = Date.now();
    const rows = buildSteeringWeeklyRows(current);
    expect(rows).toHaveLength(159);
    expect(Date.now() - started).toBeLessThan(1_500);
  });
});
