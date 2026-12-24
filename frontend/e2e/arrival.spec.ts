import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { badCells, blankGood, byHand, emptyDraft, fromReading, isAmbiguous, isAmong, isUncounted, paste, request, toAmount, toDecimal, type Preview } from "../src/features/arrival/model";
import { spreadsheet } from "../src/features/arrival/spreadsheet";
import { priceRows } from "../src/features/overview/rows";
import recorded from "../src/features/arrival/example-answer.json";

const PDF = "public/exemple-facture-transitaire.pdf";
const ROWS = "Référence\tQté\tPA\tPV\tm3\nChaise empilable alu\t260\t21,00\t39,00\t28,6\nTable teck 180x90\t90\t185\t549\t28,8\n";

test("an example shows the margin at once, then gives the screen back", async ({ page }) => {
  await page.goto("/essayer");
  await page.getByRole("button", { name: "Essayer avec un exemple" }).click();
  const result = page.getByTestId("arrival-result");
  await expect(result).toContainText(/2\s637\s€/);
  await expect(result).toContainText(/7,86\s€de marge, au lieu de 15,48\s€/);
  await expect(page.getByText("Total de la facture retrouvé")).toBeVisible();
  // Nobody keeps an example: the next step is one's own invoice, on an empty screen.
  await expect(page.getByRole("button", { name: "Garder ce calcul" })).toHaveCount(0);
  await page.getByRole("button", { name: "Essayer avec ma facture" }).click();
  await expect(page.getByRole("button", { name: "Choisir un PDF" })).toBeVisible();
});

test("one's own invoice and a block pasted from Excel, taken away or kept", async ({ page }) => {
  await page.goto("/essayer");
  await expect(page.getByRole("button", { name: "Choisir un PDF" })).toBeEnabled();
  await page.waitForLoadState("networkidle");
  await page.locator('input[type="file"]').setInputFiles(PDF);
  await expect(page.getByText("Un article, une quantité et un prix d'achat suffisent")).toBeHidden();
  const article = page.getByLabel("Article", { exact: true }).first();
  await article.focus();
  await article.evaluate((field, text) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text", text);
    field.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  }, ROWS);
  const result = page.getByTestId("arrival-result");
  await expect(result).toContainText(/31,14\s€/); // no usual coefficient given: the margin of the box leads
  await expect(result).toContainText("de marge sur ce conteneur");
  await page.getByLabel("Votre coefficient habituel").fill("1,12");
  await expect(result).toContainText(/2\s637\s€/);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Télécharger pour Excel" }).click();
  const file = readFileSync(await (await download).path(), "utf8");
  expect(file).toContain("Chaise empilable alu;260;21,0000;");

  await page.getByRole("button", { name: "Garder ce calcul" }).click();
  await expect(page).toHaveURL(/\/sign-up\?redirect_url=%2Fstart$/);
});

test("a scan is said to be one, and its charges can be typed", async ({ page }) => {
  await page.goto("/essayer");
  await page.waitForLoadState("networkidle");
  await page.locator('input[type="file"]').setInputFiles({ name: "scan.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a pdf") });
  await expect(page.getByRole("alert").filter({ hasText: "est un scan" })).toBeVisible();
  await page.getByLabel("Montant, Fret maritime").fill("3 000,50");
  await expect(page.getByText(/3\s000,50\s€/).first()).toBeVisible();
});

test("figures are read as people write them", () => {
  for (const [typed, read] of [["1 234,56", "1234.56"], ["1.234,56", "1234.56"], ["1,234.56", "1234.56"], ["21", "21"], ["28,6", "28.6"], ["28,", "28"], ["3 780,00 €", "3780.00"], ["abc", null], ["", null], ["1,2,3", null], ["-5", null]] as const) expect(toDecimal(typed), typed).toBe(read);
  expect(toDecimal("1.200", { thousands: true })).toBe("1200");
  expect(toDecimal("1,200", { thousands: true })).toBe("1200");
  expect(toDecimal("1,234,567")).toBe("1234567");
  // A charge is in cents: three digits after the comma are thousands. A price is asked again instead.
  expect([toAmount("3,915"), toAmount("-3.915"), toAmount("0,125"), toAmount("3 915,20")]).toEqual(["3915", "-3915", "0.125", "3915.20"]);
  expect(["1,250", "1.250", "0,125", "1,25", "1,2500", "1250"].filter(isAmbiguous)).toEqual(["1,250", "1.250"]);
  expect(badCells(blankGood({ quantity: "1", unit_price: "1,250", sale_price: "2.500", volume_m3: "28,650" }))).toEqual(["unit_price", "sale_price"]);
  expect(toDecimal("−45,00", { signed: true })).toBe("-45.00");
});

