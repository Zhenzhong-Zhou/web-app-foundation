ALTER TABLE "borrowed_records" ADD COLUMN "late_notified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "lent_records" ADD COLUMN "late_notified_at" timestamp with time zone;