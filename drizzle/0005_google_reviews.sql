CREATE TYPE "public"."review_reply_status" AS ENUM('NEEDS_REPLY', 'REPLIED_MANUALLY', 'POSTED_TO_GOOGLE');--> statement-breakpoint
CREATE TYPE "public"."review_source" AS ENUM('MANUAL', 'GOOGLE');--> statement-breakpoint
CREATE TABLE "google_reviews" (
	"id" text PRIMARY KEY NOT NULL,
	"source" "review_source" DEFAULT 'MANUAL' NOT NULL,
	"google_review_name" text,
	"reviewer_name" text NOT NULL,
	"rating" integer NOT NULL,
	"comment" text DEFAULT '' NOT NULL,
	"review_date" date NOT NULL,
	"technician_id" text,
	"ai_suggestions" jsonb,
	"reply_text" text,
	"reply_status" "review_reply_status" DEFAULT 'NEEDS_REPLY' NOT NULL,
	"replied_by_id" text,
	"replied_at" timestamp with time zone,
	"created_by_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "google_reviews_google_review_name_unique" UNIQUE("google_review_name")
);
--> statement-breakpoint
ALTER TABLE "google_reviews" ADD CONSTRAINT "google_reviews_technician_id_users_id_fk" FOREIGN KEY ("technician_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_reviews" ADD CONSTRAINT "google_reviews_replied_by_id_users_id_fk" FOREIGN KEY ("replied_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_reviews" ADD CONSTRAINT "google_reviews_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "google_reviews_status_idx" ON "google_reviews" USING btree ("reply_status","review_date");