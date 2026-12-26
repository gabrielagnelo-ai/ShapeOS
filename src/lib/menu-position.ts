type Box = { top: number; bottom: number; left: number };

export type MenuAnchor = Box & { width: number };
export type MenuBounds = Box & { right: number };

const GAP = 8;
const EDGE = 8;
export const MENU_MAX_HEIGHT = 288;
/** One option with the list's padding; with less than this the list is not usable. */
const MIN_HEIGHT = 72;

/**
 * Where a floating list goes, in viewport coordinates: under the anchor, or above it when
 * the list does not fit below and there is more room above; never outside the bounds.
 * Hidden when the anchor is out of them or neither side has room for one option.
 */
export function placeMenu(anchor: MenuAnchor, bounds: MenuBounds, contentHeight: number) {
  const below = bounds.bottom - EDGE - (anchor.bottom + GAP);
  const above = anchor.top - GAP - (bounds.top + EDGE);
  const wanted = Math.min(contentHeight, MENU_MAX_HEIGHT);
  const up = below < wanted && above > below;
  const maxHeight = Math.max(0, Math.min(MENU_MAX_HEIGHT, up ? above : below));
  const { left, width } = placeMenuAcross(anchor, bounds);
  const height = Math.min(wanted, maxHeight);
  const top = up ? anchor.top - GAP - height : anchor.bottom + GAP;
  return {
    up,
    left,
    width,
    maxHeight,
    top: Math.max(bounds.top, Math.min(top, bounds.bottom - height)),
    hidden: anchor.bottom < bounds.top || anchor.top > bounds.bottom || maxHeight < Math.min(wanted, MIN_HEIGHT),
  };
}

/** The horizontal half, needed first: the list's height depends on its width. */
export function placeMenuAcross(anchor: MenuAnchor, bounds: MenuBounds) {
  const width = Math.min(anchor.width, bounds.right - bounds.left - EDGE * 2);
  const left = Math.min(Math.max(anchor.left, bounds.left + EDGE), bounds.right - EDGE - width);
  return { left, width };
}
