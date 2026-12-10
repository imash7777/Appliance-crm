// Appliance Repair CRM – database schema (spec section 5)
// Money is stored in cents (integer) to avoid rounding errors.
import {
  pgTable, pgEnum, text, integer, boolean, timestamp, doublePrecision, jsonb, serial, index, date, customType, uniqueIndex, primaryKey,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date());

// ---------- Enums ----------
export const roleEnum = pgEnum("role", ["ADMIN", "CALL_CENTER", "TECHNICIAN"]);
export const userStatusEnum = pgEnum("user_status", ["ACTIVE", "INACTIVE", "SUSPENDED"]);
export const customerStatusEnum = pgEnum("customer_status", ["ACTIVE", "INACTIVE"]);
export const serviceStatusEnum = pgEnum("service_status", ["ACTIVE", "DRAFT", "ARCHIVED"]);
// Order matters: workflow order from spec section 6
export const jobStatusEnum = pgEnum("job_status", [
  "NEW_ORDER", "ASSIGNED", "FOLLOW_UP", "PART_ORDERED", "PART_DELIVERED",
  "REPAIR_COMPLETED", "INVOICED", "COMPLETED", "REFUND", "CANCELLED",
]);
export const contactChannelEnum = pgEnum("contact_channel", ["SMS", "EMAIL", "PHONE"]);
export const paymentMethodEnum = pgEnum("payment_method", ["CASH", "CARD", "CHECK", "ZELLE", "OTHER"]);
export const lineItemKindEnum = pgEnum("line_item_kind", ["SERVICE", "PART"]);
export const invoiceStatusEnum = pgEnum("invoice_status", ["DRAFT", "PENDING", "PAID", "REFUND", "OVERDUE"]);
export const notificationChannelEnum = pgEnum("notification_channel", ["EMAIL", "SMS"]);
export const notificationAudienceEnum = pgEnum("notification_audience", ["CUSTOMER", "ADMIN"]);

// ---------- People ----------
export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  phone: text("phone"),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull().default("TECHNICIAN"),
  status: userStatusEnum("status").notNull().default("ACTIVE"),
  // Technician pay: share of (job total − parts), in basis points. 4000 = 40%
  commissionBps: integer("commission_bps").notNull().default(4000),
  // Two-factor auth (TOTP) – wired up in build step 9 (Settings)
  totpSecret: text("totp_secret"),
  totpEnabled: boolean("totp_enabled").notNull().default(false),
  lastActiveAt: timestamp("last_active_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const sessions = pgTable("sessions", {
  id: id(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: createdAt(),
}, (t) => [index("sessions_user_idx").on(t.userId)]);

