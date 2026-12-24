import { ogImageContentType, ogImageSize, renderOgImage } from "@/features/marketing/ogImage";

export const alt = "FreightSight : votre vraie marge à partir d'une facture";
export const size = ogImageSize;
export const contentType = ogImageContentType;

export default function Image() {
  return renderOgImage("Votre vraie marge, à partir d'une facture.", "Sans compte");
}