test("a pasted block leaves its heading out and adds the rows it needs", () => {
  const goods = paste([blankGood()], 0, "label", ROWS);
  expect(goods.map((g) => [g.label, g.quantity, g.volume_m3])).toEqual([["Chaise empilable alu", "260", "28,6"], ["Table teck 180x90", "90", "28,8"]]);
  // From another cell, the block starts there and what was before it stays.
  const moved = paste([blankGood({ label: "Chaise" })], 0, "quantity", "10\t5,5");
  expect(moved[0]).toMatchObject({ label: "Chaise", quantity: "10", unit_price: "5,5" });
  expect(badCells(blankGood({ label: "Chaise", quantity: "0", unit_price: "x", sale_price: "-1" }))).toEqual(["quantity", "unit_price", "sale_price"]);
});

test("nothing is asked for until it can be calculated, and a missed charge is measured", () => {
  const reading = recorded.reading as never;
  const file = new File(["%PDF-"], "f.pdf");
  const invoice = fromReading(reading, file);
  expect(invoice.expected).toBe(529000);
  expect(fromReading({ ...(reading as object), checked: false, difference: "-100.00" } as never, file).expected).toBe(539000);
  expect(fromReading({ ...(reading as object), checked: false, difference: null } as never, file).expected).toBeNull();

  const unnamed = (n: number) => `Article ${n}`;
  const draft = { ...emptyDraft(), invoices: [invoice] };
  expect(request(draft, unnamed)).toBeNull();
  const asked = request({ ...draft, goods: [blankGood({ quantity: "1.200", unit_price: "2,5" })], coefficient: "9999" }, unnamed);
  expect(asked).toMatchObject({ assumed_coefficient: null, goods: [{ label: "Article 1", quantity: "1200", unit_price: "2.5", sale_price: null, volume_m3: null }] });
  expect(asked!.invoices[0].invoice_date).toBe(invoice.date);
  expect(request({ ...draft, invoices: [{ ...invoice, date: "0020-01-01" }], goods: [blankGood({ quantity: "1", unit_price: "1" })] }, unnamed)!.invoices[0].invoice_date).toBeNull();
  expect(request({ ...draft, invoices: [byHand()], goods: [blankGood({ quantity: "1", unit_price: "1" })] }, unnamed)).toBeNull();
});

test("an invoice is counted once, and one nobody typed is said not to be counted", () => {
  const file = (name: string) => new File(["%PDF-"], name);
  const invoice = fromReading(recorded.reading as never, file("a.pdf"));
  expect(isAmong([invoice], fromReading(recorded.reading as never, file("a (1).pdf")))).toBe(true);
  expect(isAmong([invoice], fromReading({ ...recorded.reading, invoice_number: "AUTRE-1" } as never, file("b.pdf")))).toBe(false);
  expect(isAmong([invoice, byHand()], byHand(file("scan.pdf")))).toBe(false);
  expect(isAmong([byHand(file("scan.pdf"))], byHand(file("scan.pdf")))).toBe(true);
  const scan = byHand(file("scan.pdf"));
  expect([isUncounted(scan), isUncounted(byHand()), isUncounted(invoice)]).toEqual([true, false, false]);
  expect(isUncounted({ ...scan, charges: [{ ...scan.charges[0], amount: "120" }] })).toBe(false);
});

test("a name never becomes a formula in the exported file", async () => {
  const good = { ...recorded.preview.goods[0], unit_margin: "-4.5000" };
  const labels = ['-1+HYPERLINK("http://example.com")', "=1+1", "-12,5", "Chaise"];
  const file = await spreadsheet({ ...recorded.preview, goods: labels.map((label) => ({ ...good, label })) } as Preview, "fr", ["Article"]).text();
  const rows = file.split("\r\n").slice(1);
  expect(rows.map((row) => row.slice(0, 4))).toEqual(["\"'-1", "'=1+", "-12,", "Chai"]);
  expect(rows[0]).toContain(";-4,5000;");
});

