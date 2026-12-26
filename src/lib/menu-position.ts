type Box = { top: number; bottom: number; left: number };

export type MenuAnchor = Box & { width: number };
export type MenuBounds = Box & { right: number };

const GAP = 8;
const EDGE = 8;
export const MENU_MAX_HEIGHT = 288;

/**
 * Where a floating list goes, in viewport coordinates: under the anchor, or above it when
 * the list does not fit below and there is more room above; never outside the bounds.
 */
export function placeMenu(anchor: MenuAnchor, bounds: MenuBounds, contentHeight: number) {
  const below = bounds.bottom - EDGE - (anchor.bottom + GAP);
  const above = anchor.top - GAP - (bounds.top + EDGE);
  const wanted = Math.min(contentHeight, MENU_MAX_HEIGHT);
  const up = below < wanted && above > below;
  const maxHeight = Math.max(0, Math.min(MENU_MAX_HEIGHT, up ? above : below));
  const { left, width } = placeMenuAcross(anchor, bounds);
  return { up, left, width, maxHeight, top: up ? anchor.top - GAP - Math.min(wanted, maxHeight) : anchor.bottom + GAP };
}

/** The horizontal half, needed first: the list's height depends on its width. */
export function placeMenuAcross(anchor: MenuAnchor, bounds: MenuBounds) {
  const width = Math.min(anchor.width, bounds.right - bounds.left - EDGE * 2);
  const left = Math.min(Math.max(anchor.left, bounds.left + EDGE), bounds.right - EDGE - width);
  return { left, width };
}
