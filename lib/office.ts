// Server-only: the practice's street address. It never appears on the public
// pages or in the browser's code; it goes only to clients who have booked a
// massage (their confirmation screen, email, and calendar invite). Set
// OFFICE_ADDRESS in the environment to change it.
import type { Service } from "./site";

const OFFICE_ADDRESS =
  process.env.OFFICE_ADDRESS || "291 Bostwick Farm Road, Shelburne, VT";

/** Where a session happens: the office address, or by phone for consults. */
export function serviceLocation(service: Pick<Service, "category">): string {
  return service.category === "phone" ? "By phone" : OFFICE_ADDRESS;
}