test("a second copy, a file too many or a failed one is named, and stays named", async ({ page }) => {
  await page.goto("/essayer");
  await page.waitForLoadState("networkidle");
  const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: readFileSync(PDF) });
  await page.locator('input[type="file"]').setInputFiles([pdf("facture.pdf"), pdf("facture (1).pdf"), { name: "scan.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a pdf") }]);
  const left = page.getByRole("alert").filter({ hasText: "facture (1).pdf : Cette facture est déjà comptée." });
  await expect(left).toContainText("scan.pdf : Cette facture est un scan");
  await expect(page.getByText("Pas encore comptée : saisissez ses frais.")).toBeVisible();
  // The figures arrive, and do not take the warning away.
  await page.getByLabel("Quantité").first().fill("260");
  await page.getByLabel("Prix d'achat").first().fill("21");
  await expect(page.getByTestId("arrival-result")).toContainText(/31,14\s€/);
  await expect(left).toBeVisible();
  await page.getByRole("button", { name: "Fermer" }).click();
  await expect(left).toHaveCount(0);
  // Taking the uncounted scan away changes no figure, and loses none.
  await page.getByRole("button", { name: "Retirer scan.pdf" }).click();
  await expect(page.getByText("Pas encore comptée")).toHaveCount(0);
  await expect(page.getByTestId("arrival-result")).toContainText(/31,14\s€/);
});

test("one's own invoice takes the example's place", async ({ page }) => {
  await page.goto("/essayer");
  await page.getByRole("button", { name: "Essayer avec un exemple" }).click();
  await expect(page.getByTestId("arrival-result")).toContainText(/2\s637\s€/);
  await page.locator('input[type="file"]').setInputFiles(PDF);
  await expect(page.getByText("Total de la facture retrouvé")).toHaveCount(1);
  await expect(page.getByLabel("Article", { exact: true }).first()).toHaveValue("");
  await expect(page.getByRole("button", { name: "Essayer avec ma facture" })).toHaveCount(0);
});

const sku = (over: object) => ({ sku: "A", description: "Chaise", unit_fob: "20.0000", containers_held: 0, fob_missing: null, sale_price: "39.0000", sale_currency: "EUR", pricing: { cost: "30.0000", bought: "20.0000", estimated: false, margin_unit: "9.0000", margin_pct: "23.1", advised_price: "45.00", advised_margin_unit: "15.0000", advised_margin_pct: "33.3", to_recover: "600.00" }, ...over }) as never;

test("the home page puts first what a click brings back, then the thin margins, then what has no price", () => {
  const settled = { cost: "30.0000", bought: "20.0000", estimated: true, margin_unit: "3.0000", margin_pct: "9.0", advised_price: null, advised_margin_unit: null, advised_margin_pct: null, to_recover: "0.00" };
  const rows = priceRows([sku({ sku: "none", sale_price: null, pricing: { ...settled, margin_unit: null, margin_pct: null } }), sku({ sku: "thin", pricing: settled }), sku({ sku: "gain" }), sku({ sku: "usd", sale_currency: "USD", pricing: { ...settled, margin_unit: null, margin_pct: null } }), sku({ sku: "wait", pricing: null }), sku({ sku: "rate", pricing: null, fob_missing: "FX_RATE_MISSING" }), sku({ sku: "held", pricing: null, containers_held: 1 })], "EUR");
  expect(rows.slice(0, 2).map((r) => r.sku)).toEqual(["gain", "thin"]);
  const by = Object.fromEntries(rows.map((r) => [r.sku, r]));
  expect(by.gain).toMatchObject({ advised: "45.00", toRecover: "600.00", foreign: null, waiting: null, meant: { price: null, cost: null } });
  expect([by.none.price, by.usd.foreign, by.thin.estimated]).toEqual([null, "USD", true]);
  // Without a real cost nothing is made up: the row says what it waits for.
  expect([by.wait.cost, by.wait.waiting, by.rate.waiting, by.held.waiting]).toEqual([null, "charges", "rate", "held"]);
});

test("leaving the example leaves its coefficient too", async ({ page }) => {
  await page.goto("/essayer");
  await page.getByRole("button", { name: "Essayer avec un exemple" }).click();
  const coefficient = page.getByLabel("Votre coefficient habituel");
  await expect(coefficient).toHaveValue("1,12");
  await page.getByLabel("Article", { exact: true }).first().fill("Mon article");
  await page.locator('input[type="file"]').setInputFiles("public/exemple-facture-transitaire.pdf");
  await expect(page.getByLabel("Article", { exact: true }).first()).toHaveValue("Mon article");
  await expect(coefficient).toHaveValue("");
});

test("the example's answer stays on screen while a changed figure is computed", async ({ page }) => {
  await page.goto("/essayer");
  await page.route("**/essayer", (route) => (route.request().method() === "POST" ? new Promise((r) => setTimeout(r, 700)).then(() => route.continue()) : route.continue()));
  await page.getByRole("button", { name: "Essayer avec un exemple" }).click();
  const coefficient = page.getByLabel("Votre coefficient habituel");
  await coefficient.fill("");
  await coefficient.pressSequentially("1,15", { delay: 40 });
  await expect(coefficient).toHaveValue("1,15"); // the field was taken away after the first key
  await expect(page.getByTestId("arrival-result")).toContainText(/31,14\s€/);
});
