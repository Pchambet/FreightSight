/** One article alone in a container. Amounts in euros. */
export type Shipment = { price: number; pieces: number; freight: number; otherFees: number; dutyPct: number };

/**
 * The engine's arithmetic for the simplest case. Duty is due on the customs value, the goods plus the sea
 * freight. The browser tests hold it to the coefficients the engine gives for the demo's containers.
 */
export function landedCost({ price, pieces, freight, otherFees, dutyPct }: Shipment) {
  const duty = (dutyPct / 100) * (price * pieces + freight);
  const fees = freight + otherFees + duty;
  const unit = price + fees / pieces;
  return { fees, unit, coefficient: unit / price };
}
