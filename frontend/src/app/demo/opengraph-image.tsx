import { ogImageContentType, ogImageSize, renderOgImage } from "@/features/marketing/ogImage";

export const alt = "FreightSight : la démo en deux minutes";
export const size = ogImageSize;
export const contentType = ogImageContentType;

export default function Image() {
  return renderOgImage("Cette chaise se vend 39 €. Que gagnez-vous dessus ?", "Démo, 2 minutes, sans compte");
}
