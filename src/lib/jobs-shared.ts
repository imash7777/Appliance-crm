// Job constants used by both server and browser code
import type { JobStatus } from "@/db/schema";

export const TIME_WINDOWS: { label: string; start: string }[] = [
  { label: "8:00 AM - 10:00 AM", start: "08:00" },
  { label: "10:00 AM - 12:00 PM", start: "10:00" },
  { label: "12:00 PM - 2:00 PM", start: "12:00" },
  { label: "2:00 PM - 4:00 PM", start: "14:00" },
  { label: "4:00 PM - 6:00 PM", start: "16:00" },
  { label: "8:00 AM - 12:00 PM", start: "08:00" },
  { label: "12:00 PM - 5:00 PM", start: "12:00" },
  { label: "8:00 AM - 5:00 PM", start: "08:00" },
];

/** Statuses a technician may set on their own job (the office can set any) */
export const TECH_STATUSES: JobStatus[] = ["FOLLOW_UP", "PART_ORDERED", "PART_DELIVERED", "REPAIR_COMPLETED"];

/** Jobs that still need work (shown on the map) */
export const OPEN_STATUSES: JobStatus[] = ["NEW_ORDER", "ASSIGNED", "FOLLOW_UP", "PART_ORDERED", "PART_DELIVERED", "REPAIR_COMPLETED", "INVOICED"];

export const STATUS_DOT: Record<JobStatus, string> = {
  NEW_ORDER: "#f59e0b",
  ASSIGNED: "#3b82f6",
  FOLLOW_UP: "#64748b",
  PART_ORDERED: "#8b5cf6",
  PART_DELIVERED: "#a855f7",
  REPAIR_COMPLETED: "#14b8a6",
  INVOICED: "#06b6d4",
  COMPLETED: "#22c55e",
  REFUND: "#ec4899",
  CANCELLED: "#ef4444",
};
