import type { Schemas } from "@/lib/api/client";
import { priceRows, type PriceRow } from "@/features/overview/rows";
import story from "./story.json";

/**
 * The quarter of a made-up importer, as the application answers it. The file is written, and held to
 * the engine, by `backend/tests/test_public_demo.py`: no figure of the demo is typed by hand.
 */
export type Tour = typeof story.tour;

export const tour: Tour = story.tour;
export const demoAudit = story.audit as unknown as Schemas["AuditReport"];
export const DEMO_COMPANY = "Terrasses du Ponant";

/** The application's first screen on that company: the same rows, in the same order, at the same prices. */
export const board: PriceRow[] = priceRows(story.tour.board as unknown as Schemas["SkuSummary"][], "EUR");
/** How many of each its last arrival brought. */
export const arrived: Record<string, number> = Object.fromEntries(story.tour.board.map((a) => [a.sku, Number(a.pricing.quantity)]));

const row = board.find((r) => r.sku === "CHA-ALU-ANT")!;
const [sale, bought, landed] = [Number(row.price), Number(row.bought), Number(row.cost)];
const planned = bought * Number(tour.assumed_coefficient);
/** The chair, priced on the usual coefficient, then on its real cost with the same margin kept. */
export const chair = { sale, bought, landed, planned, hoped: sale - planned, kept: sale - landed, fairPrice: Number(row.advised) };

/** What the quarter's invoices give back: the costs the prices forgot, and two charges to dispute. */
export const gains = {
  containers: demoAudit.completeness.containers,
  forgotten: demoAudit.headline.gap_vs_assumed!,
  outlier: tour.findings.find((f) => f.code === "OUTLIER_CHARGE")!.amount,
  duplicate: tour.findings.find((f) => f.code === "DUPLICATE_CHARGE")!.amount,
};
