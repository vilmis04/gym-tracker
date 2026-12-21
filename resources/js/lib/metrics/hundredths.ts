/** "62.50" → 6250: weights are compared in hundredths of a kilogram. */
export const toHundredths = (weightKg: string): number =>
  Math.round(Number(weightKg) * 100);

/** 6250 → "62.50", as the server writes weights. */
export const fromHundredths = (hundredths: number): string =>
  (hundredths / 100).toFixed(2);
