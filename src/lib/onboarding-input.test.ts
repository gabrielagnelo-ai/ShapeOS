import { describe, expect, it } from "vitest";
import { parseOnboardingInput } from "./onboarding-input";

function form(changes: Record<string, string | undefined> = {}) {
  const data = new FormData();
  Object.entries({ name: "Teste", sex: "male", age: "30", height: "1,80", weight: "80,5", neckCm: "38", waistCm: "90", goal: "fat_loss", activityLevel: "moderate", experience: "beginner", mode: "guided", medicalConditions: "none", ...changes }).forEach(([name, value]) => { if (value !== undefined) data.set(name, value); });
  return data;
}
describe("onboarding input", () => {
  it("normalizes Brazilian measurements and supplies numeric defaults", () => {
    const result = parseOnboardingInput(form(), "Default");
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toMatchObject({ heightCm: 180, weightKg: 80.5, deficitKcal: 400, proteinPerKg: 2, fatPerKg: 0.8 });
  });
  it.each([{ age: "texto" }, { age: "-2" }, { age: "30.5" }, { weight: "0" }, { height: "900" }, { sex: "invalid" }, { goal: "invalid" }, { medicalConditions: "" }, { mode: "invalid" }, { waistCm: "20" }, { proteinPerKg: "4" }, { mode: "advanced", calorieDeficitKcal: "Infinity" }])("rejects invalid data before calculations: %j", (change) => {
    expect(parseOnboardingInput(form(change), "Default").success).toBe(false);
  });
  it("requires hip measurement only when applicable", () => {
    expect(parseOnboardingInput(form({ sex: "female" }), "Default").success).toBe(false);
    expect(parseOnboardingInput(form({ sex: "female", hipCm: "100" }), "Default").success).toBe(true);
  });
  it("accepts optional body-model circumferences and an optional hip for men", () => {
    const result = parseOnboardingInput(form({ hipCm: "98", chestCm: "102,5", armCm: "37", thighCm: "", calfCm: "38" }), "Default");
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toMatchObject({ hipCm: 98, chestCm: 102.5, armCm: 37, thighCm: undefined, calfCm: 38 });
    expect(parseOnboardingInput(form(), "Default").success).toBe(true);
  });
  it.each([{ chestCm: "10" }, { armCm: "texto" }, { thighCm: "500" }])("rejects implausible circumferences: %j", (change) => {
    expect(parseOnboardingInput(form(change), "Default").success).toBe(false);
  });
  it.each(["1", "730", "2000"])("keeps the typed deficit %s", (calorieDeficitKcal) => {
    const result = parseOnboardingInput(form({ mode: "advanced", calorieDeficitKcal }), "Default");
    expect(result.success && result.data.deficitKcal).toBe(Number(calorieDeficitKcal));
  });
  it.each(["", "0", "2001", "730,5", "abc"])("points at the deficit field for %j in advanced weight loss", (calorieDeficitKcal) => {
    const result = parseOnboardingInput(form({ mode: "advanced", calorieDeficitKcal }), "Default");
    expect(result.error?.issues[0]?.path).toEqual(["deficitKcal"]);
  });
  it.each(["maintenance", "muscle_gain"])("does not require the deficit for %s", (goal) => {
    expect(parseOnboardingInput(form({ mode: "advanced", goal, calorieDeficitKcal: "" }), "Default").success).toBe(true);
  });
  it.each(["730", "abc"])("ignores a leftover deficit %j in guided mode", (calorieDeficitKcal) => {
    const result = parseOnboardingInput(form({ calorieDeficitKcal }), "Default");
    expect(result.success && result.data.deficitKcal).toBe(400);
  });
  it("checks manual activity factor in advanced mode", () => {
    const invalid = parseOnboardingInput(form({ mode: "advanced", manualActivityFactor: "9", calorieDeficitKcal: "500" }), "Default");
    expect(invalid.error?.issues.map((issue) => issue.path)).toEqual([["manualActivityFactor"]]);
    expect(parseOnboardingInput(form({ mode: "advanced", manualActivityFactor: "1,45", calorieDeficitKcal: "500" }), "Default").success).toBe(true);
  });
});
