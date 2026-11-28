export const landSearchUnits = [
  { value: "DHUR", label: "Dhur", squareMeters: 16.93157904 },
  { value: "KATTHA", label: "Kattha", squareMeters: 338.6315808 },
  { value: "BIGHA", label: "Bigha", squareMeters: 6772.631616 },
  { value: "AANA", label: "Aana", squareMeters: 31.79606544 },
  { value: "ROPANI", label: "Ropani", squareMeters: 508.73704704 },
  { value: "SQ_FT", label: "Square feet", squareMeters: 0.09290304 },
] as const;

export type LandSearchUnit = (typeof landSearchUnits)[number]["value"];
export type PriceSearchUnit = "NPR" | "LAKH" | "CRORE";

function positiveNumber(value: string) {
  if (!value.trim()) return undefined;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : undefined;
}

export function priceSearchNpr(value: string, unit: PriceSearchUnit) {
  const number = positiveNumber(value);
  if (number === undefined) return undefined;
  const npr = number * (unit === "CRORE" ? 10_000_000 : unit === "LAKH" ? 100_000 : 1);
  return Number.isSafeInteger(Math.round(npr)) ? Math.round(npr) : undefined;
}

export function landSearchSqM(value: string, unit: LandSearchUnit, bound: "min" | "max") {
  const number = positiveNumber(value);
  if (number === undefined) return undefined;
  const factor = landSearchUnits.find((item) => item.value === unit)?.squareMeters;
  if (!factor) return undefined;
  const squareMeters = number * factor;
  if (!Number.isFinite(squareMeters)) return undefined;
  // The API accepts six decimal places. Keep exact customary-unit boundaries inside the range.
  const scaled = squareMeters * 1_000_000;
  return (bound === "min" ? Math.floor(scaled + 1e-7) : Math.ceil(scaled - 1e-7)) / 1_000_000;
}

export function landSearchSqMm(value: string, unit: LandSearchUnit, bound: "min" | "max") {
  const squareMeters = landSearchSqM(value, unit, bound);
  return squareMeters === undefined ? undefined : Math.round(squareMeters * 1_000_000);
}
