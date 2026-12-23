import { ogImageContentType, ogImageSize, renderOgImage } from "@/features/marketing/ogImage";

export const alt = "FreightSight : calculateur de surestaries";
export const size = ogImageSize;
export const contentType = ogImageContentType;

export default function Image() {
  return renderOgImage("Ce que coûte un conteneur en retard au port.", "Calculateur de surestaries");
}
