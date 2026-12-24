"use client";

import Link, { useLinkStatus } from "next/link";
import { useState } from "react";

type Props = React.ComponentProps<typeof Link>;

/**
 * The application's link. A page is fetched as soon as the pointer, the focus or a finger is on its link,
 * so it is usually there when the click comes; until then the page one is on stays in place, instead of a
 * grey skeleton flashing by. `prefetch` fetches it as soon as the link is on screen.
 */
export default function AppLink({ prefetch, onMouseEnter, onMouseLeave, onFocus, onBlur, onTouchStart, children, ...props }: Props) {
  const [near, setNear] = useState(false);
  return (
    <Link
      {...props}
      prefetch={prefetch || near}
      onMouseEnter={(e) => { setNear(true); onMouseEnter?.(e); }}
      onMouseLeave={(e) => { setNear(false); onMouseLeave?.(e); }}
      onFocus={(e) => { setNear(true); onFocus?.(e); }}
      onBlur={(e) => { setNear(false); onBlur?.(e); }}
      onTouchStart={(e) => { setNear(true); onTouchStart?.(e); }}
    >
      {children}
      <Waiting />
    </Link>
  );
}

/** A thin bar at the top of the window, only when the page is not there within a moment. */
function Waiting() {
  const { pending } = useLinkStatus();
  return pending ? <span aria-hidden className="page-waiting pointer-events-none fixed inset-x-0 top-0 z-[80] h-0.5 bg-blue-500" /> : null;
}
