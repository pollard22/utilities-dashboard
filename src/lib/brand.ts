export const BRAND = {
  blue: "#0074A4",
  blueAlt: "#0074A0",
  blueDeep: "#005A7E",
  charcoal: "#5C5C5C",
  ink: "#1C252C",
  ice: "#F4F8F8",
  tint: "#E4F0F4",
  border: "#D8E8F0",
  card: "#FFFFFF",
  common: "#0074A4",
  vacant: "#C47B2B",
  high: "#C2413A",
  medium: "#C47B2B",
  healthy: "#0F766E",
  info: "#0074A4",
} as const;

export const CHART = {
  common: BRAND.common,
  vacant: BRAND.vacant,
  grid: BRAND.border,
  gross: BRAND.ink,
  billed: BRAND.healthy,
  collected: BRAND.blue,
  rolling: BRAND.vacant,
} as const;
