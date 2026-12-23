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
