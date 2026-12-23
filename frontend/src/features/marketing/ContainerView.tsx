// A 40' container from the side, in units of its inner size: 12.03 m by 2.69 m, 50 units per metre.
const LENGTH = 602;
const HEIGHT = 135;
const MOST_TILES = 1500;

// --color-navy-900 and Tailwind's blue-600.
export const NAVY = "#0c1529";
export const BLUE = "#155dfc";

/** How many pieces one tile stands for: 1 while they can be told apart, then 10, 100… */
export function piecesPerTile(pieces: number) {
  let each = 1;
  while (pieces / each > MOST_TILES) each *= 10;
  return each;
}

/** The outline of every tile, as close to square as whole rows and columns allow. */
function tiles(pieces: number, filled: number) {
  const total = Math.ceil(pieces / piecesPerTile(pieces));
  const length = LENGTH * filled;
  const rows = Math.max(1, Math.round(HEIGHT / Math.sqrt((length * HEIGHT) / total)));
  const [w, h] = [length / Math.ceil(total / rows), HEIGHT / rows];
  const gap = Math.min(1.2, w * 0.16, h * 0.16);
  return Array.from({ length: total }, (_, i) => {
    const x = Math.floor(i / rows) * w + gap / 2;
    const y = HEIGHT - ((i % rows) + 1) * h + gap / 2;
    return `M${x.toFixed(2)} ${y.toFixed(2)}h${(w - gap).toFixed(2)}v${(h - gap).toFixed(2)}h-${(w - gap).toFixed(2)}z`;
  }).join("");
}

/** The box, filled with one tile per piece. `filled` is the share of its length taken. Coloured by attribute: the share images know no stylesheet. */
export default function ContainerView({ pieces, filled = 1, color, label, width = "100%" }: { pieces: number; filled?: number; color: string; label: string; width?: number | string }) {
  return (
    <svg viewBox={`-6 -6 ${LENGTH + 12} ${HEIGHT + 20}`} width={width} style={{ display: "block" }} role="img" aria-label={label}>
      <rect x={-4} y={-4} width={LENGTH + 8} height={HEIGHT + 8} rx={3} fill="#ffffff" stroke={NAVY} strokeWidth={4} />
      <path d={tiles(pieces, filled)} fill={color} />
      {[0, LENGTH - 26].map((x) => <rect key={x} x={x} y={HEIGHT + 6} width={26} height={7} fill={NAVY} />)}
    </svg>
  );
}
