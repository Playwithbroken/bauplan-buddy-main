import { expect, test } from "@playwright/test";

test.describe("Local steering dashboard and approvals", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/#/login", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
      localStorage.removeItem("bauplan_offline_user");
      localStorage.removeItem("bauplan_beta_user");
      localStorage.removeItem("bauplan_beta_store");
      localStorage.setItem("bauplan_first_setup:offline-admin@bauplan.de", "complete");
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}");
      store.quotePipelineSettings = {
        planningYear: 2026,
        targetUtilizationPercent: 85,
        constructionWeeklyHours: 40,
        workshopWeeklyHours: 0,
        assemblyWeeklyHours: 0,
      };
      store.projects = [
        {
          id: "PRJ-880",
          title: "Steuerungshalle",
          subtitle: "Stahlbau",
          status: "Aktiv",
          date: "2026-08-01",
          amount: 200000,
          projectPhases: [
            {
              id: "PRJ-880-PH-01",
              name: "Konstruktion",
              order: 1,
              plannedStart: "2026-08-31",
              plannedEnd: "2026-09-04",
              workdays: 5,
              plannedHours: 40,
              area: "construction",
              predecessorIds: [],
              status: "Geplant",
            },
          ],
        },
      ];
      store.quotes = [
        {
          id: "ANG-880",
          title: "Goldbeck Großangebot",
          subtitle: "Angebot",
          status: "Gesendet",
          date: "2026-08-01",
          amount: 300000,
          pipelineStatus: "Angebot abgegeben",
          winProbability: 50,
          expectedDecisionDate: "2026-08-20",
          executionStart: "2026-08-31",
          executionEnd: "2026-09-04",
          constructionHours: 60,
          workshopHours: 0,
          assemblyHours: 0,
        },
      ];
      store.workforceMembers = [
        {
          id: "MA-880",
          name: "Ada Kalkulation",
          area: "construction",
          qualifications: ["CAD"],
          weeklyHours: 40,
          plannablePercent: 85,
          active: true,
        },
      ];
      store.workforceCapacityEvents = [];
      store.weeklyPlanningApprovals = [];
      localStorage.setItem("bauplan_beta_store", JSON.stringify(store));
    });
    await page.goto("/#/dashboard", { waitUntil: "domcontentloaded" });
    await page.reload({ waitUntil: "domcontentloaded" });
  });

  test("shows one consistent forecast and simultaneous-win scenario", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Unternehmenssteuerung" })).toBeVisible();
    const forecast = page.getByRole("table", { name: "Kapazitätsprognose" });
    const constructionRow = forecast.getByRole("row", {
      name: /2026-KW36 Konstruktion/,
    });
    await expect(constructionRow).toContainText(
      /34 Std\.\s*40 Std\.\s*70 Std\.\s*100 Std\.\s*40 Std\./,
    );

    await page.getByRole("checkbox", { name: /Goldbeck Großangebot/ }).check();
    await expect(constructionRow).toContainText(
      /34 Std\.\s*40 Std\.\s*70 Std\.\s*100 Std\.\s*100 Std\./,
    );
    await expect(
      page.getByText("Szenario-Engpässe").locator("..").getByText("1", { exact: true }),
    ).toBeVisible();
  });

  test("persists a role approval, invalidates it after planning changes and exports CSV", async ({
    page,
  }) => {
    await page.getByLabel("Planungswoche").selectOption("2026-KW36");
    await page.getByLabel("Verantwortlich").nth(0).fill("Vertriebsleitung");
    await page.getByLabel("Kommentar").nth(0).fill("Kapazitätswirkung geprüft");
    await page.getByRole("button", { name: "Freigeben" }).nth(0).click();
    await expect(page.getByText("Planungsstand wurde lokal gespeichert.")).toBeVisible();
    await expect(page.getByText("Freigegeben", { exact: true }).nth(0)).toBeVisible();

    const persisted = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}"),
    );
    expect(persisted.weeklyPlanningApprovals[0]).toMatchObject({
      week: "2026-KW36",
      role: "sales",
      status: "approved",
      responsible: "Vertriebsleitung",
    });

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Wochenexport" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(
      "bauplan-buddy-wochensteuerung-2026-KW36.csv",
    );

    await page.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}");
      store.quotes[0].constructionHours = 61;
      localStorage.setItem("bauplan_beta_store", JSON.stringify(store));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByLabel("Planungswoche").selectOption("2026-KW36");
    await expect(page.getByText("Daten geändert", { exact: true }).nth(0)).toBeVisible();
  });

  test("keeps tables contained at 390 pixels", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("heading", { name: "Unternehmenssteuerung" })).toBeVisible();
    const dimensions = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
    }));
    expect(dimensions.width).toBeLessThanOrEqual(dimensions.viewport);
  });

  test("renders the steering surface at all beta review widths", async ({ page }) => {
    for (const viewport of [
      { width: 1366, height: 768 },
      { width: 1920, height: 1080 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      await expect(
        page.getByRole("heading", { name: "Unternehmenssteuerung" }),
      ).toBeVisible();
      const dimensions = await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        viewport: window.innerWidth,
      }));
      expect(dimensions.width).toBeLessThanOrEqual(dimensions.viewport);
      await page.screenshot({
        path: test.info().outputPath(`steering-${viewport.width}.png`),
        fullPage: true,
      });
    }
  });
});
