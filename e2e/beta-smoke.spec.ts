import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

const coreRoutes = [
  { path: "/#/dashboard", title: "Dashboard" },
  { path: "/#/projects", title: "Projekte" },
  { path: "/#/quotes", title: "Angebote" },
  { path: "/#/invoices", title: "Rechnungen" },
  { path: "/#/calendar", title: "Kalender" },
  { path: "/#/customers", title: "Kunden" },
  { path: "/#/documents", title: "Dokumente" },
  { path: "/#/settings", title: "Einstellungen" },
];

const entityFlows = [
  {
    path: "/#/projects",
    addLabel: "Projekt anlegen",
    placeholder: "Projektname eingeben",
    title: "E2E Beta Projekt",
    status: "Pausiert",
  },
  {
    path: "/#/quotes",
    addLabel: "Angebot anlegen",
    placeholder: "Angebotstitel eingeben",
    title: "E2E Beta Angebot",
    status: "Gesendet",
  },
  {
    path: "/#/invoices",
    addLabel: "Rechnung anlegen",
    placeholder: "Rechnungstitel eingeben",
    title: "E2E Beta Rechnung",
    status: "Exportiert",
  },
  {
    path: "/#/calendar",
    addLabel: "Termin anlegen",
    placeholder: "Termin eingeben",
    title: "E2E Beta Termin",
    status: "Erledigt",
  },
  {
    path: "/#/customers",
    addLabel: "Kunde anlegen",
    placeholder: "Kundenname eingeben",
    title: "E2E Beta Kunde",
    status: "Interessent",
  },
  {
    path: "/#/documents",
    addLabel: "Dokument anlegen",
    placeholder: "Dokumentname eingeben",
    title: "E2E Beta Dokument.pdf",
    status: "Geprüft",
  },
];

