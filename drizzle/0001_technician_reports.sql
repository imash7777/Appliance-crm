CREATE TABLE "job_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"technician_id" text NOT NULL,
	"work_date" date NOT NULL,
	"job_number" text NOT NULL,
	"appliance" text,
	"problem" text,
	"work_done" text,
	"amount_cents" integer DEFAULT 0 NOT NULL,
	"payment_method" "payment_method",
	"review_left" boolean DEFAULT false NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "receipts" (
	"id" text PRIMARY KEY NOT NULL,
	"uploaded_by_id" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_parts" (
	"id" text PRIMARY KEY NOT NULL,
	"report_id" text NOT NULL,
	"name" text NOT NULL,
	"cost_cents" integer DEFAULT 0 NOT NULL,
	"source" text NOT NULL,
	"source_other" text,
	"receipt_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "job_reports" ADD CONSTRAINT "job_reports_technician_id_users_id_fk" FOREIGN KEY ("technician_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_uploaded_by_id_users_id_fk" FOREIGN KEY ("uploaded_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_parts" ADD CONSTRAINT "report_parts_report_id_job_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."job_reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_parts" ADD CONSTRAINT "report_parts_receipt_id_receipts_id_fk" FOREIGN KEY ("receipt_id") REFERENCES "public"."receipts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "job_reports_tech_date_idx" ON "job_reports" USING btree ("technician_id","work_date");--> statement-breakpoint
CREATE INDEX "job_reports_date_idx" ON "job_reports" USING btree ("work_date");--> statement-breakpoint
CREATE INDEX "report_parts_report_idx" ON "report_parts" USING btree ("report_id");