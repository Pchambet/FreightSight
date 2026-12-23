import { ogImageContentType, ogImageSize, renderOgImage } from "@/features/marketing/ogImage";

export const alt = "FreightSight : la démo en deux minutes";
export const size = ogImageSize;
export const contentType = ogImageContentType;

export default function Image() {
  return renderOgImage("Cette chaise importée se vend 39 €. Combien gagnez-vous vraiment dessus ?", "Démo, 2 minutes, sans compte");
}
