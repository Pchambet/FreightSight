import { BOX, CRANE, LOGO, NAME } from "@/lib/brand";

/** The mark and the name. `onDark` for the navy grounds: white, and a blue that still shows on them. */
export default function Logo({ onDark = false, className = "h-6" }: { onDark?: boolean; className?: string }) {
  return (
    <svg viewBox={`0 0 ${LOGO.width} ${LOGO.height}`} role="img" aria-label="FreightSight" className={`${className} w-auto shrink-0 ${onDark ? "fill-white" : "fill-navy-900"}`}>
      {/* Straight edges only: they fall on whole pixels at any size, instead of blurring. */}
      <g shapeRendering="crispEdges">
        <path d={CRANE} />
        <path d={BOX} className={onDark ? "fill-blue-400" : "fill-blue-600"} />
      </g>
      <path d={NAME} />
    </svg>
  );
}
