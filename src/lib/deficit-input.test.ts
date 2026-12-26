import { describe, expect, it } from "vitest";
import { DEFICIT_ERROR, deficitError, parseDeficitKcal } from "./deficit-input";

describe("deficit input", () => {
  it.each([["1", 1], ["730", 730], [" 750 ", 750], ["2000", 2000]])("keeps %j as typed", (text, value) => {
    expect(parseDeficitKcal(text)).toBe(value);
    expect(deficitError(text, true)).toBeNull();
  });
  it.each(["0", "2001", "-100", "730,5", "730.5", "1e3", "abc", "Infinity"])("rejects %j instead of replacing it", (text) => {
    expect(parseDeficitKcal(text)).toBeNull();
    expect(deficitError(text, false)).toBe(DEFICIT_ERROR);
  });
  it("accepts an empty field only when the goal does not use it", () => {
    expect(deficitError("", true)).toBe(DEFICIT_ERROR);
    expect(deficitError("  ", false)).toBeNull();
  });
});
