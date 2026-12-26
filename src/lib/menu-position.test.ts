import { describe, expect, it } from "vitest";
import { MENU_MAX_HEIGHT, placeMenu } from "./menu-position";

const bounds = { top: 0, bottom: 800, left: 0, right: 390 };
const anchor = { top: 100, bottom: 170, left: 20, width: 350 };

describe("placeMenu", () => {
  it("opens below with the full height when there is room", () => {
    expect(placeMenu(anchor, bounds, 600)).toEqual({ up: false, top: 178, left: 20, width: 350, maxHeight: MENU_MAX_HEIGHT });
  });
  it("opens above near the end of the screen", () => {
    expect(placeMenu({ ...anchor, top: 680, bottom: 750 }, bounds, 600)).toMatchObject({ up: true, top: 672 - MENU_MAX_HEIGHT, maxHeight: MENU_MAX_HEIGHT });
  });
  it("stays glued to the field when a short list opens above", () => {
    expect(placeMenu({ ...anchor, top: 740, bottom: 790 }, bounds, 60)).toMatchObject({ up: true, top: 672, maxHeight: MENU_MAX_HEIGHT });
  });
  it("stays below when a short list still fits there", () => {
    expect(placeMenu({ ...anchor, top: 600, bottom: 660 }, bounds, 60)).toMatchObject({ up: false, top: 668 });
  });
  it("limits the height to the larger side", () => {
    expect(placeMenu({ ...anchor, top: 120, bottom: 190 }, { ...bounds, bottom: 360 }, 600)).toMatchObject({ up: false, maxHeight: 154 });
  });
  it("keeps the list inside the sides", () => {
    expect(placeMenu({ ...anchor, left: 200 }, bounds, 100)).toMatchObject({ left: 32, width: 350 });
    expect(placeMenu({ ...anchor, left: -30, width: 600 }, bounds, 100)).toMatchObject({ left: 8, width: 374 });
  });
});