export const customers = pgTable("customers", {
  id: id(),
  name: text("name").notNull(),
  email: text("email"),
  phone: text("phone").notNull(),
  address: text("address"),
  city: text("city"),
  state: text("state"),
  zip: text("zip"),
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  status: customerStatusEnum("status").notNull().default("ACTIVE"),
  notes: text("notes"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("customers_phone_idx").on(t.phone), index("customers_name_idx").on(t.name)]);

// ---------- Price list ----------
export const repairServices = pgTable("repair_services", {
  id: id(),
  name: text("name").notNull(),
  description: text("description"),
  priceCents: integer("price_cents").notNull(),
  status: serviceStatusEnum("status").notNull().default("ACTIVE"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ---------- Jobs ----------
export const jobs = pgTable("jobs", {
  id: id(),
  number: serial("number").notNull().unique(), // shown as JOB-#####
  title: text("title").notNull(),
  applianceType: text("appliance_type"),
  brand: text("brand"),
  model: text("model"),
  serialNumber: text("serial_number"),
  problem: text("problem"),
  customerId: text("customer_id").notNull().references(() => customers.id),
  address: text("address"), // service address, may differ from customer's
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  technicianId: text("technician_id").references(() => users.id),
  createdById: text("created_by_id").references(() => users.id),
  status: jobStatusEnum("status").notNull().default("NEW_ORDER"),
  preferredDate: date("preferred_date"), // appointment day (YYYY-MM-DD)
  timeWindow: text("time_window"), // e.g. "8:00 AM - 12:00 PM"
  windowStart: text("window_start"), // "08:00" – used to sort a day's jobs
  confirmed: boolean("confirmed").notNull().default(false),
  confirmedVia: contactChannelEnum("confirmed_via"),
  onTheWayAt: timestamp("on_the_way_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  signedAt: timestamp("signed_at", { withTimezone: true }),
  notes: text("notes"), // visible to technician
  adminNotes: text("admin_notes"), // office only
  subtotalCents: integer("subtotal_cents").notNull().default(0),
  taxCents: integer("tax_cents").notNull().default(0),
  shippingCents: integer("shipping_cents").notNull().default(0),
  totalCents: integer("total_cents").notNull().default(0),
  depositCents: integer("deposit_cents").notNull().default(0),
  paymentMethod: paymentMethodEnum("payment_method"),
  customerLeftReview: boolean("customer_left_review").notNull().default(false),
  signatureImage: text("signature_image"), // data URL
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index("jobs_status_idx").on(t.status),
  index("jobs_technician_idx").on(t.technicianId),
  index("jobs_preferred_date_idx").on(t.preferredDate),
]);

export const jobStatusHistory = pgTable("job_status_history", {
  id: id(),
  jobId: text("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
  fromStatus: jobStatusEnum("from_status"),
  toStatus: jobStatusEnum("to_status").notNull(),
  changedById: text("changed_by_id").references(() => users.id),
  note: text("note"),
  createdAt: createdAt(),
}, (t) => [index("job_status_history_job_idx").on(t.jobId)]);

export const jobLineItems = pgTable("job_line_items", {
  id: id(),
  jobId: text("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
  kind: lineItemKindEnum("kind").notNull(),
  repairServiceId: text("repair_service_id").references(() => repairServices.id),
  description: text("description").notNull(),
  quantity: integer("quantity").notNull().default(1),
  unitPriceCents: integer("unit_price_cents").notNull(),
  unitCostCents: integer("unit_cost_cents"), // what the company paid for a part
  createdAt: createdAt(),
});

// ---------- Invoices ----------
export const invoices = pgTable("invoices", {
  id: id(),
  number: text("number").notNull().unique(), // INV-YYMMDD-####
  jobId: text("job_id").notNull().references(() => jobs.id),
  status: invoiceStatusEnum("status").notNull().default("DRAFT"),
  isDeposit: boolean("is_deposit").notNull().default(false),
  issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
  dueAt: timestamp("due_at", { withTimezone: true }),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  taxRateBps: integer("tax_rate_bps").notNull().default(0), // 700 = 7%
  subtotalCents: integer("subtotal_cents").notNull().default(0),
  taxCents: integer("tax_cents").notNull().default(0),
  totalCents: integer("total_cents").notNull().default(0),
  paymentMethod: paymentMethodEnum("payment_method"),
  workDescription: text("work_description"),
  depositEmailSent: boolean("deposit_email_sent").notNull().default(false),
  finalEmailSent: boolean("final_email_sent").notNull().default(false),
  signatureImage: text("signature_image"),
  createdById: text("created_by_id").references(() => users.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("invoices_status_idx").on(t.status)]);

// ---------- Notifications, settings, logs ----------
export const notifications = pgTable("notifications", {
  id: id(),
  channel: notificationChannelEnum("channel").notNull(),
  audience: notificationAudienceEnum("audience").notNull(),
  jobId: text("job_id").references(() => jobs.id, { onDelete: "set null" }),
  template: text("template").notNull(), // e.g. "status:ASSIGNED"
  recipient: text("recipient").notNull(),
  body: text("body").notNull(),
  scheduledFor: timestamp("scheduled_for", { withTimezone: true }).notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  error: text("error"),
  createdAt: createdAt(),
}, (t) => [index("notifications_queue_idx").on(t.scheduledFor, t.sentAt, t.cancelledAt)]);

// Key/value store for App Settings (company info, delays, templates…)
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: updatedAt(),
});

export const auditLogs = pgTable("audit_logs", {
  id: id(),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(), // "login", "login.failed", "job.status", …
  entity: text("entity"),
  entityId: text("entity_id"),
  details: jsonb("details"),
  ipAddress: text("ip_address"),
  createdAt: createdAt(),
}, (t) => [index("audit_logs_created_idx").on(t.createdAt), index("audit_logs_action_ip_idx").on(t.action, t.ipAddress)]);

// ---------- Technician job reports (the simple report system technicians fill in) ----------
const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

// Receipt photos, kept in their own table so report lists stay fast
export const receipts = pgTable("receipts", {
  id: id(),
  uploadedById: text("uploaded_by_id").notNull().references(() => users.id),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  data: bytea("data").notNull(),
  createdAt: createdAt(),
});

export const jobReports = pgTable("job_reports", {
  id: id(),
  technicianId: text("technician_id").notNull().references(() => users.id),
  jobId: text("job_id").references(() => jobs.id, { onDelete: "set null" }), // the scheduled job this report closes
  workDate: date("work_date").notNull(), // the day the job was done (YYYY-MM-DD)
  jobNumber: text("job_number").notNull(),
  appliance: text("appliance"), // Refrigerator, Dryer…
  problem: text("problem"), // "not cooling"
  workDone: text("work_done"), // what the technician did
  amountCents: integer("amount_cents").notNull().default(0), // what the customer paid for the job
  paymentMethod: paymentMethodEnum("payment_method"),
  reviewLeft: boolean("review_left").notNull().default(false), // customer left a Google review
  notes: text("notes"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("job_reports_tech_date_idx").on(t.technicianId, t.workDate), index("job_reports_date_idx").on(t.workDate)]);

export const reportParts = pgTable("report_parts", {
  id: id(),
  reportId: text("report_id").notNull().references(() => jobReports.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  costCents: integer("cost_cents").notNull().default(0),
  source: text("source").notNull(), // eBay, Marcone, V&V Appliance Parts, Amazon, Parts Dr, Other
  sourceOther: text("source_other"), // filled when source is "Other"
  receiptId: text("receipt_id").references(() => receipts.id, { onDelete: "set null" }),
  receiptUrl: text("receipt_url"), // link to the online order / receipt (eBay, Marcone, Amazon…)
  createdAt: createdAt(),
}, (t) => [index("report_parts_report_idx").on(t.reportId)]);

// ---------- Team chat ----------
export const chatRoomKindEnum = pgEnum("chat_room_kind", ["TEAM", "DIRECT"]);

// TEAM = the whole-company room. DIRECT = a private chat between two people (userA < userB).
export const chatRooms = pgTable("chat_rooms", {
  id: id(),
  kind: chatRoomKindEnum("kind").notNull(),
  name: text("name"),
  userAId: text("user_a_id").references(() => users.id),
  userBId: text("user_b_id").references(() => users.id),
  lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("chat_rooms_pair_idx").on(t.userAId, t.userBId)]);

// Photos sent in chat
export const chatAttachments = pgTable("chat_attachments", {
  id: id(),
  roomId: text("room_id").notNull().references(() => chatRooms.id),
  uploadedById: text("uploaded_by_id").notNull().references(() => users.id),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  data: bytea("data").notNull(),
  createdAt: createdAt(),
});

// Messages are never deleted, so there is always a full record
export const chatMessages = pgTable("chat_messages", {
  id: id(),
  roomId: text("room_id").notNull().references(() => chatRooms.id),
  senderId: text("sender_id").notNull().references(() => users.id),
  body: text("body").notNull().default(""),
  attachmentId: text("attachment_id").references(() => chatAttachments.id),
  createdAt: createdAt(),
}, (t) => [index("chat_messages_room_idx").on(t.roomId, t.createdAt), index("chat_messages_created_idx").on(t.createdAt)]);

// When each person last read each room (for unread dots)
export const chatReads = pgTable("chat_reads", {
  roomId: text("room_id").notNull().references(() => chatRooms.id),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  lastReadAt: timestamp("last_read_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.roomId, t.userId] })]);

// ---------- Google reviews ----------
// MANUAL = pasted in by staff. GOOGLE = loaded from Google Business Profile (after API approval).
export const reviewSourceEnum = pgEnum("review_source", ["MANUAL", "GOOGLE"]);
export const reviewReplyStatusEnum = pgEnum("review_reply_status", ["NEEDS_REPLY", "REPLIED_MANUALLY", "POSTED_TO_GOOGLE"]);

export const googleReviews = pgTable("google_reviews", {
  id: id(),
  source: reviewSourceEnum("source").notNull().default("MANUAL"),
  googleReviewName: text("google_review_name").unique(), // accounts/*/locations/*/reviews/* when synced
  reviewerName: text("reviewer_name").notNull(),
  rating: integer("rating").notNull(), // 1–5 stars
  comment: text("comment").notNull().default(""),
  reviewDate: date("review_date").notNull(),
  technicianId: text("technician_id").references(() => users.id), // who did the job, if known
  aiSuggestions: jsonb("ai_suggestions"), // last suggestions shown, kept for the record
  replyText: text("reply_text"),
  replyStatus: reviewReplyStatusEnum("reply_status").notNull().default("NEEDS_REPLY"),
  repliedById: text("replied_by_id").references(() => users.id),
  repliedAt: timestamp("replied_at", { withTimezone: true }),
  createdById: text("created_by_id").references(() => users.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("google_reviews_status_idx").on(t.replyStatus, t.reviewDate)]);

// ---------- Relations (for db.query.* with `with:`) ----------
export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(sessions),
  assignedJobs: many(jobs, { relationName: "technician" }),
}));
export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));
export const customersRelations = relations(customers, ({ many }) => ({ jobs: many(jobs) }));
export const jobsRelations = relations(jobs, ({ one, many }) => ({
  customer: one(customers, { fields: [jobs.customerId], references: [customers.id] }),
  technician: one(users, { fields: [jobs.technicianId], references: [users.id], relationName: "technician" }),
  createdBy: one(users, { fields: [jobs.createdById], references: [users.id], relationName: "jobCreatedBy" }),
  lineItems: many(jobLineItems),
  reports: many(jobReports),
  statusHistory: many(jobStatusHistory),
  invoices: many(invoices),
}));
export const jobLineItemsRelations = relations(jobLineItems, ({ one }) => ({
  job: one(jobs, { fields: [jobLineItems.jobId], references: [jobs.id] }),
}));
export const jobStatusHistoryRelations = relations(jobStatusHistory, ({ one }) => ({
  job: one(jobs, { fields: [jobStatusHistory.jobId], references: [jobs.id] }),
  changedBy: one(users, { fields: [jobStatusHistory.changedById], references: [users.id] }),
}));
export const invoicesRelations = relations(invoices, ({ one }) => ({
  job: one(jobs, { fields: [invoices.jobId], references: [jobs.id] }),
}));

export const jobReportsRelations = relations(jobReports, ({ one, many }) => ({
  technician: one(users, { fields: [jobReports.technicianId], references: [users.id] }),
  job: one(jobs, { fields: [jobReports.jobId], references: [jobs.id] }),
  parts: many(reportParts),
}));
export const reportPartsRelations = relations(reportParts, ({ one }) => ({
  report: one(jobReports, { fields: [reportParts.reportId], references: [jobReports.id] }),
}));

export const googleReviewsRelations = relations(googleReviews, ({ one }) => ({
  technician: one(users, { fields: [googleReviews.technicianId], references: [users.id], relationName: "reviewTechnician" }),
  repliedBy: one(users, { fields: [googleReviews.repliedById], references: [users.id], relationName: "reviewRepliedBy" }),
}));

export type User = typeof users.$inferSelect;
export type Role = (typeof roleEnum.enumValues)[number];
export type JobStatus = (typeof jobStatusEnum.enumValues)[number];
