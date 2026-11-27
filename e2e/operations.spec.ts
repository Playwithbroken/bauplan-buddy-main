import { expect, test } from "@playwright/test";
import { writeFile } from "node:fs/promises";

test.describe("Integrated procurement and delivery workflow", () => {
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
    await expect(page).toHaveURL(/#\/dashboard/);
    await page.goto("/#/operations");
  });

  test("creates, approves and receives a project purchase order", async ({
    page,
  }) => {
    await page.goto("/#/projects");
    await page.getByRole("button", { name: "Metallbauplan anlegen" }).click();
    await expect(page.getByText("Metallbauplan wurde lokal angelegt.")).toBeVisible();
    await page.goto("/#/operations");
    await expect(page.getByLabel("Projektphase")).toBeVisible();
    await page.getByLabel("Lieferant").fill("E2E Stahlhandel");
    await page.getByLabel("Position").first().fill("HEA 200 Stahlträger");
    await page.getByLabel("Menge").first().fill("10");
    await page.getByLabel("Einheit").first().fill("m");
    await page.getByLabel("Einzelpreis netto").fill("125.50");
    await page.getByRole("button", { name: "Bestellung anlegen" }).click();

    await expect(page.getByText(/BE-\d{4}-0001 · E2E Stahlhandel/)).toBeVisible();
    await page.getByRole("button", { name: "Freigabe anfordern" }).click();
    await page.getByRole("button", { name: "Freigeben" }).click();
    await page.getByRole("button", { name: "Als bestellt markieren" }).click();
    await page.getByRole("button", { name: "Wareneingang buchen" }).click();
    const receiptDialog = page.getByRole("dialog");
    await receiptDialog.getByLabel("Lieferantenschein").fill("LIEF-4711");
    await receiptDialog.getByRole("button", { name: "Wareneingang buchen" }).click();
    await expect(page.getByText("Vollständig geliefert")).toBeVisible();
    await expect(page.getByRole("table", { name: "Preiswissen aus Wareneingängen" })).toContainText("125,50");

    const saved = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}"),
    );
    expect(saved.purchaseOrders[0].status).toBe("received");
    expect(saved.purchaseOrders[0].lines[0].receivedQuantity).toBe(10);
    expect(saved.projectDirectCostEntries).toEqual(expect.arrayContaining([
      expect.objectContaining({
        netAmount: 1255,
        supplier: "E2E Stahlhandel",
        reference: `${saved.purchaseOrders[0].number}/${saved.goodsReceipts[0].number}`,
      }),
    ]));

    await page.goto("/#/projects");
    await page.getByRole("tab", { name: "Plan/Ist" }).click();
    const forecast = page.getByLabel("Projekt-Kostenprognose aus Beschaffung");
    await expect(forecast).toContainText("1.255,00");
    await expect(forecast).toContainText("0,00");

    await page.goto("/#/operations");
    await page.getByRole("tab", { name: "Eingangsrechnungen" }).click();
    await page.getByLabel("Bestellung für Lieferantenrechnung").selectOption(saved.purchaseOrders[0].id);
    await page.getByLabel("Rechnungsnummer").fill("ER-4711");
    await page.getByLabel("Rechnungsmenge").fill("10");
    await page.getByLabel("Einzelpreis netto").last().fill("125.50");
    await page.getByRole("button", { name: "Prüfung anlegen" }).click();
    await expect(page.getByText("Abgleich stimmt", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Rechnung freigeben" }).click();
    await page.getByRole("button", { name: "Als bezahlt markieren" }).click();
    await expect(page.getByText("Bezahlt", { exact: true })).toBeVisible();
    const paidStore = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}"),
    );
    expect(paidStore.goodsReceipts[0]).toMatchObject({
      supplierDeliveryNoteNumber: "LIEF-4711",
      purchaseOrderId: saved.purchaseOrders[0].id,
    });
    expect(paidStore.supplierInvoices[0]).toMatchObject({
      number: "ER-4711",
      status: "paid",
    });

    await page.getByLabel("Rechnungsnummer").fill("ER-4712");
    await page.getByLabel("Rechnungsmenge").fill("1");
    await page.getByLabel("Einzelpreis netto").last().fill("125.50");
    await page.getByRole("button", { name: "Prüfung anlegen" }).click();
    await expect(page.getByText("Zahlung gesperrt", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Rechnung freigeben" })).toBeDisabled();
  });

  test("creates and accepts an outgoing project delivery note", async ({
    page,
  }, testInfo) => {
    await page.getByRole("tab", { name: "Lieferscheine" }).click();
    await page.getByLabel("Artikelnummer").fill("B-3025-078");
    await page.getByLabel("Position").fill("Geländer Bauteil A");
    await page.getByLabel("Bestellmenge").fill("5");
    await page.getByLabel("Aktuelle Liefermenge").fill("2");
    await page.getByLabel("Einheit").fill("St");
    await page.getByLabel("Einzelpreis netto (optional)").fill("47");
    await page.getByLabel("Empfänger").fill("Bauleitung Kunde");
    await page.getByRole("button", { name: "Lieferschein anlegen" }).click();

    await expect(page.getByText(/LS-\d{4}-0001 ·/)).toBeVisible();
    await page.getByRole("button", { name: "Freigeben" }).click();
    await page.getByRole("button", { name: "Als geliefert markieren" }).click();
    await page.getByRole("button", { name: "Annahme bestätigen" }).click();
    const acceptanceDialog = page.getByRole("dialog", { name: "Lieferschein annehmen" });
    await acceptanceDialog.getByLabel("Tatsächlicher Empfänger").fill("Erika Bauleitung");
    const signature = acceptanceDialog.locator("canvas");
    const box = await signature.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + 25, box!.y + 80);
    await page.mouse.down();
    await page.mouse.move(box!.x + 95, box!.y + 35, { steps: 8 });
    await page.mouse.move(box!.x + 170, box!.y + 90, { steps: 8 });
    await page.mouse.up();
    await acceptanceDialog.getByRole("button", { name: "Verbindlich annehmen" }).click();
    await expect(page.getByText("Angenommen", { exact: true })).toBeVisible();
    await page.getByLabel("Preise im Ausdruck").check();

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "PDF" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(
      /^bauplan-buddy-lieferschein-LS-\d{4}-0001\.pdf$/,
    );
    await download.saveAs(testInfo.outputPath("muster-lieferschein.pdf"));

    const saved = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_store") || "{}"),
    );
    expect(saved.deliveryNotes[0].status).toBe("accepted");
    expect(saved.deliveryNotes[0].acceptedBy).toBeTruthy();
    expect(saved.deliveryNotes[0].acceptanceRecipient).toBe("Erika Bauleitung");
    expect(saved.deliveryNotes[0].acceptanceSignatureDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(saved.deliveryNotes[0].acceptanceSignatureSha256).toMatch(/^[a-f0-9]{64}$/);
    await writeFile(
      testInfo.outputPath("mobile-unterschrift.png"),
      Buffer.from(saved.deliveryNotes[0].acceptanceSignatureDataUrl.split(",")[1], "base64"),
    );
  });
});
