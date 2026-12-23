import { ogImageContentType, ogImageSize, renderOgImage } from "@/features/marketing/ogImage";

export const alt = "FreightSight : le vrai prix de revient de vos articles importés";
export const size = ogImageSize;
export const contentType = ogImageContentType;

export default function Image() {
  return renderOgImage(
    "Retrouvez la marge de vos articles importés.",
    "Pour les PME importatrices",
  );
}
