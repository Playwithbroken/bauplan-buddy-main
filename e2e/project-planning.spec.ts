import { expect, test } from "@playwright/test";

test.describe("Local project phase planning", () => {
  test.describe.configure({ timeout: 60_000 });

  test.beforeEach(async ({ page }) => {
    await page.goto("/#/login", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
      localStorage.removeItem("bauplan_offline_user");
      localStorage.removeItem("bauplan_beta_user");
      localStorage.removeItem("bauplan_beta_store");
      // Planning starts with an already configured local company; onboarding
      // has its own tests and must not cover the planning controls here.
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
      store.projects = [
        {
          id: "PRJ-099",
          title: "E2E Produktionshalle",
          subtitle: "Stahlbau",
          status: "Aktiv",
          amount: 500000,
          date: "2026-07-31",
          executionStart: "2026-09-01",
          executionEnd: "2026-12-18",
          constructionHours: 240,
          workshopHours: 1200,
          assemblyHours: 360,
        },
        ...(store.projects || []),
      ];
      store.workforceMembers = [
        {
          id: "EMP-WS-1",
          name: "Anna Stahl",
          area: "workshop",
          qualifications: ["Schweißen MAG", "Kranschein"],
          weeklyHours: 40,
          plannablePercent: 80,
          internalHourlyCostRate: 70,
          active: true,
        },
        {
          id: "EMP-WS-2",
          name: "Karl Helfer",
          area: "workshop",
          qualifications: ["Kranschein"],
          weeklyHours: 40,
          plannablePercent: 80,
          internalHourlyCostRate: 55,
          active: true,
        },
      ];
      store.workforceCapacityEvents = [];
      localStorage.setItem("bauplan_beta_store", JSON.stringify(store));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.goto("/#/projects");
  });

  test("creates, edits and persists one cascading metalwork plan", async ({
    page,
  }) => {
    await page
      .getByLabel("Projekt für Phasenplanung")
      .selectOption("PRJ-099");
    await page.getByRole("button", { name: "Metallbauplan anlegen" }).click();
    await expect(
      page.getByText("Metallbauplan wurde lokal angelegt."),
    ).toBeVisible();
    await expect(page.getByText("1. Projektstart und Übergabe")).toBeVisible();
    await expect(page.getByText("12. Abnahme und Dokumentation")).toBeVisible();

    const initialStore = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}"),
    );
    const initialProject = initialStore.projects.find(
      (item: { id: string }) => item.id === "PRJ-099",
    );
    expect(initialProject.projectPhases).toHaveLength(12);
    const initialSecondStart = initialProject.projectPhases[1].plannedStart;

    await page
      .getByRole("button", {
        name: "Projektstart und Übergabe bearbeiten",
      })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Soll-Ende").fill("2026-09-15");
    await dialog.getByLabel("Planstunden").fill("24");
    await dialog.getByLabel("Verantwortlich").fill("Projektleitung");
    await dialog.getByLabel("Status").selectOption("In Arbeit");
    await dialog.getByRole("button", { name: "Übernehmen" }).click();

    await expect(
      page.getByText("Projektphase wurde lokal aktualisiert."),
    ).toBeVisible();
    const updatedStore = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}"),
    );
    const updatedProject = updatedStore.projects.find(
      (item: { id: string }) => item.id === "PRJ-099",
    );
    expect(updatedProject.projectPhases[0]).toMatchObject({
      plannedEnd: "2026-09-15",
      plannedHours: 24,
      responsible: "Projektleitung",
      status: "In Arbeit",
    });
    expect(updatedProject.projectPhases[1].plannedStart).toBe("2026-09-16");
    expect(updatedProject.projectPhases[1].plannedStart).not.toBe(
      initialSecondStart,
    );

    await page.getByRole("tab", { name: "Gantt" }).click();
    await expect(page.getByLabel("Projekt-Gantt")).toBeVisible();
    await page.getByRole("tab", { name: "Wochenlast" }).click();
    await expect(
      page.getByRole("columnheader", { name: "Kalenderwoche" }).first(),
    ).toBeVisible();
    await expect(page.getByText(/2026-KW/).first()).toBeVisible();

    await page.reload();
    await page
      .getByLabel("Projekt für Phasenplanung")
      .selectOption("PRJ-099");
    await expect(page.getByText("Projektleitung")).toBeVisible();
    await expect(page.getByText(/Konstruktion · 24 h/).first()).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Metallbauplan anlegen" }),
    ).toHaveCount(0);
  });

  test("keeps phase editing usable at the mobile minimum", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page
      .getByLabel("Projekt für Phasenplanung")
      .selectOption("PRJ-099");
    await page.getByRole("button", { name: "Metallbauplan anlegen" }).click();
    await page
      .getByRole("button", {
        name: "Projektstart und Übergabe bearbeiten",
      })
      .click();

    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Soll-Beginn")).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Übernehmen" }),
    ).toBeVisible();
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

  test("assigns qualified staff and exposes personal weekly bottlenecks", async ({
    page,
  }, testInfo) => {
    await page
      .getByLabel("Projekt für Phasenplanung")
      .selectOption("PRJ-099");
    await page.getByRole("button", { name: "Metallbauplan anlegen" }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page
      .getByRole("button", { name: "Materialbeschaffung bearbeiten" })
      .click();

    const dialog = page.getByRole("dialog");
    await dialog
      .getByLabel("Benötigte Qualifikationen")
      .fill("Schweißen MAG");
    await expect(dialog.getByLabel("Karl Helfer zuweisen")).toBeDisabled();
    await dialog.getByLabel("Anna Stahl zuweisen").check();
    await expect(dialog.getByText(/h zugewiesen/)).toBeVisible();
    const submitAssignment = dialog.getByRole("button", { name: "Übernehmen" });
    await submitAssignment.scrollIntoViewIfNeeded();
    await expect
      .poll(async () => {
        const dialogBounds = await dialog.boundingBox();
        const buttonBounds = await submitAssignment.boundingBox();
        return Boolean(
          dialogBounds &&
            dialogBounds.x >= 0 &&
            dialogBounds.x + dialogBounds.width <= 390 &&
            buttonBounds &&
            buttonBounds.y >= 0 &&
            buttonBounds.y + buttonBounds.height <= 844,
        );
      })
      .toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("assignment-dialog-390.png"),
      fullPage: false,
    });
    await submitAssignment.click();

    await expect(
      page.getByText("Projektphase wurde lokal aktualisiert."),
    ).toBeVisible();
    await page.setViewportSize({ width: 1366, height: 768 });
    const persisted = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}"),
    );
    const persistedProject = persisted.projects.find(
      (item: { id: string }) => item.id === "PRJ-099",
    );
    const materialPhase = persistedProject.projectPhases.find(
      (item: { name: string }) => item.name === "Materialbeschaffung",
    );
    expect(materialPhase.requiredQualifications).toEqual(["Schweißen MAG"]);
    expect(materialPhase.assignments).toEqual([
      {
        memberId: "EMP-WS-1",
        plannedHours: materialPhase.plannedHours,
        hourlyCostRateSnapshot: 70,
      },
    ]);

    await page.getByRole("button", { name: "Anna Stahl bearbeiten" }).click();
    const memberDialog = page.getByRole("dialog", {
      name: "Mitarbeiter bearbeiten",
    });
    await memberDialog.getByLabel("Interner Vollkostensatz").fill("90");
    await memberDialog.getByRole("button", { name: "Speichern" }).click();
    const storeAfterRateChange = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}"),
    );
    const projectAfterRateChange = storeAfterRateChange.projects.find(
      (item: { id: string }) => item.id === "PRJ-099",
    );
    expect(storeAfterRateChange.workforceMembers[0].internalHourlyCostRate).toBe(
      90,
    );
    expect(
      projectAfterRateChange.projectPhases.find(
        (item: { name: string }) => item.name === "Materialbeschaffung",
      ).assignments[0].hourlyCostRateSnapshot,
    ).toBe(70);

    await page.getByRole("tab", { name: "Personal" }).click();
    const table = page.getByRole("table", {
      name: "Persönliche Wochenkapazität",
    });
    await expect(table.getByText("Anna Stahl").first()).toBeVisible();
    await expect(table.getByText("Engpass").first()).toBeVisible();

    await page.reload();
    await page
      .getByLabel("Projekt für Phasenplanung")
      .selectOption("PRJ-099");
    await expect(page.getByText(/1 Mitarbeiter · .* h/).first()).toBeVisible();
    await page.getByRole("tab", { name: "Personal" }).click();
    await expect(
      page
        .getByRole("table", { name: "Persönliche Wochenkapazität" })
        .getByText("Anna Stahl")
        .first(),
    ).toBeVisible();

    for (const viewport of [
      { width: 1366, height: 768 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        )
        .toBe(true);
      await page.screenshot({
        path: testInfo.outputPath(`personal-capacity-${viewport.width}.png`),
        fullPage: true,
      });
    }
  });

  test("records, edits and persists actual hours in one plan-actual view", async ({
    page,
  }) => {
    await page
      .getByLabel("Projekt für Phasenplanung")
      .selectOption("PRJ-099");
    await page.getByRole("button", { name: "Metallbauplan anlegen" }).click();
    await page.getByRole("tab", { name: "Ist/Kosten" }).click();
    await expect(
      page.getByText("Noch keine Ist-Stunden für dieses Projekt erfasst."),
    ).toBeVisible();

    await page.getByRole("button", { name: "Ist-Stunden erfassen" }).click();
    let dialog = page.getByRole("dialog");
    await dialog
      .getByLabel("Projektphase für Ist-Stunden")
      .selectOption({ label: "Materialbeschaffung" });
    await dialog
      .getByLabel("Mitarbeiter für Ist-Stunden")
      .selectOption("EMP-WS-1");
    await dialog.getByLabel("Leistungsdatum für Ist-Stunden").fill("2026-08-03");
    await dialog.getByLabel("Geleistete Stunden").fill("8");
    await dialog.getByLabel("Tätigkeitsnotiz").fill("Material geprüft");
    await dialog.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("Ist-Stunden wurden lokal gespeichert.")).toBeVisible();
    await expect(
      page.getByRole("dialog", { name: "Ist-Stunden erfassen" }),
    ).toBeHidden();

    const entriesTable = page.getByRole("table", { name: "Erfasste Ist-Stunden" });
    await expect(entriesTable.getByText("Anna Stahl")).toBeVisible();
    await expect(entriesTable.getByText("Material geprüft")).toBeVisible();
    await page.getByRole("button", { name: "Anna Stahl bearbeiten" }).click();
    dialog = page.getByRole("dialog", { name: "Mitarbeiter bearbeiten" });
    await dialog.getByLabel("Interner Vollkostensatz").fill("90");
    await dialog.getByRole("button", { name: "Speichern" }).click();
    await expect(dialog).toBeHidden();
    await entriesTable
      .getByRole("button", { name: "Ist-Stunden vom 2026-08-03 bearbeiten" })
      .click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Geleistete Stunden").fill("10");
    await dialog.getByRole("button", { name: "Speichern" }).click();

    await page.getByRole("tab", { name: "Plan/Ist" }).click();
    const comparison = page.getByRole("table", {
      name: "Plan-Ist-Stunden und Personalkosten nach Projektphase",
    });
    const materialRow = comparison.getByRole("row").filter({
      hasText: "Materialbeschaffung",
    });
    await expect(materialRow.getByText("10 h", { exact: true })).toBeVisible();
    await expect(materialRow.getByText(/700,00\s€/, { exact: true })).toBeVisible();
    await expect(page.getByText("10 von 10 h bewertet")).toBeVisible();
    await expect(
      page.getByText(
        "Die Kostenbewertung ist unvollständig. Fehlende Plan- oder Ist-Sätze werden nicht als 0 Euro gewertet.",
      ),
    ).toBeVisible();
    const actualsAfterRateChange = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}"),
    );
    expect(actualsAfterRateChange.projectTimeEntries[0]).toMatchObject({
      hours: 10,
      hourlyCostRateSnapshot: 70,
    });

    await page.reload({ waitUntil: "domcontentloaded" });
    await page
      .getByLabel("Projekt für Phasenplanung")
      .selectOption("PRJ-099");
    await page.getByRole("tab", { name: "Plan/Ist" }).click();
    await expect(
      page
        .getByRole("table", {
          name: "Plan-Ist-Stunden und Personalkosten nach Projektphase",
        })
        .getByRole("row")
        .filter({ hasText: "Materialbeschaffung" })
        .getByText("10 h", { exact: true }),
    ).toBeVisible();
  });

  test("plans, records and persists project direct costs", async ({ page }) => {
    await page
      .getByLabel("Projekt für Phasenplanung")
      .selectOption("PRJ-099");
    await page.getByRole("button", { name: "Metallbauplan anlegen" }).click();
    await page
      .getByRole("button", { name: "Materialbeschaffung bearbeiten" })
      .click();
    let dialog = page.getByRole("dialog");
    await dialog.getByLabel("Material Budget netto").fill("15000");
    await dialog.getByLabel("Maschinen/Geräte Budget netto").fill("0");
    await dialog.getByRole("button", { name: "Übernehmen" }).click();

    await page.getByRole("tab", { name: "Ist/Kosten" }).click();
    await expect(
      page.getByText(
        "Noch keine Material-, Geräte- oder Fremdleistungskosten erfasst.",
      ),
    ).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Kosten erfassen" }).click();
    dialog = page.getByRole("dialog", { name: "Direktkosten erfassen" });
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
    await dialog.getByLabel("Kostenart").selectOption("material");
    await dialog
      .getByLabel("Projektphase für Direktkosten")
      .selectOption({ label: "Materialbeschaffung" });
    await dialog.getByLabel("Leistungsdatum").fill("2026-08-10");
    await dialog.getByLabel("Beschreibung").fill("Stahlprofile S235");
    await dialog.getByLabel("Nettobetrag").fill("12500.25");
    await dialog.getByLabel("Lieferant").fill("Stahlhandel Nord");
    await dialog.getByLabel("Referenz oder Belegnummer").fill("LS-4711");
    await dialog.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("Direktkosten wurden lokal gespeichert.")).toBeVisible();
    await page.setViewportSize({ width: 1366, height: 768 });

    const entries = page.getByRole("table", { name: "Erfasste Direktkosten" });
    await expect(entries.getByText("Stahlprofile S235")).toBeVisible();
    await expect(entries.getByText(/12\.500,25\s€/)).toBeVisible();
    await entries
      .getByRole("button", { name: "Stahlprofile S235 bearbeiten" })
      .click();
    dialog = page.getByRole("dialog", { name: "Direktkosten bearbeiten" });
    await dialog.getByLabel("Nettobetrag").fill("13000");
    await dialog.getByRole("button", { name: "Speichern" }).click();

    await page.getByRole("tab", { name: "Plan/Ist" }).click();
    const comparison = page.getByRole("table", {
      name: "Plan-Ist-Direktkosten",
    });
    const materialRow = comparison.getByRole("row").filter({ hasText: "Material" });
    await expect(materialRow.getByText(/13\.000,00\s€/)).toBeVisible();
    await expect(materialRow.getByText("1 von 12 Phasen")).toBeVisible();
    await expect(materialRow.getByText("Noch offen")).toBeVisible();
    await expect(page.getByText("Auftragswert netto")).toBeVisible();
    await expect(page.getByText("Planwerte sind unvollständig.")).toBeVisible();
    await expect(page.getByText("Nach Projektabschluss")).toBeVisible();

    await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      store.projects = store.projects.map(
        (project: {
          id: string;
          status: string;
          projectPhases?: Array<{
            name: string;
            status: string;
            plannedHours: number;
            assignments: unknown[];
            directCostBudget: Record<string, number>;
          }>;
        }) =>
          project.id !== "PRJ-099"
            ? project
            : {
                ...project,
                status: "Abgeschlossen",
                projectPhases: project.projectPhases?.map((phase) => ({
                  ...phase,
                  status: "Abgeschlossen",
                  plannedHours: 0,
                  assignments: [],
                  directCostBudget: {
                    material:
                      phase.name === "Materialbeschaffung" ? 15_000 : 0,
                    equipment: 0,
                    subcontractor: 0,
                  },
                })),
              },
      );
      store.invoices = [
        {
          id: "RE-PRJ-PAID",
          title: "Abschlagsrechnung bezahlt",
          subtitle: "E2E Produktionshalle",
          status: "Bezahlt",
          amount: 200000,
          date: "2026-08-01",
          projectId: "PRJ-099",
          finalizedAt: "2026-08-01T10:00:00.000Z",
          paidAt: "2026-08-05T10:00:00.000Z",
        },
        {
          id: "RE-PRJ-OPEN",
          title: "Abschlagsrechnung offen",
          subtitle: "E2E Produktionshalle",
          status: "Finalisiert",
          amount: 100000,
          date: "2026-08-02",
          projectId: "PRJ-099",
          finalizedAt: "2026-08-02T10:00:00.000Z",
        },
        {
          id: "GS-PRJ-001",
          title: "Gutschrift zur Abschlagsrechnung",
          subtitle: "E2E Produktionshalle",
          status: "Gutschrift",
          amount: -10000,
          date: "2026-08-03",
          projectId: "PRJ-099",
          finalizedAt: "2026-08-03T10:00:00.000Z",
          correctionOfInvoiceId: "RE-PRJ-OPEN",
        },
        {
          id: "RE-PRJ-DRAFT",
          title: "Nicht fakturierter Entwurf",
          subtitle: "E2E Produktionshalle",
          status: "Entwurf",
          amount: 50000,
          date: "2026-08-04",
          projectId: "PRJ-099",
        },
        ...(store.invoices || []).filter(
          (invoice: { projectId?: string }) =>
            invoice.projectId !== "PRJ-099",
        ),
      ];
      localStorage.setItem("bauplan_beta_store", JSON.stringify(store));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page
      .getByLabel("Projekt für Phasenplanung")
      .selectOption("PRJ-099");
    await page.getByRole("tab", { name: "Plan/Ist" }).click();
    await expect(
      page
        .getByText("Plan-Deckungsbeitrag")
        .locator("..")
        .getByText(/485\.000,00\s€/),
    ).toBeVisible();
    await expect(page.getByText("97 % Marge")).toBeVisible();
    await expect(page.getByText("86,7 %", { exact: true })).toBeVisible();
    await expect(page.getByText(/487\.000,00\s€/)).toBeVisible();
    await expect(page.getByText("97,4 % Marge")).toBeVisible();
    const billingStatus = page.getByLabel("Projekt-Abrechnungsstand");
    await expect(
      billingStatus.getByText(/^290\.000,00\s€$/),
    ).toBeVisible();
    await expect(
      billingStatus.getByText(/^200\.000,00\s€$/),
    ).toBeVisible();
    await expect(
      billingStatus.getByText(/^90\.000,00\s€$/),
    ).toBeVisible();
    await expect(
      billingStatus.getByText(/^210\.000,00\s€$/),
    ).toBeVisible();
    await expect(
      billingStatus.getByText(
        "3 finalisierte Rechnung(en) · 58 % des Auftragswerts",
      ),
    ).toBeVisible();
    await expect(billingStatus.getByText("1 offene Rechnung(en)")).toBeVisible();
    for (const viewport of [
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        )
        .toBe(true);
      await page.screenshot({
        path: `test-results/project-cost-controlling-${viewport.width}.png`,
        fullPage: true,
      });
    }
    await page.setViewportSize({ width: 1366, height: 768 });

    await page.reload({ waitUntil: "domcontentloaded" });
    await page
      .getByLabel("Projekt für Phasenplanung")
      .selectOption("PRJ-099");
    await page.getByRole("tab", { name: "Ist/Kosten" }).click();
    await expect(
      page
        .getByRole("table", { name: "Erfasste Direktkosten" })
        .getByText("Stahlprofile S235"),
    ).toBeVisible();
    const persistedEntries = page.getByRole("table", {
      name: "Erfasste Direktkosten",
    });
    await persistedEntries
      .getByRole("button", { name: "Stahlprofile S235 löschen" })
      .click();
    const deleteDialog = page.getByRole("dialog", {
      name: "Direktkosten löschen?",
    });
    await deleteDialog.getByRole("button", { name: "Löschen" }).click();
    await expect(page.getByText("Direktkosten wurden gelöscht.")).toBeVisible();
    await expect(persistedEntries).toHaveCount(0);
    await page.getByRole("tab", { name: "Plan/Ist" }).click();
    await expect(
      page
        .getByLabel("Projekt-Abrechnungsstand")
        .getByText(/^290\.000,00\s€$/),
    ).toBeVisible();
  });

  test("rejects impossible daily hours and confirms actual-hour deletion", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page
      .getByLabel("Projekt für Phasenplanung")
      .selectOption("PRJ-099");
    await page.getByRole("button", { name: "Metallbauplan anlegen" }).click();
    await page.getByRole("tab", { name: "Ist/Kosten" }).click();

    const recordHours = async (hours: string) => {
      await page.getByRole("button", { name: "Ist-Stunden erfassen" }).click();
      const dialog = page.getByRole("dialog");
      await dialog
        .getByLabel("Projektphase für Ist-Stunden")
        .selectOption({ label: "Materialbeschaffung" });
      await dialog
        .getByLabel("Mitarbeiter für Ist-Stunden")
        .selectOption("EMP-WS-1");
      await dialog
        .getByLabel("Leistungsdatum für Ist-Stunden")
        .fill("2026-08-03");
      await dialog.getByLabel("Geleistete Stunden").fill(hours);
      const save = dialog.getByRole("button", { name: "Speichern" });
      if (await save.isEnabled()) await save.click();
    };

    await recordHours("8");
    await expect(page.getByText("Ist-Stunden wurden lokal gespeichert.")).toBeVisible();
    await page.getByRole("tab", { name: "Plan/Ist" }).click();
    await expect(
      page.getByRole("tab", { name: "Plan/Ist" }),
    ).toHaveAttribute("data-state", "active");
    await page.waitForTimeout(200);
    await page.screenshot({
      path: "test-results/plan-actual-390.png",
      fullPage: false,
    });
    await page.getByRole("tab", { name: "Ist/Kosten" }).click();
    await recordHours("17");
    const rejectedDialog = page.getByRole("dialog");
    await expect(rejectedDialog.getByRole("alert")).toContainText(
      "Insgesamt sind höchstens 24 Stunden möglich.",
    );
    await expect(
      rejectedDialog.getByRole("button", { name: "Speichern" }),
    ).toBeDisabled();
    await expect
      .poll(async () => {
        const bounds = await rejectedDialog.boundingBox();
        return Boolean(
          bounds &&
            bounds.x >= 0 &&
            bounds.x + bounds.width <= 390 &&
            bounds.y >= 0 &&
            bounds.y + bounds.height <= 844,
        );
      })
      .toBe(true);
    await page.screenshot({
      path: "test-results/actual-hours-dialog-390.png",
      fullPage: false,
    });
    await rejectedDialog.getByRole("button", { name: "Abbrechen" }).click();

    const table = page.getByRole("table", { name: "Erfasste Ist-Stunden" });
    await expect(table.getByRole("row")).toHaveCount(2);
    await table
      .getByRole("button", { name: "Ist-Stunden vom 2026-08-03 löschen" })
      .click();
    const deleteDialog = page.getByRole("dialog");
    await expect(deleteDialog.getByText("Ist-Stunden löschen?")).toBeVisible();
    await deleteDialog.getByRole("button", { name: "Löschen" }).click();
    await expect(page.getByText("Ist-Stunden wurden gelöscht.")).toBeVisible();
    await expect(
      page.getByText("Noch keine Ist-Stunden für dieses Projekt erfasst."),
    ).toBeVisible();

    await page.reload({ waitUntil: "domcontentloaded" });
    await page
      .getByLabel("Projekt für Phasenplanung")
      .selectOption("PRJ-099");
    await page.getByRole("tab", { name: "Ist/Kosten" }).click();
    await expect(
      page.getByText("Noch keine Ist-Stunden für dieses Projekt erfasst."),
    ).toBeVisible();
  });
});
