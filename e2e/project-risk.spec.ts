import { expect, test } from "@playwright/test";

test.describe("Local project risk and buffers", () => {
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
      store.projects = [{ id: "PRJ-097", title: "E2E Risikohalle", subtitle: "Stahlbau", status: "Aktiv", date: "2026-07-31", executionStart: "2026-09-01", executionEnd: "2026-12-18", constructionHours: 240, workshopHours: 1200, assemblyHours: 360 }];
      store.projectRiskCatalog = [];
      localStorage.setItem("bauplan_beta_store", JSON.stringify(store));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.goto("/#/projects");
    await page.getByLabel("Projekt für Phasenplanung").selectOption("PRJ-097");
    await page.getByRole("button", { name: "Metallbauplan anlegen" }).click();
    await page.getByLabel("Projekt fuer Risikosteuerung").selectOption("PRJ-097");
  });

  test("persists separated buffers and derives one actionable end-date warning", async ({ page }) => {
    await page.getByLabel("Phasenpuffer (Tage)").fill("2");
    await page.getByLabel("Lieferpuffer (Tage)").fill("2");
    await page.getByLabel("Projektpuffer (Tage)").fill("2");
    await page.getByLabel("Kapazitaetspuffer (h)").fill("10");
    await page.getByLabel("Managementreserve (Tage)").fill("1");
    await page.getByRole("button", { name: "Puffer speichern" }).click();

    await page.getByLabel("Risikovorlage", { exact: true }).fill("Lieferverzug Stahl");
    await page.getByLabel("Kategorie der Risikovorlage").selectOption("delivery");
    await page.getByLabel("Stufe der Risikovorlage").selectOption("Hoch");
    await page.getByLabel("Standard-Auswirkung in Tagen").fill("5");
    await page.getByRole("button", { name: "Risikovorlage anlegen" }).click();
    await expect(page.getByText(/Lieferverzug Stahl · Lieferung · Hoch/)).toBeVisible();

    await page.getByLabel("Katalogvorlage fuer Projektrisiko").selectOption({ label: "Lieferverzug Stahl" });
    await page.getByLabel("Risikogrund").fill("Bestaetigter Liefertermin fehlt");
    await page.getByLabel("Risiko-Gegenmassnahme").fill("Zweitlieferant anfragen");
    await page.getByLabel("Risikoverantwortlich").fill("Einkauf");
    await page.getByRole("button", { name: "Risiko erfassen" }).click();

    await expect(page.getByText("Endtermin gefaehrdet", { exact: true })).toBeVisible();
    await expect(page.getByText("Lieferpuffer um 3 Tage ueberzogen.")).toBeVisible();
    await expect(page.getByText("Endtermin gefaehrdet: Auch die Managementreserve reicht nicht aus.")).toBeVisible();

    const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}"));
    expect(persisted.projectRiskCatalog).toHaveLength(1);
    expect(persisted.projects[0].projectBuffers).toMatchObject({ phaseDays: 2, deliveryDays: 2, projectDays: 2, capacityHours: 10, managementReserveDays: 1 });
    expect(persisted.projects[0].projectRisks[0]).toMatchObject({ title: "Lieferverzug Stahl", category: "delivery", impactDays: 5, owner: "Einkauf" });
    await page.reload();
    await expect(page.getByText("Endtermin gefaehrdet", { exact: true })).toBeVisible();
  });

  test("requires reason, countermeasure and owner when a phase is blocked", async ({ page }) => {
    await page.getByRole("button", { name: "Projektstart und Übergabe bearbeiten" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Status").selectOption("Blockiert");
    await expect(dialog.getByLabel("Verzoegerungsgrund")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Übernehmen" })).toBeDisabled();
    await dialog.getByLabel("Verzoegerungsgrund").fill("Freigabe fehlt");
    await dialog.getByLabel("Gegenmassnahme").fill("Freigabetermin eskalieren");
    await dialog.getByLabel("Massnahmenverantwortlich").fill("Projektleitung");
    await dialog.getByRole("button", { name: "Übernehmen" }).click();
    await expect(page.getByText("Projektphase wurde lokal aktualisiert.")).toBeVisible();
    const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}"));
    expect(persisted.projects[0].projectPhases[0]).toMatchObject({ status: "Blockiert", delayReason: "Freigabe fehlt", countermeasure: "Freigabetermin eskalieren", delayOwner: "Projektleitung" });
  });

  test("binds weather risk to one phase and stays contained at 390 pixels", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByLabel("Projektrisiko", { exact: true }).fill("Sturmwarnung");
    await page.getByLabel("Kategorie des Projektrisikos").selectOption("weather");
    await page.getByLabel("Risikogrund").fill("Kranmontage bei Wind nicht moeglich");
    await page.getByLabel("Risiko-Gegenmassnahme").fill("Ausweichtermin reservieren");
    await page.getByLabel("Risikoverantwortlich").fill("Bauleitung");
    await expect(page.getByRole("button", { name: "Risiko erfassen" })).toBeDisabled();
    await page.getByLabel("Betroffene Projektphase").selectOption({ label: "Montage" });
    await page.getByRole("button", { name: "Risiko erfassen" }).click();
    await expect(page.getByText("Projektrisiko wurde lokal gespeichert.")).toBeVisible();
    const dimensions = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: window.innerWidth }));
    expect(dimensions.width).toBeLessThanOrEqual(dimensions.viewport);
  });
});
