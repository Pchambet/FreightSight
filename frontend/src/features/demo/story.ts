import type { Schemas } from "@/lib/api/client";
import story from "./story.json";

/**
 * The quarter of a made-up importer, as the application answers it. The file is written, and held to
 * the engine, by `backend/tests/test_public_demo.py`: no figure of the demo is typed by hand.
 */
export type Tour = typeof story.tour;

export const tour: Tour = story.tour;
export const demoAudit = story.audit as unknown as Schemas["AuditReport"];
export const DEMO_COMPANY = "Terrasses du Ponant";

const sale = Number(tour.chair.sale_price);
const bought = Number(tour.chair.unit_fob);
const landed = Number(tour.chair.unit_landed);
const planned = bought * Number(tour.assumed_coefficient);
const hoped = sale - planned;

/** The chair, priced on the usual coefficient, then on its real cost with the same margin kept. */
export const chair = { sale, bought, landed, planned, hoped, kept: sale - landed, fairPrice: landed + hoped };

/** What the quarter's invoices give back: the costs the prices forgot, and two charges to dispute. */
export const gains = {
  containers: demoAudit.completeness.containers,
  forgotten: demoAudit.headline.gap_vs_assumed!,
  outlier: tour.findings.find((f) => f.code === "OUTLIER_CHARGE")!.amount,
  duplicate: tour.findings.find((f) => f.code === "DUPLICATE_CHARGE")!.amount,
};
