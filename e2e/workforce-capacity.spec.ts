import { expect, test } from "@playwright/test";

test.describe("Local workforce capacity", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/#/login", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
      localStorage.removeItem("bauplan_offline_user");
      localStorage.removeItem("bauplan_beta_user");
      localStorage.removeItem("bauplan_beta_store");
      // This fixture represents an existing company, not first-time setup.
      localStorage.setItem("bauplan_first_setup:offline-admin@bauplan.de", "complete");
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Anmelden" }).click();
    await expect(page).toHaveURL(/#\/dashboard/);
    await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      store.projects = [
        {
          id: "PRJ-098",
          title: "E2E Kapazitaetshalle",
          subtitle: "Stahlbau",
          status: "Aktiv",
          date: "2026-07-31",
          executionStart: "2026-09-01",
          executionEnd: "2026-12-18",
          constructionHours: 240,
          workshopHours: 1200,
          assemblyHours: 360,
        },
      ];
      store.workforceMembers = [];
      store.workforceCapacityEvents = [];
      localStorage.setItem("bauplan_beta_store", JSON.stringify(store));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.goto("/#/projects");
  });

  test("persists staff, absences and a real weekly bottleneck comparison", async ({
    page,
  }) => {
    await page
      .getByLabel("Projekt für Phasenplanung")
      .selectOption("PRJ-098");
    await page.getByRole("button", { name: "Metallbauplan anlegen" }).click();

    await page.getByRole("button", { name: "Mitarbeiter", exact: true }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByLabel("Mitarbeitername").fill("Erika Stahl");
    await dialog.getByLabel("Unternehmensbereich").selectOption("workshop");
    await dialog.getByLabel("Wochenstunden").fill("40");
    await dialog.getByLabel("Planbarer Anteil").fill("85");
    await dialog.getByLabel("Interner Vollkostensatz").fill("72.50");
    await dialog.getByLabel("Qualifikationen").fill("MAG-Schweissen, CNC");
    await dialog.getByRole("button", { name: "Speichern" }).click();

    await expect(page.getByText("Erika Stahl", { exact: true })).toBeVisible();
    await expect(page.getByText(/Werkstatt · 40 h\/Woche · 85% planbar/)).toBeVisible();
    await expect(page.getByText(/72,50\s€\/h interner Vollkostensatz/)).toBeVisible();

    await page
      .getByRole("button", { name: "Abwesenheit oder Zusatzzeit" })
      .click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Art der Kapazitätsänderung").selectOption("vacation");
    await dialog
      .getByLabel("Mitarbeiter für Kapazitätsänderung")
      .selectOption({ label: "Erika Stahl" });
    await dialog.getByLabel("Beginn der Kapazitätsänderung").fill("2026-09-01");
    await dialog.getByLabel("Ende der Kapazitätsänderung").fill("2026-09-01");
    await dialog.getByRole("button", { name: "Speichern" }).click();

    await expect(page.getByText(/Urlaub · Erika Stahl/)).toBeVisible();
    await expect(page.getByText(/Engpass-Wochen/)).toBeVisible();
    await expect(page.getByText("2026-KW36", { exact: true }).first()).toBeVisible();

    await page.getByRole("button", { name: "Erika Stahl bearbeiten" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Wochenstunden").fill("20");
    await dialog.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText(/Werkstatt · 20 h\/Woche · 85% planbar/)).toBeVisible();

    const persisted = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}"),
    );
    expect(persisted.workforceMembers).toHaveLength(1);
    expect(persisted.workforceMembers[0]).toMatchObject({
      name: "Erika Stahl",
      area: "workshop",
      weeklyHours: 20,
      plannablePercent: 85,
      internalHourlyCostRate: 72.5,
    });
    expect(persisted.workforceCapacityEvents).toHaveLength(1);
    expect(persisted.workforceCapacityEvents[0]).toMatchObject({
      type: "vacation",
      start: "2026-09-01",
      end: "2026-09-01",
    });

    await page.reload();
    await expect(page.getByText("Erika Stahl", { exact: true })).toBeVisible();
    await expect(page.getByText(/Urlaub · Erika Stahl/)).toBeVisible();
  });

  test("keeps staff creation usable at the mobile minimum", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Mitarbeiter", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Mitarbeitername")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Speichern" })).toBeVisible();
    await expect
      .poll(async () => {
        const bounds = await dialog.boundingBox();
        return Boolean(
          bounds &&
            bounds.x >= 0 &&
            bounds.x + bounds.width <= 390 &&
            bounds.y >= 0 &&
            bounds.y + bounds.height <= 844,
        );
      })
      .toBe(true);
  });
});
