import type { Material } from "@enzi/domain";
import { STYLE_SIZES, type Style } from "@enzi/domain/product/style";

/** The sizes a garment can come in, or the reason it cannot go into stock (not linked, or not in the style catalogue). */
export function garmentSizes(mat: Pick<Material, "name" | "styleCode" | "colourCode"> | undefined, styles: readonly Style[] | undefined): { sizes: (typeof STYLE_SIZES)[number][]; problem?: string } {
  if (!mat?.styleCode || !mat.colourCode) return { sizes: [], problem: `${mat?.name ?? "This garment"} is not linked to a style and colour, so its pieces cannot go into stock.` };
  if (!styles) return { sizes: [] };
  const style = styles.find((x) => x.code === mat.styleCode);
  if (!style || !style.colours.some((c) => c.code === mat.colourCode))
    return { sizes: [], problem: `${mat.name} points to a style or colour that is not in the catalogue, so its pieces cannot go into stock. Fix the material first.` };
  return { sizes: STYLE_SIZES.filter((z) => style.sizes.includes(z)) };
}
