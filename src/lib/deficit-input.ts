import { MAX_CALORIE_DEFICIT_KCAL } from "./nutrition";

export const DEFICIT_ERROR = `Informe o déficit em kcal por dia: um número inteiro de 1 a ${MAX_CALORIE_DEFICIT_KCAL}.`;

/** The typed deficit as a whole number inside the safety ceiling, or null. Never adjusted. */
export function parseDeficitKcal(text: string) {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= 1 && value <= MAX_CALORIE_DEFICIT_KCAL ? value : null;
}

/** An empty field is only an error when the goal uses the deficit (weight loss). */
export function deficitError(text: string, required: boolean) {
  if (!text.trim()) return required ? DEFICIT_ERROR : null;
  return parseDeficitKcal(text) === null ? DEFICIT_ERROR : null;
}