test.describe("Desktop beta smoke", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/#/login", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
      localStorage.removeItem("bauplan_offline_user");
      localStorage.removeItem("bauplan_beta_user");
      localStorage.removeItem("bauplan_beta_store");
      localStorage.removeItem("bauplan_beta_print_settings");
    });
    await page.goto("/#/login", { waitUntil: "domcontentloaded" });
    try {
      await expect(
        page.getByRole("button", { name: "Anmelden" }),
      ).toBeVisible({ timeout: 15000 });
    } catch {
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(
        page.getByRole("button", { name: "Anmelden" }),
      ).toBeVisible({ timeout: 15000 });
    }
  });

  test("logs in and opens the dashboard without runtime errors", async ({
    page,
  }) => {
    const runtimeErrors: string[] = [];
    page.on("pageerror", (error) => runtimeErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") runtimeErrors.push(message.text());
    });

    await page.getByRole("button", { name: "Anmelden" }).click();

    await expect(page).toHaveURL(/#\/dashboard/);
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Seitenleiste umschalten" }),
    ).toBeVisible();
    await expect(page.getByText("Lokal und offline nutzbar")).toBeVisible();
    expect(runtimeErrors).toEqual([]);
  });

  test("keeps the reduced beta navigation available", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();

    for (const route of coreRoutes) {
      await page.goto(route.path);
      await expect(
        page.getByRole("heading", { level: 1, name: route.title }),
      ).toBeVisible();
    }
  });

  test("persists a locally created project after reload", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/projects");

    await page
      .getByPlaceholder("Projektname eingeben")
      .fill("E2E Beta Projekt");
    await page.getByRole("button", { name: "Projekt anlegen" }).click();
    await expect(page.getByText("E2E Beta Projekt")).toBeVisible();

    await page
      .getByRole("button", { name: "Eintrag E2E Beta Projekt bearbeiten" })
      .click();
    await page
      .getByLabel("Titel für E2E Beta Projekt bearbeiten")
      .fill("E2E Beta Projekt Bearbeitet");
    await page
      .getByLabel("Beschreibung für E2E Beta Projekt bearbeiten")
      .fill("Innenausbau und Abnahmeplanung");
    await page
      .getByLabel("Betrag für E2E Beta Projekt bearbeiten")
      .fill("abc");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(
      page.getByLabel("Betrag für E2E Beta Projekt bearbeiten"),
    ).toHaveAttribute("aria-invalid", "true");
    await expect(
      page.getByLabel("Betrag für E2E Beta Projekt bearbeiten"),
    ).toHaveAttribute("aria-describedby", /amount-error/);
    await expect(
      page.getByText("Bitte einen gültigen Betrag eingeben"),
    ).toBeVisible();
    await page
      .getByLabel("Betrag für E2E Beta Projekt bearbeiten")
      .fill("123.456,00");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("E2E Beta Projekt Bearbeitet")).toBeVisible();
    await expect(page.getByText(/Innenausbau und Abnahmeplanung/)).toBeVisible();
    await expect(page.getByText("123.456 €")).toBeVisible();

    await page.reload();
    await expect(page.getByText("E2E Beta Projekt Bearbeitet")).toBeVisible();
    await expect(page.getByText(/Innenausbau und Abnahmeplanung/)).toBeVisible();
    await expect(page.getByText("123.456 €")).toBeVisible();

    await page.getByLabel("Projekte filtern").fill("Bearbeitet");
    await expect(page.getByText("E2E Beta Projekt Bearbeitet")).toBeVisible();
    await expect(page.getByRole("status")).toContainText("von");
    await page.getByLabel("Projekte filtern").fill("kein treffer");
    await expect(page.getByText("E2E Beta Projekt Bearbeitet")).toBeHidden();
    await expect(page.getByText("Keine passenden Projekte gefunden.")).toBeVisible();
    await expect(page.getByRole("status")).toHaveText("0 von 2 Projekten sichtbar");
    await page.getByRole("button", { name: "Filter löschen" }).click();
    await expect(page.getByLabel("Projekte filtern")).toHaveValue("");
    await expect(page.getByText("E2E Beta Projekt Bearbeitet")).toBeVisible();
    await page.getByLabel("Projekte sortieren").selectOption("title");
    await expect(page.getByLabel("Projekte sortieren")).toHaveValue("title");
    await page.getByLabel("Projekte sortieren").selectOption("status");
    await expect(page.getByLabel("Projekte sortieren")).toHaveValue("status");
    await page
      .getByLabel("Projekte nach Status filtern")
      .selectOption("Pausiert");
    await expect(page.getByText("E2E Beta Projekt Bearbeitet")).toBeHidden();
    await expect(page.getByRole("status")).toHaveText(
      "0 von 2 Projekten sichtbar",
    );
    await page.getByRole("button", { name: "Filter löschen" }).click();
    await expect(page.getByLabel("Projekte nach Status filtern")).toHaveValue("");
  });

  test("resets only print layout without touching local records", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/projects");

    await page
      .getByPlaceholder("Projektname eingeben")
      .fill("E2E Reset Schutz Projekt");
    await page.getByRole("button", { name: "Projekt anlegen" }).click();
    await expect(page.getByText("E2E Reset Schutz Projekt")).toBeVisible();

    await page.goto("/#/settings");
    await page
      .getByLabel("Briefkopf für Drucklayout")
      .fill("Geänderter Briefkopf\nBaustellenweg 8");
    await expect(page.getByLabel("Briefkopf für Drucklayout")).toHaveValue(
      "Geänderter Briefkopf\nBaustellenweg 8",
    );

    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Drucklayout wirklich zurücksetzen?");
      await dialog.accept();
    });
    await page.getByRole("button", { name: "Drucklayout zurücksetzen" }).click();
    await expect(
      page.getByText("Drucklayout wurde auf Standardwerte zurückgesetzt."),
    ).toBeVisible();
    await expect(page.getByLabel("Briefkopf für Drucklayout")).toHaveValue(
      "Bauplan Buddy\nMusterstraße 12\n12345 Musterstadt",
    );

    await page.goto("/#/projects");
    await expect(page.getByText("E2E Reset Schutz Projekt")).toBeVisible();
  });

  test("persists local records and status changes for core modules", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();

    for (const flow of entityFlows) {
      await page.goto(flow.path);

      await page.getByPlaceholder(flow.placeholder).fill(flow.title);
      await page.getByRole("button", { name: flow.addLabel }).click();
      await expect(page.getByText(flow.title)).toBeVisible();

      const statusSelect = page.getByLabel(`Status für ${flow.title}`);
      await statusSelect.selectOption(flow.status);
      await expect(statusSelect).toHaveValue(flow.status);
      await expect(
        page.locator("span", { hasText: flow.status }).first(),
      ).toHaveClass(/ring-/);

      await page.reload();
      await expect(page.getByText(flow.title)).toBeVisible();
      await expect(page.getByLabel(`Status für ${flow.title}`)).toHaveValue(
        flow.status,
      );
    }
  });

  test("persists local customer and project relationships", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();

    await page.goto("/#/customers");
    await page.getByPlaceholder("Kundenname eingeben").fill("E2E Beziehung Kunde");
    await page.getByRole("button", { name: "Kunde anlegen" }).click();
    await expect(page.getByText("E2E Beziehung Kunde")).toBeVisible();
    await page
      .getByRole("button", { name: "Eintrag E2E Beziehung Kunde bearbeiten" })
      .click();
    await page.getByLabel("E-Mail für Kunde").fill("beziehung@example.de");
    await page.getByLabel("Telefon für Kunde").fill("+49 30 5555");
    await page
      .getByLabel("Anschrift für Kunde")
      .fill("Beziehungsweg 7\n12345 Musterstadt");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("E-Mail: beziehung@example.de")).toBeVisible();
    await expect(page.getByText("Telefon: +49 30 5555")).toBeVisible();
    await expect(page.getByText("Beziehungsweg 7")).toBeVisible();

    await page.goto("/#/projects");
    await page
      .getByPlaceholder("Projektname eingeben")
      .fill("E2E Beziehung Projekt");
    await page.getByRole("button", { name: "Projekt anlegen" }).click();
    await page
      .getByLabel("Kunde für E2E Beziehung Projekt")
      .selectOption({ label: "E2E Beziehung Kunde" });
    await expect(page.getByText("Kontext: E2E Beziehung Kunde")).toBeVisible();

    await page.goto("/#/quotes");
    await page
      .getByPlaceholder("Angebotstitel eingeben")
      .fill("E2E Beziehung Angebot");
    await page.getByRole("button", { name: "Angebot anlegen" }).click();
    await page
      .getByLabel("Kunde für E2E Beziehung Angebot")
      .selectOption({ label: "E2E Beziehung Kunde" });
    await page
      .getByLabel("Projekt für E2E Beziehung Angebot")
      .selectOption({ label: "E2E Beziehung Projekt" });
    await expect(
      page.getByText("Kontext: E2E Beziehung Kunde / E2E Beziehung Projekt"),
    ).toBeVisible();
    await page.getByLabel("Angebote filtern").fill("Beziehung Projekt");
    await expect(page.getByText("E2E Beziehung Angebot")).toBeVisible();
    await expect(page.getByRole("status")).toHaveText(
      "1 von 2 Angeboten sichtbar",
    );

    await page.reload();
    await expect(
      page.getByText("Kontext: E2E Beziehung Kunde / E2E Beziehung Projekt"),
    ).toBeVisible();
    await expect(page.getByLabel("Kunde für E2E Beziehung Angebot")).toHaveValue(
      "KND-002",
    );
    await expect(page.getByLabel("Projekt für E2E Beziehung Angebot")).toHaveValue(
      "PRJ-002",
    );

    await page.goto("/#/projects");
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("E2E Beziehung Projekt");
      await dialog.accept();
    });
    await page
      .getByRole("button", { name: "Eintrag E2E Beziehung Projekt löschen" })
      .click();

    await page.goto("/#/quotes");
    await expect(page.getByLabel("Projekt für E2E Beziehung Angebot")).toHaveValue(
      "",
    );
    await expect(page.getByText("Kontext: E2E Beziehung Kunde")).toBeVisible();

    await page.goto("/#/customers");
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("E2E Beziehung Kunde");
      await dialog.accept();
    });
    await page
      .getByRole("button", { name: "Eintrag E2E Beziehung Kunde löschen" })
      .click();

    await page.goto("/#/quotes");
    await expect(page.getByLabel("Kunde für E2E Beziehung Angebot")).toHaveValue(
      "",
    );
    await expect(page.getByText("Kontext: E2E Beziehung")).toHaveCount(0);
  });

  test("deletes a local document entry", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/documents");

    await page
      .getByPlaceholder("Dokumentname eingeben")
      .fill("E2E Beta Wegwerf-Dokument.pdf");
    await page.getByRole("button", { name: "Dokument anlegen" }).click();
    await expect(page.getByText("E2E Beta Wegwerf-Dokument.pdf")).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Datei E2E Beta Wegwerf-Dokument.pdf öffnen",
      }),
    ).toBeHidden();
    await expect(
      page.getByRole("button", {
        name: "Datei E2E Beta Wegwerf-Dokument.pdf neu zuordnen",
      }),
    ).toBeHidden();

    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("E2E Beta Wegwerf-Dokument.pdf");
      await dialog.dismiss();
    });
    await page
      .getByRole("button", {
        name: "Eintrag E2E Beta Wegwerf-Dokument.pdf löschen",
      })
      .click();
    await expect(page.getByText("E2E Beta Wegwerf-Dokument.pdf")).toBeVisible();

    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("E2E Beta Wegwerf-Dokument.pdf");
      await dialog.accept();
    });
    await page
      .getByRole("button", {
        name: "Eintrag E2E Beta Wegwerf-Dokument.pdf löschen",
      })
      .click();
    await expect(page.getByText("E2E Beta Wegwerf-Dokument.pdf")).toBeHidden();

    await page.reload();
    await expect(page.getByText("E2E Beta Wegwerf-Dokument.pdf")).toBeHidden();

    await page
      .getByPlaceholder("Dokumentname eingeben")
      .fill("E2E Beta Zweites Dokument.pdf");
    await page.getByRole("button", { name: "Dokument anlegen" }).click();
    await expect(page.getByText("DOK-002")).toBeVisible();
  });

  test("imports a local desktop document and keeps its metadata", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/documents");
    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          openFileDialog: async () => ({
            canceled: false,
            filePaths: ["C:\\Users\\Tester\\Desktop\\Beta Import.pdf"],
          }),
          readFile: async () => ({
            ok: true,
            path: "C:\\Users\\Tester\\Desktop\\Beta Import.pdf",
            name: "Beta Import.pdf",
            mimeType: "application/pdf",
            size: 2048,
            dataBase64: "YmV0YQ==",
          }),
          writeFile: async () => ({
            ok: true,
            path: "C:\\Users\\Tester\\Documents\\Bauplan Buddy\\Beta Import.pdf",
            name: "Beta Import.pdf",
            mimeType: "application/pdf",
          }),
          fileExists: async () => ({ ok: true, exists: true }),
          openPath: async () => ({ ok: true }),
        },
      });
    });

    await page.getByRole("button", { name: "Datei importieren" }).click();
    await expect(page.getByText("Dokument wurde importiert.")).toBeVisible();
    await expect(page.getByText("Beta Import.pdf")).toBeVisible();
    await expect(page.getByText("Importiert").first()).toBeVisible();
    await expect(page.getByText("2 KB")).toBeVisible();
    await page
      .getByLabel("Kunde für Beta Import.pdf")
      .selectOption({ label: "Familie Müller" });
    await page
      .getByLabel("Projekt für Beta Import.pdf")
      .selectOption({ label: "Wohnhaus Südtor" });
    await expect(
      page.getByText("Kontext: Familie Müller / Wohnhaus Südtor"),
    ).toBeVisible();

    await page.reload();
    await expect(page.getByText("Beta Import.pdf")).toBeVisible();
    await expect(page.getByLabel("Kunde für Beta Import.pdf")).toHaveValue(
      "KND-001",
    );
    await expect(page.getByLabel("Projekt für Beta Import.pdf")).toHaveValue(
      "PRJ-001",
    );
    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          fileExists: async () => ({ ok: true, exists: true }),
          openPath: async () => ({ ok: true }),
        },
      });
    });
    await page
      .getByRole("button", { name: "Datei Beta Import.pdf öffnen" })
      .click();
    await expect(page.getByText("Datei wurde geöffnet.")).toBeVisible();

    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          openFileDialog: async () => ({
            canceled: false,
            filePaths: ["C:\\Users\\Tester\\Desktop\\Beta Import Neu.pdf"],
          }),
          readFile: async () => ({
            ok: true,
            path: "C:\\Users\\Tester\\Desktop\\Beta Import Neu.pdf",
            name: "Beta Import Neu.pdf",
            mimeType: "application/pdf",
            size: 4096,
            dataBase64: "bmV1",
          }),
          writeFile: async () => ({
            ok: true,
            path: "C:\\Users\\Tester\\Documents\\Bauplan Buddy\\Beta Import Neu.pdf",
            name: "Beta Import Neu.pdf",
            mimeType: "application/pdf",
          }),
        },
      });
    });
    await page
      .getByRole("button", { name: "Datei Beta Import.pdf neu zuordnen" })
      .click();
    await expect(page.getByText("Dokument wurde neu zugeordnet.")).toBeVisible();
    await expect(page.getByText("Importierte Datei neu zugeordnet")).toBeVisible();
    await expect(page.getByText("4 KB")).toBeVisible();

    await page.reload();
    await expect(page.getByText("Beta Import.pdf")).toBeVisible();
    await expect(page.getByText("Importierte Datei neu zugeordnet")).toBeVisible();
    await expect(page.getByText("4 KB")).toBeVisible();
  });

  test("marks a linked document as missing when the file is gone", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/documents");
    await page.evaluate(() => {
      let dialogCount = 0;
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          openFileDialog: async () => {
            dialogCount += 1;
            return {
              canceled: false,
              filePaths: [
                dialogCount === 1
                  ? "C:\\Users\\Tester\\Desktop\\Verschobener Plan.pdf"
                  : "C:\\Users\\Tester\\Desktop\\Wiedergefundener Plan.pdf",
              ],
            };
          },
          fileExists: async () => ({ ok: true, exists: false }),
          openPath: async () => ({ ok: false }),
        },
      });
    });

    await page.getByRole("button", { name: "Datei verlinken" }).click();
    await expect(page.getByText("Dokument wurde verlinkt.")).toBeVisible();
    await expect(page.getByText("Verschobener Plan.pdf")).toBeVisible();
    await expect(page.getByText("Verlinkt").first()).toBeVisible();

    await page
      .getByRole("button", { name: "Datei Verschobener Plan.pdf öffnen" })
      .click();
    await expect(
      page.getByText("Die verknüpfte Datei wurde nicht gefunden. Bitte neu zuordnen."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Schließen" }).click();
    await expect(
      page.getByText("Die verknüpfte Datei wurde nicht gefunden. Bitte neu zuordnen."),
    ).toBeHidden();
    await page
      .getByRole("button", { name: "Datei Verschobener Plan.pdf öffnen" })
      .click();
    await expect(
      page.getByText("Die verknüpfte Datei wurde nicht gefunden. Bitte neu zuordnen."),
    ).toBeVisible();
    await page.goto("/#/projects");
    await expect(
      page.getByText("Die verknüpfte Datei wurde nicht gefunden. Bitte neu zuordnen."),
    ).toBeHidden();
    await page.goto("/#/documents");

    await expect(page.getByText("Datei fehlt", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Datei Verschobener Plan.pdf neu zuordnen" }),
    ).toBeVisible();

    await page.reload();
    await expect(page.getByText("Verschobener Plan.pdf")).toBeVisible();
    await expect(page.getByText("Datei fehlt", { exact: true })).toBeVisible();
    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          openFileDialog: async () => ({
            canceled: false,
            filePaths: ["C:\\Users\\Tester\\Desktop\\Wiedergefundener Plan.pdf"],
          }),
        },
      });
    });

    await page
      .getByRole("button", { name: "Datei Verschobener Plan.pdf neu zuordnen" })
      .click();
    await expect(page.getByText("Dokument wurde neu zugeordnet.")).toBeVisible();
    await expect(page.getByText("Wiedergefundener Plan.pdf")).toBeVisible();
    await expect(page.getByText("Datei fehlt", { exact: true })).toBeHidden();

    await page.reload();
    await expect(page.getByText("Wiedergefundener Plan.pdf")).toBeVisible();
    await expect(page.getByText("Datei fehlt", { exact: true })).toBeHidden();
  });

  test("exports local quote and invoice beta records", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();

    await page.goto("/#/settings");
    await page
      .getByRole("textbox", {
        name: "Leistendes Unternehmen für Rechnungen",
        exact: true,
      })
      .fill("Bauplan Buddy GmbH");
    await page
      .getByLabel("Anschrift leistendes Unternehmen für Rechnungen")
      .fill("Musterstraße 12\n12345 Musterstadt");
    await page
      .getByLabel("Steuernummer oder USt-IdNr. für Rechnungen")
      .fill("DE987654321");
    await page.getByLabel("Bankname für Rechnungen").fill("Bauplan Bank");
    await page
      .getByLabel("IBAN für Rechnungen")
      .fill("de02 1203 0000 0000 2020 51");
    await page.getByLabel("BIC für Rechnungen").fill("byladem1001");
    await page
      .getByLabel("Zahlungshinweis für Rechnungen")
      .fill("Bitte Rechnungsnummer im Verwendungszweck angeben.");
    await page.getByLabel("Standard-Steuersatz für Rechnungen").fill("19");
    await page.getByLabel("Standard-Zahlungsziel in Tagen").fill("21");
    await page.reload();
    await expect(
      page.getByLabel("Steuernummer oder USt-IdNr. für Rechnungen"),
    ).toHaveValue("DE987654321");
    await expect(page.getByLabel("IBAN für Rechnungen")).toHaveValue(
      "DE02120300000000202051",
    );
    await expect(page.getByLabel("BIC für Rechnungen")).toHaveValue("BYLADEM1001");
    await expect(page.getByLabel("Standard-Zahlungsziel in Tagen")).toHaveValue(
      "21",
    );

    await page.goto("/#/quotes");
    await page
      .getByPlaceholder("Angebotstitel eingeben")
      .fill("E2E Export Angebot");
    await page.getByRole("button", { name: "Angebot anlegen" }).click();
    await page
      .getByLabel("Kunde für E2E Export Angebot")
      .selectOption({ label: "Familie Müller" });
    await page
      .getByLabel("Projekt für E2E Export Angebot")
      .selectOption({ label: "Wohnhaus Südtor" });
    await page
      .getByRole("button", { name: "Eintrag E2E Export Angebot bearbeiten" })
      .click();
    await page
      .getByLabel(/Betrag f.r E2E Export Angebot bearbeiten/)
      .fill("2000");
    await page.getByLabel("Angebot gültig bis").fill("2026-05-01");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(
      page.getByText(
        "Angebotsgültigkeit darf nicht vor dem Angebotsdatum liegen.",
      ),
    ).toBeVisible();
    await page.getByLabel("Angebot gültig bis").fill("2026-07-15");
    await page.getByLabel("Zahlungsziel nach Rechnung in Tagen").fill("366");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(
      page.getByText(
        "Bitte Angebotsgültigkeit, Zahlungsziel und Rabatt korrekt eingeben. Zahlungsziel darf maximal 365 Tage betragen.",
      ),
    ).toBeVisible();
    await page.getByLabel("Zahlungsziel nach Rechnung in Tagen").fill("21");
    await page.getByLabel("Angebotsrabatt in Prozent").fill("5");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("Angebot gültig bis 2026-07-15.")).toBeVisible();
    await expect(
      page.getByText("Zahlungsziel nach Rechnung: 21 Tage."),
    ).toBeVisible();
    await expect(page.getByText("Angebotsrabatt: 5 %.")).toBeVisible();
    await expect(
      page.getByText(/Rabattbetrag:.*100.*Angebot nach Rabatt:.*1\.900/),
    ).toBeVisible();
    await page
      .getByLabel("Status für E2E Export Angebot")
      .selectOption("Angenommen");
    await page
      .getByRole("button", { name: "Rechnung aus E2E Export Angebot anlegen" })
      .click();
    await expect(
      page.getByText("Rechnung wurde aus dem Angebot lokal angelegt."),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Rechnung aus E2E Export Angebot anlegen" }),
    ).toBeHidden();
    const quoteDownloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Eintrag E2E Export Angebot exportieren" })
      .click();
    const quoteDownload = await quoteDownloadPromise;
    expect(quoteDownload.suggestedFilename()).toContain("angebot");
    const quotePath = await quoteDownload.path();
    expect(quotePath).toBeTruthy();
    const quoteExport = JSON.parse(await readFile(quotePath!, "utf8"));
    expect(quoteExport.context).toMatchObject({
      customerTitle: "Familie Müller",
      projectTitle: "Wohnhaus Südtor",
      label: "Familie Müller / Wohnhaus Südtor",
    });
    expect(quoteExport.complianceStatus).toMatchObject({
      runtime: "desktop-local-storage",
      localExport: true,
      goBDApproved: false,
      eInvoiceReady: false,
      automaticBankSync: false,
      conditionsComplete: true,
    });

    expect(quoteExport.quoteDetails.quote).toMatchObject({
      validUntil: "2026-07-15",
      paymentTermsDays: 21,
      discountPercent: 5,
      baseAmount: 2000,
      discountAmount: 100,
      amountAfterDiscount: 1900,
    });

    await page.goto("/#/invoices");
    await expect(page.getByText("Rechnung zu E2E Export Angebot")).toBeVisible();
    await expect(page.getByText("Erstellt aus Angebot ANG-002.")).toBeVisible();
    await expect(page.getByText("1.900 €")).toBeVisible();
    await expect(
      page.getByText("Pflichtangaben vollständig erfasst").first(),
    ).toBeVisible();
    await expect(
      page.getByText("Kontext: Familie Müller / Wohnhaus Südtor").first(),
    ).toBeVisible();
    const generatedInvoiceDownloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", {
        name: "Eintrag Rechnung zu E2E Export Angebot exportieren",
      })
      .click();
    const generatedInvoiceDownload = await generatedInvoiceDownloadPromise;
    const generatedInvoicePath = await generatedInvoiceDownload.path();
    expect(generatedInvoicePath).toBeTruthy();
    const generatedInvoiceExport = JSON.parse(
      await readFile(generatedInvoicePath!, "utf8"),
    );
    expect(generatedInvoiceExport.context).toMatchObject({
      quoteId: "ANG-002",
      quoteTitle: "E2E Export Angebot",
    });
    expect(generatedInvoiceExport.invoiceDetails.supplier).toMatchObject({
      name: "Bauplan Buddy GmbH",
      taxId: "DE987654321",
    });
    expect(generatedInvoiceExport.invoiceDetails.recipient.address).toContain(
      "Kundenweg 4",
    );
    expect(generatedInvoiceExport.invoiceDetails.payment).toMatchObject({
      bankName: "Bauplan Bank",
      iban: "DE02120300000000202051",
      bic: "BYLADEM1001",
      note: "Bitte Rechnungsnummer im Verwendungszweck angeben.",
    });
    expect(generatedInvoiceExport.invoiceDetails.requiredFieldStatus).toMatchObject({
      complete: true,
      missing: [],
    });

    await page.goto("/#/invoices");
    await page
      .getByPlaceholder("Rechnungstitel eingeben")
      .fill("E2E Export Rechnung");
    await page.getByRole("button", { name: "Rechnung anlegen" }).click();
    await page
      .getByLabel("Kunde für E2E Export Rechnung")
      .selectOption({ label: "Familie Müller" });
    await page
      .getByLabel("Projekt für E2E Export Rechnung")
      .selectOption({ label: "Wohnhaus Südtor" });
    await page
      .getByRole("button", { name: "Eintrag E2E Export Rechnung bearbeiten" })
      .click();
    await page
      .getByLabel("Betrag für E2E Export Rechnung bearbeiten")
      .fill("-100");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(
      page.getByText("Negative Rechnungsbeträge bitte über Gutschrift anlegen erfassen."),
    ).toBeVisible();
    await page
      .getByLabel("Betrag für E2E Export Rechnung bearbeiten")
      .fill("1000");
    await page
      .getByRole("textbox", { name: "Leistendes Unternehmen", exact: true })
      .fill("Bauplan Buddy GmbH");
    await page
      .getByLabel("Steuernummer oder USt-IdNr.")
      .fill("DE123456789");
    await page
      .getByLabel("Anschrift leistendes Unternehmen")
      .fill("Musterstraße 12\n12345 Musterstadt");
    await page
      .getByRole("textbox", { name: "Rechnungsempfänger", exact: true })
      .fill("Familie Müller");
    await page
      .getByLabel("Anschrift Rechnungsempfänger")
      .fill("Kundenweg 4\n12345 Musterstadt");
    await page.getByLabel("Rechnungsnummer").fill("RE-E2E-001");
    await page.getByLabel("Ausstellungsdatum").fill("2026-05-30");
    await page.getByLabel("Leistungsdatum").fill("2026-05-31");
    await expect(page.getByLabel("Zahlungsziel in Tagen")).toHaveValue("21");
    await expect(page.getByLabel(/F.lligkeitsdatum/)).toHaveValue("2026-06-20");
    await page.getByLabel("Zahlungsziel in Tagen").fill("30");
    await expect(page.getByLabel(/F.lligkeitsdatum/)).toHaveValue("2026-06-29");
    await page.getByLabel("Zahlungsziel in Tagen").fill("14");
    await page.getByLabel("Fälligkeitsdatum").fill("2026-05-29");
    await page.getByLabel("Steuersatz").fill("19");
    await page
      .getByLabel("Leistungsbeschreibung")
      .fill("Rohbauarbeiten nach Baufortschritt");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(
      page.getByText(
        "Fälligkeitsdatum darf nicht vor dem Ausstellungsdatum liegen.",
      ),
    ).toBeVisible();
    await page.getByLabel("Fälligkeitsdatum").fill("2026-06-14");
    await page.getByLabel("Rabatt oder Skonto in Prozent").fill("3");
    await page.getByLabel("Skontofrist in Tagen").fill("366");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(
      page.getByText(
        "Bitte Zahlungsziel, Rabatt und Skontofrist korrekt eingeben. Zahlungsziel und Skontofrist dürfen maximal 365 Tage betragen.",
      ),
    ).toBeVisible();
    await page.getByLabel("Skontofrist in Tagen").fill("21");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(
      page.getByText("Skontofrist darf nicht länger als das Zahlungsziel sein."),
    ).toBeVisible();
    await page.getByLabel("Skontofrist in Tagen").fill("7");
    await page.getByLabel("Steuersatz").fill("0");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(
      page.getByText("Steuerhinweis bei 0 % Steuersatz"),
    ).toBeVisible();
    await page
      .getByLabel("Steuerbefreiungshinweis")
      .fill("Steuerfreie Leistung nach § 4 UStG.");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(
      page.getByText("Pflichtangaben vollständig erfasst").first(),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Eintrag E2E Export Rechnung bearbeiten" })
      .click();
    await page.getByLabel("Steuersatz").fill("19");
    await page.getByLabel("Steuerbefreiungshinweis").fill("");
    await page.getByLabel("Rechnungsnummer").fill("Bitte ersetzen");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(
      page.getByText("Fehlende Pflichtangaben: Rechnungsnummer."),
    ).toBeVisible();
    await page.getByLabel("Rechnungsnummer").fill("RE-001");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(
      page.getByText("Diese Rechnungsnummer ist bereits bei Abschlagsrechnung Rohbau vergeben."),
    ).toBeVisible();
    await page.getByLabel("Rechnungsnummer").fill("RE-E2E-001");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(
      page.getByText("Pflichtangaben vollständig erfasst").first(),
    ).toBeVisible();
    await expect(page.getByText("Überfällig seit 2026-06-14.")).toBeVisible();
    await expect(page.getByText("Zahlungsziel: 14 Tage.").first()).toBeVisible();
    await expect(
      page.getByText("Rabatt/Skonto: 3 % innerhalb 7 Tagen bis 2026-06-06."),
    ).toBeVisible();
    await expect(
      page.getByText(/Skontobetrag:.*36.*Zahlbetrag bei Skonto:.*1\.154/),
    ).toBeVisible();
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Mahnstufe 1");
      await dialog.accept();
    });
    await page
      .getByRole("button", { name: "Mahnung für E2E Export Rechnung erfassen" })
      .click();
    await expect(
      page.getByText("Mahnstufe 1 wurde lokal erfasst."),
    ).toBeVisible();
    await expect(page.getByText("Mahnstufe 1 seit")).toBeVisible();
    const reminderAuditJournal = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_audit_journal") || "[]"),
    );
    expect(reminderAuditJournal).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: "invoice.reminder_recorded",
          details: expect.objectContaining({
            previousReminderLevel: 0,
            nextReminderLevel: 1,
          }),
        }),
      ]),
    );
    await page
      .getByLabel("Status für E2E Export Rechnung")
      .selectOption("Finalisiert");
    await expect(
      page.getByText("Finalisierte Rechnung: Bearbeiten und Löschen gesperrt."),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Eintrag E2E Export Rechnung bearbeiten" }),
    ).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Eintrag E2E Export Rechnung löschen" }),
    ).toBeHidden();
    await page
      .getByRole("button", { name: "Gutschrift für E2E Export Rechnung anlegen" })
      .click();
    await expect(page.getByText("Gutschrift wurde lokal angelegt.")).toBeVisible();
    await expect(page.getByText("Gutschrift zu RE-E2E-001")).toBeVisible();
    await expect(page.getByText("Gutschrift zu Rechnung RE-")).toBeVisible();
    const invoiceDownloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Eintrag E2E Export Rechnung exportieren" })
      .click();
    const invoiceDownload = await invoiceDownloadPromise;
    expect(invoiceDownload.suggestedFilename()).toContain("rechnung");
    const invoicePath = await invoiceDownload.path();
    expect(invoicePath).toBeTruthy();
    const invoiceExport = JSON.parse(await readFile(invoicePath!, "utf8"));
    expect(invoiceExport.context).toMatchObject({
      customerTitle: "Familie Müller",
      projectTitle: "Wohnhaus Südtor",
      label: "Familie Müller / Wohnhaus Südtor",
    });
    expect(invoiceExport.invoiceDetails.requiredFieldStatus).toMatchObject({
      complete: true,
      missing: [],
    });
    expect(invoiceExport.complianceStatus).toMatchObject({
      runtime: "desktop-local-storage",
      localExport: true,
      goBDApproved: false,
      eInvoiceReady: false,
      automaticBankSync: false,
      requiredFieldsComplete: true,
    });
    expect(invoiceExport.invoiceDetails.invoice).toMatchObject({
      number: "RE-E2E-001",
      issueDate: "2026-05-30",
      serviceDate: "2026-05-31",
      dueDate: "2026-06-14",
      paymentTermsDays: 14,
      discountPercent: 3,
      discountDays: 7,
      discountDueDate: "2026-06-06",
      serviceDescription: "Rohbauarbeiten nach Baufortschritt",
      netAmount: 1000,
      taxRate: 19,
      taxAmount: 190,
      grossAmount: 1190,
      discountAmount: 35.7,
      payableWithDiscount: 1154.3,
      reminderLevel: 1,
    });
    expect(invoiceExport.invoiceDetails.invoice.finalizedAt).toBeTruthy();
    const correctionDownloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: /Eintrag Gutschrift zu RE-E2E-001 exportieren/ })
      .click();
    const correctionDownload = await correctionDownloadPromise;
    const correctionPath = await correctionDownload.path();
    expect(correctionPath).toBeTruthy();
    const correctionExport = JSON.parse(await readFile(correctionPath!, "utf8"));
    expect(correctionExport.record.status).toBe("Gutschrift");
    expect(correctionExport.record.invoiceNumber).toMatch(/^GS-\d{3}$/);
    expect(correctionExport.record.amount).toBe(-1000);
    expect(correctionExport.invoiceDetails.invoice.correctionOfInvoiceId).toBe(
      invoiceExport.record.id,
    );
    expect(correctionExport.invoiceDetails.invoice.finalizedAt).toBeTruthy();
    const auditJournal = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_audit_journal") || "[]"),
    );
    expect(auditJournal.map((entry: { action: string }) => entry.action)).toEqual(
      expect.arrayContaining([
        "invoice.created",
        "invoice.updated",
        "invoice.finalized",
        "invoice.correction_created",
      ]),
    );
    expect(
      auditJournal.find(
        (entry: { action: string }) =>
          entry.action === "invoice.correction_created",
      )?.details,
    ).toMatchObject({
      originalInvoiceId: invoiceExport.record.id,
      correctionAmount: -1000,
    });
    expect(
      auditJournal.every(
        (entry: { entryHash?: string; previousHash?: string }) =>
          typeof entry.entryHash === "string" &&
          entry.entryHash.startsWith("fnv1a-"),
      ),
    ).toBe(true);
    expect(auditJournal[0].previousHash).toBe(auditJournal[1].entryHash);

    await page.goto("/#/settings");
    await page.getByLabel("Bankumsatz-CSV auswählen").setInputFiles({
      name: "bankumsatz.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        'Datum;Name;Verwendungszweck;Betrag\n2026-06-01;"Familie Müller";"Zahlung RE-E2E-001, danke";"1.190,00"',
        "utf8",
      ),
    });
    await expect(
      page.getByText("Bankumsätze lokal importiert: 1, davon 1 zugeordnet."),
    ).toBeVisible();
    await expect(page.getByText("Zugeordnet: " + invoiceExport.record.id)).toBeVisible();
    const bankTransactions = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_bank_transactions") || "[]"),
    );
    expect(bankTransactions[0]).toMatchObject({
      amount: 1190,
      matchedInvoiceId: invoiceExport.record.id,
    });
    expect(bankTransactions[0].fingerprint).toMatch(/^fnv1a-/);
    await page.getByLabel("Bankumsatz-CSV auswählen").setInputFiles({
      name: "bankumsatz.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        'Datum;Name;Verwendungszweck;Betrag\n2026-06-01;"Familie Müller";"Zahlung RE-E2E-001, danke";"1.190,00"',
        "utf8",
      ),
    });
    await expect(
      page.getByText(
        "Bankumsätze lokal importiert: 0, davon 0 zugeordnet. 1 bereits vorhandene Umsätze wurden übersprungen.",
      ),
    ).toBeVisible();
    const dedupedBankTransactions = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_bank_transactions") || "[]"),
    );
    expect(dedupedBankTransactions).toHaveLength(1);
    await page.goto("/#/invoices");
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("zugeordnetem Bankumsatz");
      await dialog.accept();
    });
    await page
      .getByLabel("Status für E2E Export Rechnung")
      .selectOption("Bezahlt");
    await expect(
      page.getByText("Zahlung bestätigt: Bankzuordnung."),
    ).toBeVisible();
    const paidInvoice = await page.evaluate((invoiceId) => {
      const store = JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}");
      return store.invoices.find((invoice: { id: string }) => invoice.id === invoiceId);
    }, invoiceExport.record.id);
    expect(paidInvoice).toMatchObject({
      status: "Bezahlt",
      paymentSource: "bank_match",
    });
    expect(paidInvoice.paidAt).toBeTruthy();
    const paidAuditJournal = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_audit_journal") || "[]"),
    );
    expect(paidAuditJournal).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: "invoice.payment_confirmed",
          details: expect.objectContaining({
            nextStatus: "Bezahlt",
            paymentSource: "bank_match",
          }),
        }),
      ]),
    );

    await page.goto("/#/settings");
    const auditExportDownloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", {
        name: "Rechnungs- und Audit-Export herunterladen",
      })
      .click();
    const auditExportDownload = await auditExportDownloadPromise;
    const auditExportPath = await auditExportDownload.path();
    expect(auditExportPath).toBeTruthy();
    const auditExport = JSON.parse(await readFile(auditExportPath!, "utf8"));
    expect(auditExport.type).toBe("desktop-beta-invoice-audit-export");
    expect(auditExport.notice).toContain("Keine GoBD");
    expect(auditExport.summary).toMatchObject({
      invoices: expect.any(Number),
      finalizedInvoices: expect.any(Number),
      corrections: expect.any(Number),
      auditEntries: expect.any(Number),
      bankTransactions: 1,
      matchedBankTransactions: 1,
      invoicesWithConditionWarnings: expect.any(Number),
    });
    expect(auditExport.invoices).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: invoiceExport.record.id,
          invoiceDetails: expect.objectContaining({
            requiredFieldStatus: expect.objectContaining({ complete: true }),
          }),
        }),
      ]),
    );
    expect(auditExport.auditJournal).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: "invoice.finalized" }),
        expect.objectContaining({ action: "invoice.reminder_recorded" }),
        expect.objectContaining({ action: "invoice.payment_confirmed" }),
        expect.objectContaining({ action: "invoice.correction_created" }),
      ]),
    );
    expect(
      auditExport.invoices.find(
        (invoice: { id: string }) => invoice.id === invoiceExport.record.id,
      ).invoiceDetails.invoice,
    ).toMatchObject({
      paidAt: expect.any(String),
      paymentSource: "bank_match",
      reminderLevel: 1,
    });
    expect(auditExport.auditChain).toMatchObject({
      valid: true,
      checked: auditExport.auditJournal.length,
      invalidEntries: [],
    });
    expect(auditExport.bankTransactions[0]).toMatchObject({
      amount: 1190,
      matchedInvoiceId: invoiceExport.record.id,
    });

    await page.goto("/#/invoices");
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Zahlungsbestätigung");
      await dialog.accept();
    });
    await page
      .getByLabel("Status für E2E Export Rechnung")
      .selectOption("Finalisiert");
    await expect(
      page.getByText("Zahlungsbestätigung storniert."),
    ).toBeVisible();
    const reversedInvoice = await page.evaluate((invoiceId) => {
      const store = JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}");
      return store.invoices.find((invoice: { id: string }) => invoice.id === invoiceId);
    }, invoiceExport.record.id);
    expect(reversedInvoice.status).toBe("Finalisiert");
    expect(reversedInvoice.paidAt).toBeUndefined();
    expect(reversedInvoice.paymentSource).toBeUndefined();
    expect(reversedInvoice.paymentReversedAt).toBeTruthy();
    const reversedAuditJournal = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_audit_journal") || "[]"),
    );
    expect(reversedAuditJournal).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: "invoice.payment_reversed",
          details: expect.objectContaining({
            previousStatus: "Bezahlt",
            nextStatus: "Finalisiert",
            previousPaymentSource: "bank_match",
          }),
        }),
      ]),
    );
  });

  test("persists print layout settings and opens a print preview", async ({ page }) => {
    test.setTimeout(60000);

    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/settings");

    await page
      .getByLabel("Briefkopf für Drucklayout")
      .fill("Bauplan Buddy GmbH\nBeta-Allee 7\n10115 Berlin");
    await page
      .getByLabel("Brieffuß für Drucklayout")
      .fill("Steuernummer folgt\nDanke für Ihr Vertrauen.");
    await page.getByLabel("Logo für Drucklayout auswählen").setInputFiles({
      name: "logo-test.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lqN1ZAAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
    await page.getByLabel("Logogröße für Drucklayout").selectOption("large");
    await page
      .getByLabel("Logo-Position für Drucklayout")
      .selectOption("above");
    await page.getByLabel("Ausrichtung für Drucklayout").selectOption("landscape");
    await page.getByLabel("Ränder für Drucklayout").selectOption("compact");
    const printPreview = page.getByRole("region", {
      name: "Drucklayout Vorschau",
    });
    await expect(page.getByText("Aktuelles Logo: logo-test.png")).toBeVisible();
    await expect(
      printPreview.getByRole("img", { name: "Logo logo-test.png" }),
    ).toBeVisible();
    await expect(printPreview.getByText("Bauplan Buddy GmbH")).toBeVisible();
    await expect(printPreview.getByText("Steuernummer folgt")).toBeVisible();
    const settingsPreviewPromise = page.waitForEvent("popup");
    await page
      .getByRole("button", { name: "Drucklayout-Vorschau öffnen" })
      .click();
    const settingsPreview = await settingsPreviewPromise;
    await settingsPreview.waitForLoadState("domcontentloaded");
    await expect(settingsPreview.getByText("Drucklayout-Vorschau")).toBeVisible();
    await expect(
      settingsPreview.getByText(
        "Ansicht für Briefkopf, Brieffuß, Papierformat und Druckränder.",
      ).first(),
    ).toBeVisible();
    await expect(
      settingsPreview.getByRole("img", { name: "Logo logo-test.png" }),
    ).toBeVisible();
    await expect(
      await settingsPreview
        .getByRole("img", { name: "Logo logo-test.png" })
        .getAttribute("class"),
    ).toContain("brand-logo-large");
    await expect(
      await settingsPreview.locator(".brand").getAttribute("class"),
    ).toContain("brand-above");
    await expect(
      settingsPreview.getByRole("button", {
        name: "Drucker-Einstellungen öffnen",
      }),
    ).toBeVisible();
    await settingsPreview.close();
    await expect(printPreview.getByText("A4, Querformat, schmale Ränder")).toBeVisible();

    await page.reload();
    await expect(page.getByLabel("Briefkopf für Drucklayout")).toHaveValue(
      "Bauplan Buddy GmbH\nBeta-Allee 7\n10115 Berlin",
    );
    await expect(page.getByLabel("Brieffuß für Drucklayout")).toHaveValue(
      "Steuernummer folgt\nDanke für Ihr Vertrauen.",
    );
    await expect(page.getByText("Aktuelles Logo: logo-test.png")).toBeVisible();
    await expect(page.getByLabel("Logogröße für Drucklayout")).toHaveValue(
      "large",
    );
    await expect(page.getByLabel("Logo-Position für Drucklayout")).toHaveValue(
      "above",
    );
    await expect(page.getByLabel("Ausrichtung für Drucklayout")).toHaveValue(
      "landscape",
    );
    await expect(page.getByLabel("Ränder für Drucklayout")).toHaveValue("compact");

    await page.goto("/#/quotes");
    await page
      .getByPlaceholder("Angebotstitel eingeben")
      .fill("E2E Druck Angebot");
    await page.getByRole("button", { name: "Angebot anlegen" }).click();
    await page
      .getByLabel("Kunde für E2E Druck Angebot")
      .selectOption({ label: "Familie Müller" });
    await page
      .getByLabel("Projekt für E2E Druck Angebot")
      .selectOption({ label: "Wohnhaus Südtor" });
    const previewPromise = page.waitForEvent("popup");
    await page
      .getByRole("button", {
        name: "Eintrag E2E Druck Angebot Druckansicht öffnen",
      })
      .click();
    const preview = await previewPromise;
    await preview.waitForLoadState("domcontentloaded");
    await expect(preview.getByText("Bauplan Buddy GmbH")).toBeVisible();
    await expect(
      preview.getByRole("img", { name: "Logo logo-test.png" }),
    ).toBeVisible();
    await expect(
      await preview
        .getByRole("img", { name: "Logo logo-test.png" })
        .getAttribute("class"),
    ).toContain("brand-logo-large");
    await expect(await preview.locator(".brand").getAttribute("class")).toContain(
      "brand-above",
    );
    await expect(preview.getByText("E2E Druck Angebot")).toBeVisible();
    await expect(preview.getByText("Familie Müller")).toBeVisible();
    await expect(preview.getByText("Wohnhaus Südtor")).toBeVisible();
    await expect(preview.getByText("A4, Querformat, schmale Ränder")).toBeVisible();
    await expect(
      preview.getByRole("button", {
        name: "Drucker-Einstellungen öffnen",
      }),
    ).toBeVisible();
    await preview.close();

    await page.goto("/#/invoices");
    await page
      .getByPlaceholder("Rechnungstitel eingeben")
      .fill("E2E Druck Rechnung");
    await page.getByRole("button", { name: "Rechnung anlegen" }).click();
    await page
      .getByLabel("Kunde für E2E Druck Rechnung")
      .selectOption({ label: "Familie Müller" });
    await page
      .getByLabel("Projekt für E2E Druck Rechnung")
      .selectOption({ label: "Wohnhaus Südtor" });
    const invoicePreviewPromise = page.waitForEvent("popup");
    await page
      .getByRole("button", {
        name: "Eintrag E2E Druck Rechnung Druckansicht öffnen",
      })
      .click();
    const invoicePreview = await invoicePreviewPromise;
    await invoicePreview.waitForLoadState("domcontentloaded");
    await expect(
      invoicePreview.locator(".brand").getByText("Bauplan Buddy GmbH"),
    ).toBeVisible();
    await expect(
      invoicePreview.getByRole("img", { name: "Logo logo-test.png" }),
    ).toBeVisible();
    await expect(
      await invoicePreview
        .getByRole("img", { name: "Logo logo-test.png" })
        .getAttribute("class"),
    ).toContain("brand-logo-large");
    await expect(
      await invoicePreview.locator(".brand").getAttribute("class"),
    ).toContain("brand-above");
    await expect(
      invoicePreview.getByRole("heading", { name: "E2E Druck Rechnung" }),
    ).toBeVisible();
    await expect(invoicePreview.getByText("Familie Müller")).toBeVisible();
    await expect(invoicePreview.getByText("Wohnhaus Südtor")).toBeVisible();
    await expect(
      invoicePreview.getByRole("button", {
        name: "Drucker-Einstellungen öffnen",
      }),
    ).toBeVisible();
    await invoicePreview.close();

    await page.goto("/#/settings");
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Drucklayout wirklich zurücksetzen?");
      await dialog.dismiss();
    });
    await page.getByRole("button", { name: "Drucklayout zurücksetzen" }).click();
    await expect(page.getByText("Aktuelles Logo: logo-test.png")).toBeVisible();
    await expect(page.getByLabel("Logogröße für Drucklayout")).toHaveValue(
      "large",
    );

    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Drucklayout wirklich zurücksetzen?");
      await dialog.accept();
    });
    await page.getByRole("button", { name: "Drucklayout zurücksetzen" }).click();
    await expect(
      page.getByText("Drucklayout wurde auf Standardwerte zurückgesetzt."),
    ).toBeVisible();
    await expect(page.getByText("Logo optional")).toBeVisible();
    await expect(
      page.getByText("Optional: PNG, JPG oder WebP bis 1 MB."),
    ).toBeVisible();
    await expect(page.getByText("Aktuelles Logo: logo-test.png")).toBeHidden();
    await expect(page.getByLabel("Logogröße für Drucklayout")).toBeHidden();
    await expect(page.getByLabel("Logo-Position für Drucklayout")).toBeHidden();
    await expect(page.getByLabel("Briefkopf für Drucklayout")).toHaveValue(
      "Bauplan Buddy\nMusterstraße 12\n12345 Musterstadt",
    );
    await expect(page.getByLabel("Ausrichtung für Drucklayout")).toHaveValue(
      "portrait",
    );
    await expect(page.getByLabel("Ränder für Drucklayout")).toHaveValue("normal");
    await page.reload();
    await expect(
      page.getByText("Optional: PNG, JPG oder WebP bis 1 MB."),
    ).toBeVisible();
    await page.getByLabel("Logo für Drucklayout auswählen").setInputFiles({
      name: "kein-logo.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("kein logo"),
    });
    await expect(
      page.getByText("Bitte ein Logo als PNG, JPG oder WebP auswählen."),
    ).toBeVisible();
    await expect(page.getByText("Aktuelles Logo: kein-logo.txt")).toBeHidden();
    await page.getByLabel("Logo für Drucklayout auswählen").setInputFiles({
      name: "zu-gross.png",
      mimeType: "image/png",
      buffer: Buffer.alloc(1024 * 1024 + 1, 1),
    });
    await expect(page.getByText("Das Logo darf maximal 1 MB groß sein.")).toBeVisible();
    await expect(page.getByText("Aktuelles Logo: zu-gross.png")).toBeHidden();

    await page.getByLabel("Logo für Drucklayout auswählen").setInputFiles({
      name: "logo-entfernen.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lqN1ZAAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
    await expect(page.getByText("Aktuelles Logo: logo-entfernen.png")).toBeVisible();
    await page.getByRole("button", { name: "Logo entfernen" }).click();
    await expect(page.getByText("Logo wurde aus dem Drucklayout entfernt.")).toBeVisible();
    await expect(page.getByText("Aktuelles Logo: logo-entfernen.png")).toBeHidden();
    await expect(page.getByLabel("Logogröße für Drucklayout")).toBeHidden();
    await expect(page.getByLabel("Logo-Position für Drucklayout")).toBeHidden();
    await expect(page.getByLabel("Briefkopf für Drucklayout")).toHaveValue(
      "Bauplan Buddy\nMusterstraße 12\n12345 Musterstadt",
    );
  });

  test("keeps old print layout storage compatible with optional logos", async ({
    page,
  }) => {
    const runtimeErrors: string[] = [];
    page.on("pageerror", (error) => runtimeErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") {
        runtimeErrors.push(message.text());
      }
    });

    await page.getByRole("button", { name: "Anmelden" }).click();

    await page.evaluate(() => {
      localStorage.setItem(
        "bauplan_beta_print_settings",
        JSON.stringify({
          letterhead: "Altbestand GmbH\nBauweg 4",
          footer: "Alter Brieffuß",
          paperSize: "A4",
          orientation: "portrait",
          marginPreset: "normal",
        }),
      );
    });
    await page.goto("/#/settings");
    await expect(page.getByText("Logo optional")).toBeVisible();
    await expect(
      page.getByText("Optional: PNG, JPG oder WebP bis 1 MB."),
    ).toBeVisible();
    await expect(page.getByText("Aktuelles Logo")).toBeHidden();
    await expect(page.getByLabel("Logogröße für Drucklayout")).toBeHidden();
    await expect(page.getByLabel("Logo-Position für Drucklayout")).toBeHidden();
    await expect(page.getByLabel("Briefkopf für Drucklayout")).toHaveValue(
      "Altbestand GmbH\nBauweg 4",
    );
    await expect(page.getByLabel("Brieffuß für Drucklayout")).toHaveValue(
      "Alter Brieffuß",
    );

    await page.evaluate(() => {
      localStorage.setItem(
        "bauplan_beta_print_settings",
        JSON.stringify({
          logoDataUrl: "data:image/svg+xml;base64,PHN2Zy8+",
          logoName: "bad.svg",
          logoSize: "large",
          logoPlacement: "above",
          letterhead: "Altbestand GmbH\nBauweg 4",
          footer: "Alter Brieffuß",
          paperSize: "A4",
          orientation: "portrait",
          marginPreset: "normal",
        }),
      );
    });
    await page.reload();
    await expect(page.getByText("Logo optional")).toBeVisible();
    await expect(page.getByText("Aktuelles Logo: bad.svg")).toBeHidden();
    await expect(page.getByRole("img", { name: "Logo bad.svg" })).toBeHidden();
    await expect(page.getByLabel("Logogröße für Drucklayout")).toBeHidden();
    await expect(page.getByLabel("Logo-Position für Drucklayout")).toBeHidden();
    expect(runtimeErrors).toEqual([]);
  });

  test("exports and restores local beta data from settings", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/projects");

    await page
      .getByPlaceholder("Projektname eingeben")
      .fill("E2E Backup Projekt");
    await page.getByRole("button", { name: "Projekt anlegen" }).click();
    await expect(page.getByText("E2E Backup Projekt")).toBeVisible();

    await page.goto("/#/invoices");
    await page
      .getByPlaceholder("Rechnungstitel eingeben")
      .fill("E2E Backup Rechnung");
    await page.getByRole("button", { name: "Rechnung anlegen" }).click();

    await page.goto("/#/settings");
    await page.getByLabel("Bankumsatz-CSV auswählen").setInputFiles({
      name: "backup-bank.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "date,name,purpose,amount\n2026-06-02,Backup Kunde,E2E Backup Rechnung,100",
        "utf8",
      ),
    });

    await page.goto("/#/documents");
    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          openFileDialog: async () => ({
            canceled: false,
            filePaths: ["C:\\Users\\Tester\\Desktop\\Backup Plan.pdf"],
          }),
          readFile: async () => ({
            ok: true,
            path: "C:\\Users\\Tester\\Desktop\\Backup Plan.pdf",
            name: "Backup Plan.pdf",
            mimeType: "application/pdf",
            size: 4096,
            dataBase64: "ZG9rdW1lbnQ=",
          }),
          writeFile: async () => ({
            ok: true,
            path: "C:\\Users\\Tester\\Documents\\Bauplan Buddy\\Backup Plan.pdf",
            name: "Backup Plan.pdf",
            mimeType: "application/pdf",
          }),
        },
      });
    });
    await page.getByRole("button", { name: "Datei importieren" }).click();
    await expect(page.getByText("Backup Plan.pdf")).toBeVisible();

    await page.goto("/#/settings");
    await page.getByLabel("Logo für Drucklayout auswählen").setInputFiles({
      name: "backup-logo.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lqN1ZAAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
    await expect(page.getByText("Aktuelles Logo: backup-logo.png")).toBeVisible();
    await page.getByLabel("Logogröße für Drucklayout").selectOption("small");
    await page
      .getByLabel("Logo-Position für Drucklayout")
      .selectOption("above");
    await page
      .getByRole("textbox", {
        name: "Leistendes Unternehmen für Rechnungen",
        exact: true,
      })
      .fill("Backup Bau GmbH");
    await page
      .getByLabel("Anschrift leistendes Unternehmen für Rechnungen")
      .fill("Backupstraße 8\n10115 Berlin");
    await page
      .getByLabel("Steuernummer oder USt-IdNr. für Rechnungen")
      .fill("DE111222333");
    await page.getByLabel("Bankname für Rechnungen").fill("Backup Bank");
    await page.getByLabel("IBAN für Rechnungen").fill("DE44500105175407324931");
    await page.getByLabel("BIC für Rechnungen").fill("INGDDEFFXXX");
    await page
      .getByLabel("Zahlungshinweis für Rechnungen")
      .fill("Zahlbar ohne Abzug nach Zahlungsziel.");
    await page.getByLabel("Standard-Steuersatz für Rechnungen").fill("7");
    await page.getByLabel("Standard-Zahlungsziel in Tagen").fill("10");
    await page.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}");
      localStorage.setItem(
        "bauplan_beta_store",
        JSON.stringify({
          ...store,
          quotes: [
            ...(store.quotes || []),
            {
              id: "ANG-BACKUP-BAD",
              title: "Backup Angebot mit falschen Konditionen",
              subtitle: "Altdaten",
              status: "Entwurf",
              amount: 1000,
              date: "2026-06-01",
              paymentTermsDays: 999,
              discountPercent: 150,
            },
          ],
          invoices: [
            ...(store.invoices || []),
            {
              id: "RE-BACKUP-BAD",
              title: "Backup Rechnung mit falschen Konditionen",
              subtitle: "Altdaten",
              status: "Offen",
              amount: 1000,
              date: "2026-06-01",
              supplierName: "Bauplan Buddy GmbH",
              supplierAddress: "Musterstraße 12\n12345 Musterstadt",
              supplierTaxId: "DE123456789",
              recipientName: "Familie Müller",
              recipientAddress: "Kundenweg 4\n12345 Musterstadt",
              invoiceNumber: "RE-BACKUP-BAD",
              serviceDate: "2026-06-01",
              dueDate: "2026-06-15",
              paymentTermsDays: 14,
              discountPercent: 3,
              discountDays: 21,
              serviceDescription: "Backup Konditionsprüfung",
              taxRate: 150,
            },
          ],
        }),
      );
    });
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Daten sichern" }).click();
    const download = await downloadPromise;
    const backupPath = await download.path();
    expect(backupPath).toBeTruthy();
    const backupStream = await download.createReadStream();
    const backupChunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      backupStream.on("data", (chunk) => backupChunks.push(Buffer.from(chunk)));
      backupStream.on("end", resolve);
      backupStream.on("error", reject);
    });
    const backupJson = JSON.parse(Buffer.concat(backupChunks).toString("utf8"));
    expect(backupJson.type).toBe("desktop-beta-backup");
    expect(backupJson.schemaVersion).toBe(2);
    expect(backupJson.printSettings.logoName).toBe("backup-logo.png");
    expect(backupJson.printSettings.logoSize).toBe("small");
    expect(backupJson.printSettings.logoPlacement).toBe("above");
    expect(backupJson.printSettings.logoDataUrl).toContain("data:image/png;base64,");
    expect(backupJson.billingProfile).toMatchObject({
      supplierName: "Backup Bau GmbH",
      supplierAddress: "Backupstraße 8\n10115 Berlin",
      supplierTaxId: "DE111222333",
      bankName: "Backup Bank",
      iban: "DE44500105175407324931",
      bic: "INGDDEFFXXX",
      paymentNote: "Zahlbar ohne Abzug nach Zahlungsziel.",
      defaultTaxRate: 7,
      defaultPaymentTermsDays: 10,
    });
    expect(backupJson.conditionCounts).toMatchObject({
      quotesWithWarnings: 1,
      invoicesWithWarnings: 1,
    });
    expect(backupJson.conditionCounts.incompleteInvoices).toBeGreaterThanOrEqual(1);
    expect(backupJson.auditJournal).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: "invoice.created",
          entityType: "invoice",
        }),
      ]),
    );
    expect(backupJson.numbering.invoiceNext).toBeGreaterThan(1);
    expect(backupJson.numbering.creditNext).toBeGreaterThanOrEqual(1);
    expect(backupJson.bankTransactions).toHaveLength(1);
    expect(backupJson.bankTransactions[0]).toMatchObject({
      amount: 100,
      currency: "EUR",
    });
    expect(backupJson.documentFiles).toHaveLength(1);
    expect(backupJson.documentFiles[0].filename).toBe("Backup Plan.pdf");
    expect(backupJson.documentFiles[0].dataBase64).toBe("ZG9rdW1lbnQ=");

    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Lokale Daten wirklich zurücksetzen?");
      await dialog.dismiss();
    });
    await page.getByRole("button", { name: "Beispieldaten zurücksetzen" }).click();
    await page.goto("/#/projects");
    await expect(page.getByText("E2E Backup Projekt")).toBeVisible();

    await page.goto("/#/settings");
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Lokale Daten wirklich zurücksetzen?");
      await dialog.accept();
    });
    await page.getByRole("button", { name: "Beispieldaten zurücksetzen" }).click();
    await page.goto("/#/projects");
    await expect(page.getByText("E2E Backup Projekt")).toBeHidden();

    await page.goto("/#/settings");
    const { schemaVersion: _legacySchemaVersion, ...legacyBackupJson } = backupJson;
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Datensicherung einspielen?");
      await dialog.accept();
    });
    await page.getByLabel("Datensicherung auswählen").setInputFiles({
      name: "legacy-backup-without-schema.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(legacyBackupJson), "utf8"),
    });
    await page.waitForURL("**/#/settings");
    await page.goto("/#/projects");
    await expect(page.getByText("E2E Backup Projekt")).toBeVisible();

    await page.goto("/#/settings");
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Lokale Daten wirklich zurücksetzen?");
      await dialog.accept();
    });
    await page.getByRole("button", { name: "Beispieldaten zurücksetzen" }).click();
    await page.goto("/#/projects");
    await expect(page.getByText("E2E Backup Projekt")).toBeHidden();

    await page.goto("/#/settings");
    await page.getByLabel("Datensicherung auswählen").setInputFiles({
      name: "future-backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          app: "Bauplan Buddy",
          type: "desktop-beta-backup",
          schemaVersion: backupJson.schemaVersion + 1,
          store: backupJson.store,
        }),
        "utf8",
      ),
    });
    await expect(
      page.getByText(
        "Diese Datensicherung stammt aus einer neueren Version und kann mit dieser App nicht sicher eingespielt werden.",
      ),
    ).toBeVisible();
    await page.goto("/#/projects");
    await expect(page.getByText("E2E Backup Projekt")).toBeHidden();

    await page.goto("/#/settings");
    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          writeFile: async () => ({
            ok: false,
            message: "write blocked",
          }),
        },
      });
    });
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Datensicherung einspielen?");
      await dialog.accept();
    });
    await page.getByLabel("Datensicherung auswählen").setInputFiles({
      name: "backup-with-failing-document-write.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(backupJson), "utf8"),
    });
    await page.waitForURL("**/#/settings");
    await expect(
      page.getByText(
        `${backupJson.documentFiles[0].documentId}: Dokumentdatei konnte nicht wiederhergestellt werden.`,
      ),
    ).toBeVisible();
    await page.goto("/#/documents");
    await expect(page.getByText("Backup Plan.pdf")).toBeVisible();
    await expect(page.getByText("Aus Datensicherung wiederhergestellt")).toBeHidden();

    await page.goto("/#/settings");
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Lokale Daten wirklich zurücksetzen?");
      await dialog.accept();
    });
    await page.getByRole("button", { name: "Beispieldaten zurücksetzen" }).click();
    await page.goto("/#/projects");
    await expect(page.getByText("E2E Backup Projekt")).toBeHidden();

    await page.goto("/#/settings");
    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          writeFile: async (name: string) => {
            const writes = JSON.parse(
              localStorage.getItem("bauplan_backup_restore_writes") || "[]",
            );
            localStorage.setItem(
              "bauplan_backup_restore_writes",
              JSON.stringify([...writes, name]),
            );
            return {
              ok: true,
              path: `C:\\Users\\Tester\\Documents\\Bauplan Buddy\\${name}`,
              name,
              mimeType: "application/pdf",
            };
          },
        },
      });
    });

    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Datensicherung einspielen?");
      await dialog.dismiss();
    });
    await page
      .getByLabel("Datensicherung auswählen")
      .setInputFiles(backupPath!);
    await expect(
      page.getByText("Datensicherung wurde nicht eingespielt."),
    ).toBeVisible();
    await page.goto("/#/projects");
    await expect(page.getByText("E2E Backup Projekt")).toBeHidden();

    await page.goto("/#/settings");
    const restoreBackupJson = {
      ...backupJson,
      documentFiles: [
        ...backupJson.documentFiles,
        {
          documentId: "DOK-NOT-IN-STORE",
          filename: "orphan.pdf",
          source: "imported",
          size: 12,
          dataBase64: "b3JwaGFu",
        },
        {
          documentId: backupJson.documentFiles[0].documentId,
          filename: "../bad.exe",
          source: "imported",
          size: 12,
          dataBase64: "not valid base64!",
        },
        {
          documentId: backupJson.documentFiles[0].documentId,
          filename: "too-large.pdf",
          source: "imported",
          size: 30 * 1024 * 1024,
          dataBase64: "dG9vLWxhcmdl",
        },
      ],
    };
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Datensicherung einspielen?");
      await dialog.accept();
    });
    await page.getByLabel("Datensicherung auswählen").setInputFiles({
      name: "backup-with-invalid-document-files.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(restoreBackupJson), "utf8"),
    });
    await page.waitForURL("**/#/settings");

    await page.goto("/#/projects");
    await expect(page.getByText("E2E Backup Projekt")).toBeVisible();
    await page.goto("/#/quotes");
    await expect(page.getByText("Backup Angebot mit falschen Konditionen")).toBeVisible();
    await expect(page.getByText(/Konditionen prüfen:/)).toBeVisible();
    await page.goto("/#/invoices");
    await expect(page.getByText("Backup Rechnung mit falschen Konditionen")).toBeVisible();
    await expect(page.getByText(/Rechnungswerte prüfen:/)).toBeVisible();
    await page.goto("/#/documents");
    await expect(page.getByText("Backup Plan.pdf")).toBeVisible();
    await expect(page.getByText("Aus Datensicherung wiederhergestellt")).toBeVisible();
    await page.goto("/#/settings");
    await expect(
      page.getByText(
        "3 Dokumentdatei-Einträge aus der Datensicherung wurden wegen ungültiger Metadaten übersprungen.",
      ),
    ).toBeVisible();
    await expect(page.getByText("Aktuelles Logo: backup-logo.png")).toBeVisible();
    const restoredAuditJournal = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_audit_journal") || "[]"),
    );
    expect(restoredAuditJournal).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: "invoice.created",
          entityType: "invoice",
        }),
      ]),
    );
    const restoredNumbering = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_numbering") || "{}"),
    );
    expect(restoredNumbering.invoiceNext).toBe(backupJson.numbering.invoiceNext);
    expect(restoredNumbering.creditNext).toBe(backupJson.numbering.creditNext);
    const restoredBankTransactions = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_bank_transactions") || "[]"),
    );
    expect(restoredBankTransactions).toHaveLength(1);
    expect(restoredBankTransactions[0].amount).toBe(100);
    const restoreWrites = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_backup_restore_writes") || "[]"),
    );
    expect(restoreWrites).toHaveLength(1);
    expect(restoreWrites[0]).toContain("Backup Plan.pdf");
    expect(restoreWrites[0]).not.toContain("orphan.pdf");
    expect(restoreWrites[0]).not.toContain("bad.exe");
    expect(restoreWrites[0]).not.toContain("too-large.pdf");
    await expect(page.getByLabel("Logogröße für Drucklayout")).toHaveValue(
      "small",
    );
    await expect(page.getByLabel("Logo-Position für Drucklayout")).toHaveValue(
      "above",
    );
    await expect(
      page.getByRole("textbox", {
        name: "Leistendes Unternehmen für Rechnungen",
        exact: true,
      }),
    ).toHaveValue("Backup Bau GmbH");
    await expect(
      page.getByLabel("Steuernummer oder USt-IdNr. für Rechnungen"),
    ).toHaveValue("DE111222333");
    await expect(page.getByLabel("Bankname für Rechnungen")).toHaveValue(
      "Backup Bank",
    );
    await expect(page.getByLabel("IBAN für Rechnungen")).toHaveValue(
      "DE44500105175407324931",
    );
    await expect(page.getByLabel("BIC für Rechnungen")).toHaveValue(
      "INGDDEFFXXX",
    );
    await expect(page.getByLabel("Zahlungshinweis für Rechnungen")).toHaveValue(
      "Zahlbar ohne Abzug nach Zahlungsziel.",
    );
    await expect(page.getByLabel("Standard-Steuersatz für Rechnungen")).toHaveValue(
      "7",
    );
    await expect(page.getByLabel("Standard-Zahlungsziel in Tagen")).toHaveValue(
      "10",
    );
  });

  test("shows document file warnings during backup", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/documents");
    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          openFileDialog: async () => ({
            canceled: false,
            filePaths: ["C:\\Users\\Tester\\Desktop\\Fehlender Plan.pdf"],
          }),
          readFile: async () => ({
            ok: false,
            message: "Datei nicht gefunden",
          }),
        },
      });
    });

    await page.getByRole("button", { name: "Datei verlinken" }).click();
    await expect(page.getByText("Fehlender Plan.pdf")).toBeVisible();

    await page.goto("/#/settings");
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Daten sichern" }).click();
    await downloadPromise;

    await expect(
      page.getByText("Datensicherung wurde mit 1 Dateihinweisen erstellt."),
    ).toBeVisible();
    await expect(page.getByText("Dateihinweise zur Datensicherung")).toBeVisible();
    await expect(
      page.getByText(/Datei konnte nicht in die Sicherung aufgenommen werden/),
    ).toBeVisible();
  });

  test("exports a support report without raw beta records", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}");
      localStorage.setItem(
        "bauplan_beta_store",
        JSON.stringify({
          ...store,
          quotes: [
            ...(store.quotes || []),
            {
              id: "ANG-SUPPORT-BAD",
              title: "Supportbericht Rohdaten Angebot",
              subtitle: "Darf nicht im Supportbericht stehen",
              status: "Entwurf",
              amount: 1000,
              date: "2026-06-01",
              paymentTermsDays: 999,
              discountPercent: 150,
            },
          ],
          invoices: [
            ...(store.invoices || []),
            {
              id: "RE-SUPPORT-BAD",
              title: "Supportbericht Rohdaten Rechnung",
              subtitle: "Darf nicht im Supportbericht stehen",
              status: "Offen",
              amount: 1000,
              date: "2026-06-01",
              supplierName: "Bauplan Buddy GmbH",
              supplierAddress: "Musterstraße 12\n12345 Musterstadt",
              supplierTaxId: "DE123456789",
              recipientName: "Familie Müller",
              recipientAddress: "Kundenweg 4\n12345 Musterstadt",
              invoiceNumber: "RE-SUPPORT-BAD",
              serviceDate: "2026-06-01",
              dueDate: "2026-06-15",
              paymentTermsDays: 14,
              discountPercent: 3,
              discountDays: 21,
              serviceDescription: "Supportbericht Konditionsprüfung",
              taxRate: 150,
            },
          ],
        }),
      );
    });
    await page.goto("/#/settings");
    await page.getByLabel("Logo für Drucklayout auswählen").setInputFiles({
      name: "support-logo.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lqN1ZAAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
    await page.getByLabel("Logogröße für Drucklayout").selectOption("large");
    await page
      .getByLabel("Logo-Position für Drucklayout")
      .selectOption("above");

    const downloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Supportbericht herunterladen" })
      .click();
    const download = await downloadPromise;
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];

    await new Promise<void>((resolve, reject) => {
      stream.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
      stream.on("end", resolve);
      stream.on("error", reject);
    });

    const report = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    expect(report.type).toBe("desktop-beta-support-report");
    expect(report.version).toBe("0.0.2-beta.17");
    expect(report.dataCounts.projects).toBeGreaterThanOrEqual(1);
    expect(report.conditionCounts).toMatchObject({
      quotesWithWarnings: 1,
      invoicesWithWarnings: 1,
    });
    expect(report.conditionCounts.incompleteInvoices).toBeGreaterThanOrEqual(1);
    expect(report.documentCounts).toEqual({
      imported: 0,
      linked: 0,
      missing: 0,
      assigned: 1,
    });
    expect(report.printLayout).toMatchObject({
      paperSize: "A4",
      orientation: "portrait",
      marginPreset: "normal",
      hasLogo: true,
      logoSize: "large",
      logoPlacement: "above",
      hasLetterhead: true,
      hasFooter: true,
    });
    expect(report.bankImport).toMatchObject({
      transactions: 0,
      matched: 0,
    });
    expect(report.auditCounts).toMatchObject({
      chainValid: true,
      chainInvalidEntries: 0,
    });
    const reportJson = JSON.stringify(report);
    expect(reportJson).not.toContain("Wohnhaus Südtor");
    expect(reportJson).not.toContain("Supportbericht Rohdaten Angebot");
    expect(reportJson).not.toContain("Supportbericht Rohdaten Rechnung");
    expect(reportJson).not.toContain("Beta Import.pdf");
    expect(reportJson).not.toContain("admin@bauplan.de");
    expect(reportJson).not.toContain("support-logo.png");
    expect(reportJson).not.toContain("data:image");
    expect(reportJson).not.toContain("base64");
  });

  test("recovers from malformed local beta storage", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.evaluate(() => {
      localStorage.setItem("bauplan_beta_user", JSON.stringify({
        email: "admin@bauplan.de",
        name: "Admin Beta",
        role: "Admin",
      }));
      localStorage.setItem("bauplan_offline_user", JSON.stringify({
        id: "offline-admin@bauplan.de",
        email: "admin@bauplan.de",
        firstName: "Admin",
        lastName: "",
        name: "Admin",
        role: "ADMIN",
        status: "ACTIVE",
        permissions: [],
      }));
      localStorage.setItem("bauplan_beta_store", JSON.stringify({
        projects: "kaputt",
        quotes: [{ title: "Unvollständiges Angebot" }],
        invoices: null,
      }));
    });

    await page.goto("/#/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await expect(page.getByText("Wohnhaus Südtor", { exact: true })).toBeVisible();

    await page.goto("/#/settings");
    const downloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Supportbericht herunterladen" })
      .click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain("supportbericht");
  });

  test("flags restored invoices with invalid local billing ranges", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.evaluate(() => {
      const invoice = {
        id: "RE-RANGE-001",
        title: "Importierte Rechnung mit falschen Werten",
        subtitle: "Wertebereich prüfen",
        status: "Offen",
        amount: 1000,
        date: "2026-06-01",
        supplierName: "Bauplan Buddy GmbH",
        supplierAddress: "Musterstraße 12\n12345 Musterstadt",
        supplierTaxId: "DE123456789",
        recipientName: "Familie Müller",
        recipientAddress: "Kundenweg 4\n12345 Musterstadt",
        invoiceNumber: "RE-RANGE-001",
        serviceDate: "2026-06-01",
        dueDate: "2026-05-31",
        paymentTermsDays: 14,
        discountPercent: 3,
        discountDays: 21,
        serviceDescription: "Prüfung importierter Rechnungsdaten",
        taxRate: 150,
      };
      localStorage.setItem(
        "bauplan_beta_store",
        JSON.stringify({
          projects: [],
          quotes: [],
          invoices: [invoice],
          customers: [],
          appointments: [],
          documents: [],
        }),
      );
    });

    await page.goto("/#/invoices");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(
      page.getByText("Importierte Rechnung mit falschen Werten"),
    ).toBeVisible();
    await expect(page.getByText("Pflichtangaben unvollständig:")).toBeVisible();
    await expect(page.getByText(/Steuersatz/)).toBeVisible();
    await expect(page.getByText(/Skontofrist/)).toBeVisible();
    await expect(page.getByText(/Fälligkeitsdatum/)).toBeVisible();
    await expect(page.getByText(/Rechnungswerte prüfen:/)).toBeVisible();
    await expect(
      page.getByText(/Steuersatz außerhalb des erlaubten Bereichs/),
    ).toBeVisible();
    await expect(page.getByText(/Skontofrist länger als Zahlungsziel/)).toBeVisible();
    await expect(page.getByText("Rabatt/Skonto: 3 % innerhalb 21 Tagen")).toHaveCount(0);
    const invalidInvoiceDownloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", {
        name: "Eintrag Importierte Rechnung mit falschen Werten exportieren",
      })
      .click();
    const invalidInvoiceDownload = await invalidInvoiceDownloadPromise;
    const invalidInvoicePath = await invalidInvoiceDownload.path();
    expect(invalidInvoicePath).toBeTruthy();
    const invalidInvoiceExport = JSON.parse(
      await readFile(invalidInvoicePath!, "utf8"),
    );
    expect(invalidInvoiceExport.complianceStatus.requiredFieldsComplete).toBe(false);
    expect(invalidInvoiceExport.complianceStatus.conditionsComplete).toBe(false);
    expect(invalidInvoiceExport.invoiceDetails.invoice).toMatchObject({
      taxRate: 19,
      paymentTermsDays: 14,
      discountPercent: 3,
      discountDays: null,
      requiredConditionsComplete: false,
    });
    expect(invalidInvoiceExport.invoiceDetails.invoice).not.toHaveProperty(
      "discountDueDate",
    );
    expect(invalidInvoiceExport.invoiceDetails.invoice.conditionWarnings).toEqual(
      expect.arrayContaining([
        "Steuersatz außerhalb des erlaubten Bereichs",
        "Skontofrist länger als Zahlungsziel",
      ]),
    );
  });

  test("creates invoices safely from restored quotes with invalid conditions", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.evaluate(() => {
      localStorage.setItem(
        "bauplan_beta_billing_profile",
        JSON.stringify({
          supplierName: "Bauplan Buddy GmbH",
          supplierAddress: "Musterstraße 12\n12345 Musterstadt",
          supplierTaxId: "DE123456789",
          bankName: "",
          iban: "",
          bic: "",
          paymentNote: "",
          defaultTaxRate: 19,
          defaultPaymentTermsDays: 14,
        }),
      );
      localStorage.setItem(
        "bauplan_beta_store",
        JSON.stringify({
          projects: [],
          customers: [],
          quotes: [
            {
              id: "ANG-BAD-001",
              title: "Importiertes Angebot mit falschem Rabatt",
              subtitle: "Altdaten",
              status: "Angenommen",
              amount: 1000,
              date: "2026-06-01",
              quoteValidUntil: "2026-07-01",
              paymentTermsDays: 999,
              discountPercent: 150,
            },
          ],
          invoices: [],
          appointments: [],
          documents: [],
        }),
      );
    });

    await page.goto("/#/quotes");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(
      page.getByText("Importiertes Angebot mit falschem Rabatt"),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Konditionen prüfen: Zahlungsziel außerhalb des erlaubten Bereichs, Rabatt außerhalb des erlaubten Bereichs.",
      ),
    ).toBeVisible();
    await expect(
      page.getByText("Zahlungsziel nach Rechnung: 999 Tage."),
    ).toHaveCount(0);
    await expect(page.getByText("Angebotsrabatt: 150 %.")).toHaveCount(0);
    const invalidQuoteDownloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", {
        name: "Eintrag Importiertes Angebot mit falschem Rabatt exportieren",
      })
      .click();
    const invalidQuoteDownload = await invalidQuoteDownloadPromise;
    const invalidQuotePath = await invalidQuoteDownload.path();
    expect(invalidQuotePath).toBeTruthy();
    const invalidQuoteExport = JSON.parse(await readFile(invalidQuotePath!, "utf8"));
    expect(invalidQuoteExport.complianceStatus.conditionsComplete).toBe(false);
    expect(invalidQuoteExport.quoteDetails.quote).toMatchObject({
      paymentTermsDays: null,
      discountPercent: 0,
      discountAmount: null,
      amountAfterDiscount: 1000,
      requiredConditionsComplete: false,
    });
    expect(invalidQuoteExport.quoteDetails.quote.conditionWarnings).toEqual(
      expect.arrayContaining([
        "Zahlungsziel außerhalb des erlaubten Bereichs",
        "Rabatt außerhalb des erlaubten Bereichs",
      ]),
    );
    await page
      .getByRole("button", {
        name: "Rechnung aus Importiertes Angebot mit falschem Rabatt anlegen",
      })
      .click();
    await expect(
      page.getByText("Rechnung wurde aus dem Angebot lokal angelegt."),
    ).toBeVisible();
    await page.goto("/#/invoices");
    await expect(
      page.getByText("Rechnung zu Importiertes Angebot mit falschem Rabatt"),
    ).toBeVisible();
    await expect(page.locator("section").getByText("1.000 €")).toBeVisible();
    await expect(page.getByText("Zahlungsziel: 14 Tage.")).toBeVisible();
  });

  test("fits the mobile viewport without hiding the primary flow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Anmelden" }).click();

    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Projekte/ })).toBeVisible();
  });

  test("keeps core layouts usable on desktop and tablet widths", async ({
    page,
  }) => {
    const viewports = [
      { width: 1366, height: 768, label: "Desktop klein" },
      { width: 1920, height: 1080, label: "Desktop groß" },
      { width: 768, height: 1024, label: "Tablet" },
    ];

    for (const viewport of viewports) {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await page.goto("/#/login", { waitUntil: "domcontentloaded" });
      await page.getByRole("button", { name: "Anmelden" }).click();

      await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
      await page.goto("/#/projects");
      await expect(
        page.getByRole("heading", { level: 1, name: "Projekte" }),
      ).toBeVisible();
      await expect(page.getByLabel("Projektname eingeben")).toBeVisible();
      await expect(page.getByLabel("Projekte filtern")).toBeVisible();
      await page.goto("/#/settings");
      await expect(
        page.getByRole("button", { name: "Daten sichern" }),
        viewport.label,
      ).toBeVisible();

      await page.evaluate(() => {
        localStorage.removeItem("bauplan_offline_user");
        localStorage.removeItem("bauplan_beta_user");
      });
    }
  });
});
