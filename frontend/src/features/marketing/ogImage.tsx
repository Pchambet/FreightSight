import { ImageResponse } from "next/og";
import { BOX, CRANE, LOGO, NAME } from "@/lib/brand";
import ContainerView, { BLUE, NAVY } from "./ContainerView";

/**
 * The 1200x630 card a shared link shows, in the home page's own terms: the blue ground and the container.
 * No font file and no picture to fetch: satori's bundled face keeps it dependency-free. Next reuses it for
 * the Twitter card when a page sets openGraph but no twitter.images.
 * The headline has room for two lines, about 55 characters.
 */
export const ogImageSize = { width: 1200, height: 630 };
export const ogImageContentType = "image/png";

export function renderOgImage(headline: string, topic: string) {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "52px 60px", backgroundColor: BLUE, color: "#ffffff" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 32 }}>
          <svg viewBox={`0 0 ${LOGO.width} ${LOGO.height}`} width={LOGO.width * 1.5} height={LOGO.height * 1.5}>
            <path d={CRANE} fill="#ffffff" /><path d={BOX} fill={NAVY} /><path d={NAME} fill="#ffffff" />
          </svg>
          <span>{topic}</span>
        </div>
        <div style={{ display: "flex", fontSize: 78, lineHeight: 1.04, letterSpacing: -3, maxWidth: 1040 }}>{headline}</div>
        <div style={{ display: "flex" }}><ContainerView pieces={520} color={NAVY} label="" width={1080} /></div>
      </div>
    ),
    { ...ogImageSize },
  );
}
