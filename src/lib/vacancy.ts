export function isCurrentlyVacant(status: string): boolean {
  return status.toLowerCase().startsWith("vacant");
}
