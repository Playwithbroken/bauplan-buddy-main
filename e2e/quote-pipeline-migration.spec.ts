import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

const localQuoteId = "ANG-LOCAL-9001";
const remoteQuoteId = "server-quote-42";
const remoteQuoteNumber = "ANG-2026-0042";
const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PATCH, OPTIONS",
  "access-control-allow-headers": "content-type, authorization, x-organization-id",
};

test.describe("Quote pipeline migration", () => {
  test.use({ serviceWorkers: "block" });

  test.beforeEach(async ({ page }) => {
    await page.goto("/#/login", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
      localStorage.removeItem("bauplan_offline_user");
      localStorage.removeItem("bauplan_beta_user");
      localStorage.removeItem("bauplan_beta_store");
      localStorage.setItem("bauplan_first_setup:offline-admin@bauplan.de", "complete");
    });
    await page.goto("/#/login", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: "Anmelden" })).toBeVisible();
    await page.getByRole("button", { name: "Anmelden" }).click();
    await expect(page).toHaveURL(/#\/dashboard/);

    await page.evaluate(
      ({ quoteId }) => {
        const store = JSON.parse(
          localStorage.getItem("bauplan_beta_store") || "{}",
        );
        store.quotes = [
          {
            id: quoteId,
            title: "Kopiertes LV Stahlbau",
            subtitle: "Goldbeck Musterprojekt",
            status: "Gesendet",
            amount: 125000,
            date: "2026-07-01",
            customerId: "customer-1",
            quoteValidUntil: "2026-08-31",
            pipelineStatus: "Angebot wird geprüft",
            winProbability: 60,
            responsibleEstimator: "Max Mustermann",
            workshopHours: 180,
            assemblyHours: 90,
            pipelineNotes: "Entscheidung nach technischer Klärung",
          },
        ];
        store.quotePipelineMigrationMappings = [];
        localStorage.setItem("bauplan_beta_store", JSON.stringify(store));
      },
      { quoteId: localQuoteId },
    );
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: "Dashboard" }),
    ).toBeVisible();
  });

  test("confirms, persists and safely transfers a suggested mapping", async ({
    page,
  }) => {
    const previewRequests: Array<Record<string, unknown>> = [];
    const pipelinePatches: Array<Record<string, unknown>> = [];
    let serverWritten = false;

    await page.route("**/api/v1/quotes/pipeline/migration-preview", async (route) => {
      const request = route.request();
      if (request.method() === "OPTIONS") {
        await route.fulfill({ status: 204, headers: corsHeaders });
        return;
      }
      const body = request.postDataJSON() as {
        schemaVersion: number;
        records: Array<{
          localQuoteId: string;
          identifiers: string[];
        }>;
      };
      previewRequests.push(body);
      const confirmed = body.records[0]?.identifiers.includes(remoteQuoteId);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: corsHeaders,
        body: JSON.stringify({
          data: {
            schemaVersion: 1,
            rows: [
              {
                localQuoteId,
                status: serverWritten
                  ? "server_has_data"
                  : confirmed
                    ? "ready"
                    : "review_required",
                remoteQuoteId,
                remoteQuoteNumber,
              },
            ],
          },
        }),
      });
    });

    await page.route("**/api/v1/quotes/pipeline/settings", async (route) => {
      if (route.request().method() === "OPTIONS") {
        await route.fulfill({ status: 204, headers: corsHeaders });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: corsHeaders,
        body: JSON.stringify({
          data: {
            planningYear: 2026,
            targetUtilizationPercent: 85,
            constructionWeeklyHours: 160,
            workshopWeeklyHours: 320,
            assemblyWeeklyHours: 240,
            updatedAt: "2026-07-30T10:00:00.000Z",
          },
        }),
      });
    });

    await page.route(
      `**/api/v1/quotes/${remoteQuoteId}/pipeline`,
      async (route) => {
        if (route.request().method() === "OPTIONS") {
          await route.fulfill({ status: 204, headers: corsHeaders });
          return;
        }
        pipelinePatches.push(route.request().postDataJSON());
        serverWritten = true;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: corsHeaders,
          body: JSON.stringify({ data: { quoteId: remoteQuoteId } }),
        });
      },
    );

    await page.goto("/#/quote-pipeline");
    await expect(
      page.getByRole("heading", { name: "Angebotspipeline" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Serverübernahme prüfen" })
      .click();

    let dialog = page.getByRole("dialog", {
      name: "Lokale Pipeline sicher übernehmen",
    });
    await expect(dialog.getByText("Kopiertes LV Stahlbau")).toBeVisible();
    await expect(dialog.getByText("Manuelle Prüfung")).toBeVisible();
    await dialog
      .getByRole("button", {
        name: `Vorschlag ${remoteQuoteNumber} für ${localQuoteId} bestätigen`,
      })
      .click();

    await expect(dialog.getByText("Sicher zugeordnet")).toBeVisible();
    await expect(
      dialog.getByText("Manuell bestätigt", { exact: true }),
    ).toBeVisible();
    const persistedMappings = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      return store.quotePipelineMigrationMappings;
    });
    expect(persistedMappings).toEqual([
      expect.objectContaining({
        localQuoteId,
        remoteQuoteId,
        remoteQuoteNumber,
      }),
    ]);

    const rehearsalDownloadPromise = page.waitForEvent("download");
    await dialog
      .getByRole("button", { name: "Anonymisierte Abnahmedatei" })
      .click();
    const rehearsalDownload = await rehearsalDownloadPromise;
    expect(rehearsalDownload.suggestedFilename()).toMatch(
      /^angebotspipeline-abnahme-\d{4}-\d{2}-\d{2}\.json$/,
    );
    const rehearsalPath = await rehearsalDownload.path();
    expect(rehearsalPath).not.toBeNull();
    const rehearsalText = await readFile(rehearsalPath!, "utf8");
    const rehearsal = JSON.parse(rehearsalText);
    expect(rehearsal).toEqual(
      expect.objectContaining({
        schemaVersion: 1,
        kind: "bauplan-quote-pipeline-rehearsal",
        sourceRecordCount: 1,
      }),
    );
    expect(rehearsal.quotes[0]).toEqual(
      expect.objectContaining({
        localQuoteId: "LOCAL-0001",
        title: "Angebot 0001",
        customerId: "CUSTOMER-001",
        confirmedMapping: {
          remoteQuoteId: "REMOTE-0001",
          remoteQuoteNumber: "ANG-TEST-0001",
        },
      }),
    );
    for (const secret of [
      "Kopiertes LV Stahlbau",
      "Goldbeck Musterprojekt",
      localQuoteId,
      remoteQuoteId,
      remoteQuoteNumber,
      "125000",
      "2026-08-31",
      "Max Mustermann",
      "Entscheidung nach technischer Klärung",
    ]) {
      expect(rehearsalText).not.toContain(secret);
    }

    const downloadPromise = page.waitForEvent("download");
    await dialog
      .getByRole("button", { name: "Sichere Datensätze übertragen" })
      .click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(
      /^angebotspipeline-migration-\d{4}-\d{2}-\d{2}\.json$/,
    );

    await expect(dialog.getByText("1 Angebot(e) übertragen")).toBeVisible();
    expect(pipelinePatches).toHaveLength(1);
    expect(pipelinePatches[0]).toEqual(
      expect.objectContaining({
        expectedUpdatedAt: null,
        pipelineStatus: "OFFER_UNDER_REVIEW",
        winProbability: 60,
        responsibleEstimator: "Max Mustermann",
        capacity: {
          constructionHours: 0,
          workshopHours: 180,
          assemblyHours: 90,
        },
      }),
    );
    expect(previewRequests).toHaveLength(2);
    expect(
      (
        previewRequests[1].records as Array<{ identifiers: string[] }>
      )[0].identifiers,
    ).toContain(remoteQuoteId);

    await page.reload();
    await page
      .getByRole("button", { name: "Serverübernahme prüfen" })
      .click();
    dialog = page.getByRole("dialog", {
      name: "Lokale Pipeline sicher übernehmen",
    });
    await expect(dialog.getByText("Serverdaten vorhanden")).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Sichere Datensätze übertragen" }),
    ).toBeDisabled();
  });
});
