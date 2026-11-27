import { expect, test } from "@playwright/test";

async function approvePlanningWeek(page: import("@playwright/test").Page) {
  await page.goto("/#/dashboard");
  await page.getByLabel("Planungswoche").selectOption("2026-KW36");
  const approvalButtons = page.getByRole("button", { name: "Freigeben" });
  await expect(approvalButtons).toHaveCount(3);
  for (let index = 0; index < 3; index += 1) {
    await approvalButtons.nth(index).click();
  }
}

test.describe("Won quote project conversion", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/#/login", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
      localStorage.removeItem("bauplan_offline_user");
      localStorage.removeItem("bauplan_beta_user");
      localStorage.removeItem("bauplan_beta_store");
      // This fixture represents an existing company, not first-time setup.
      localStorage.setItem("bauplan_first_setup:offline-admin@bauplan.de", "complete");
    });
    await page.goto("/#/login", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: "Anmelden" })).toBeVisible();
    await page.getByRole("button", { name: "Anmelden" }).click();
    await expect(page).toHaveURL(/#\/dashboard/);

    await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      store.customers = [
        {
          id: "KND-099",
          title: "E2E Stahlbau Kunde",
          subtitle: "Industriebau",
          status: "Aktiv",
          date: "2026-07-31",
        },
        ...(store.customers || []),
      ];
      store.quotes = [
        {
          id: "ANG-099",
          title: "E2E Hallenstahlbau",
          subtitle: "E2E Stahlbau Kunde",
          status: "Angenommen",
          amount: 250000,
          lineItems: [
            {
              id: "POS-099",
              description: "Stahlkonstruktion",
              quantity: 20,
              unitPrice: 12500,
              unit: "t",
            },
          ],
          date: "2026-07-31",
          customerId: "KND-099",
          pipelineStatus: "Auftrag erhalten",
          winProbability: 100,
          executionStart: "2026-09-01",
          executionEnd: "2026-10-15",
          constructionHours: 80,
          workshopHours: 900,
          assemblyHours: 240,
        },
        ...(store.quotes || []),
      ];
      localStorage.setItem("bauplan_beta_store", JSON.stringify(store));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/#\/dashboard/);
  });

  test("creates one linked project and remains idempotent after reload", async ({
    page,
  }) => {
    await approvePlanningWeek(page);
    await page.goto("/#/quote-pipeline");
    await page.getByText("Nur offen", { exact: true }).click();
    await page.getByRole("option", { name: "Aufträge erhalten" }).click();

    await expect(page.getByText("E2E Hallenstahlbau").first()).toBeVisible();
    await page
      .getByRole("button", { name: "Als Projekt übernehmen" })
      .click();
    await expect(
      page.getByRole("heading", {
        name: "Angebot als Projekt übernehmen?",
      }),
    ).toBeVisible();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog.getByText("E2E Stahlbau Kunde")).toBeVisible();
    await expect(dialog.getByText("1.220 h")).toBeVisible();
    await page.getByRole("button", { name: "Projekt anlegen" }).click();

    await expect(page.getByRole("status")).toContainText(
      "wurde lokal angelegt",
    );
    const stored = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}"),
    );
    const project = stored.projects.find(
      (item: { quoteId?: string }) => item.quoteId === "ANG-099",
    );
    const quote = stored.quotes.find(
      (item: { id: string }) => item.id === "ANG-099",
    );
    expect(project).toMatchObject({
      title: "E2E Hallenstahlbau",
      customerId: "KND-099",
      quoteId: "ANG-099",
      amount: 250000,
      executionStart: "2026-09-01",
      executionEnd: "2026-10-15",
    });
    expect(project.lineItems).toEqual([
      expect.objectContaining({
        id: `${project.id}-POS-001`,
        description: "Stahlkonstruktion",
      }),
    ]);
    expect(quote.projectId).toBe(project.id);

    await page.reload();
    await page.getByText("Nur offen", { exact: true }).click();
    await page.getByRole("option", { name: "Aufträge erhalten" }).click();
    await expect(
      page.getByRole("link", { name: "Projekt öffnen" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Als Projekt übernehmen" }),
    ).toHaveCount(0);

    const linkedProjectCount = await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}").projects
          .filter((item: { quoteId?: string }) => item.quoteId === "ANG-099")
          .length,
    );
    expect(linkedProjectCount).toBe(1);

    await page.getByRole("link", { name: "Projekt öffnen" }).click();
    await expect(page).toHaveURL(/#\/projects/);
    await expect(page.getByText("E2E Hallenstahlbau").first()).toBeVisible();
  });

  test("keeps the conversion preview usable at the mobile minimum", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/#/quote-pipeline");
    await page.getByText("Nur offen", { exact: true }).click();
    await page.getByRole("option", { name: "Aufträge erhalten" }).click();
    await page
      .getByRole("button", { name: "Als Projekt übernehmen" })
      .click();

    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Projekt anlegen" }),
    ).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Projekt anlegen" }),
    ).toBeDisabled();
    await expect(dialog.getByText(/fehlen aktuelle Freigaben/)).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Abbrechen" }),
    ).toBeVisible();

    const bounds = await dialog.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds?.x).toBeGreaterThanOrEqual(0);
    expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(390);
    expect(bounds?.y).toBeGreaterThanOrEqual(0);
    expect((bounds?.y ?? 0) + (bounds?.height ?? 0)).toBeLessThanOrEqual(844);
  });
});
