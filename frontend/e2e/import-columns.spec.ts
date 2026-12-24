import { expect, test } from "@playwright/test";
import { readsItself } from "../src/features/imports/columns";

const info = (required: string[], optional: string[]) => ({ fields: [...required.map((field) => ({ field, required: true })), ...optional.map((field) => ({ field, required: false }))], required_one_of: [] }) as never;
const prices = info(["sku"], ["duty_rate", "unit_volume_cbm", "sale_price"]);
const whole = { sku: "Code", duty_rate: "Taux DD (%)", unit_volume_cbm: "Volume (m3)", sale_price: "PV HT" };

test("a price list with a stock column nobody needs goes straight to its preview", () => {
  expect(readsItself(prices, { kind: "PRODUCTS", columns: [...Object.values(whole), "Stock"], mapping: whole })).toBe(true);
});

test("a file stops at its columns while the one nobody reads may be the one that is missing", () => {
  const rest: Record<string, string> = { ...whole };
  delete rest.unit_volume_cbm;
  expect(readsItself(prices, { kind: "PRODUCTS", columns: [...Object.values(rest), "Encombrement"], mapping: rest })).toBe(false);
});

test("a costs file stops for any column nobody reads: it may be money", () => {
  const mapping = { cost_date: "Date", amount: "Montant HT" };
  expect(readsItself(info(["cost_date", "amount"], []), { kind: "COSTS", columns: ["Date", "Montant HT", "Escompte"], mapping })).toBe(false);
  expect(readsItself(info(["cost_date", "amount"], []), { kind: "COSTS", columns: ["Date", "Montant HT"], mapping })).toBe(true);
});
