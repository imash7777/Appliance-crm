import type { JobStatus } from "@/db/schema";

export const money = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

export const jobNo = (n: number) => `JOB-${String(n).padStart(5, "0")}`;

export const STATUS_LABEL: Record<JobStatus, string> = {
  NEW_ORDER: "New Order",
  ASSIGNED: "Assigned",
  FOLLOW_UP: "Follow-up",
  PART_ORDERED: "Part Ordered",
  PART_DELIVERED: "Part Delivered",
  REPAIR_COMPLETED: "Repair Completed",
  INVOICED: "Invoiced",
  COMPLETED: "Completed",
  REFUND: "Refund",
  CANCELLED: "Cancelled",
};

// Same colors as the map legend in the spec
export const STATUS_COLOR: Record<JobStatus, string> = {
  NEW_ORDER: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300",
  ASSIGNED: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
  FOLLOW_UP: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  PART_ORDERED: "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300",
  PART_DELIVERED: "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300",
  REPAIR_COMPLETED: "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300",
  INVOICED: "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300",
  COMPLETED: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300",
  REFUND: "bg-pink-100 text-pink-800 dark:bg-pink-950 dark:text-pink-300",
  CANCELLED: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
};
