ALTER TABLE "partners" ADD COLUMN "min_days_left" integer;--> statement-breakpoint
ALTER TABLE "partners" ADD CONSTRAINT "partners_min_days_left_check" CHECK ("partners"."min_days_left" > 0);