import type { LeaseOverlapItem } from "./types";

export const LEASE_OVERLAP_KEY_PREFIX = "lease-overlap:";

export function leaseOverlapItemKey(item: LeaseOverlapItem): string {
  return `${LEASE_OVERLAP_KEY_PREFIX}${item.property}|${item.unit}|${item.tenant}|${item.bill_id}|${item.commodity}|${item.service_start}|${item.service_end}`;
}

export function isLeaseOverlapKey(key: string): boolean {
  return key.startsWith(LEASE_OVERLAP_KEY_PREFIX);
}
