import { placeBox, type Box, type Placement } from "../logic/position";

export function menuPlace(anchor: Box, size: Pick<Box, "width" | "height">, view: Box, placement: Placement, rtl: boolean) {
  const width = Math.max(1, Math.min(view.width - 16, Math.max(size.width, placement.matchWidth ? anchor.width : 0)));
  const placed = placeBox(anchor, { width, height: size.height }, view, placement, rtl);
  const maxHeight = Math.max(1, Math.min(view.height - 16, placed.maxHeight));
  const x = anchor.left + anchor.width / 2 < placed.left + width / 2 ? "left" : "right";
  const y = anchor.top + anchor.height / 2 < placed.top + Math.min(size.height, maxHeight) / 2 ? "top" : "bottom";
  return { ...placed, width, maxHeight, transformOrigin: x + " " + y };
}
