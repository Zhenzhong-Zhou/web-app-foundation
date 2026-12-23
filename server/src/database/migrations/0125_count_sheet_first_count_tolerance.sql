ALTER TABLE "count_sheet_lines" ADD COLUMN "first_counted_quantity" numeric(18, 4);--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "count_sheet_tolerance_percent" numeric(5, 2);--> statement-breakpoint
ALTER TABLE "count_sheet_lines" ADD CONSTRAINT "count_sheet_lines_first_counted_check" CHECK ("count_sheet_lines"."first_counted_quantity" is null
          or ("count_sheet_lines"."first_counted_quantity" >= 0 and "count_sheet_lines"."counted_again"));--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_count_sheet_tolerance_percent_check" CHECK ("organizations"."count_sheet_tolerance_percent" between 0 and 100);