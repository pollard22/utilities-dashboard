import type { BmmRecoveryUnified, UtilitiesData } from "./types";

export function unifiedBmmRecovery(data: UtilitiesData): BmmRecoveryUnified | null {
  return data.kpis.bmm_recovery ?? data.submetered_bmm.summary.unified ?? null;
}
