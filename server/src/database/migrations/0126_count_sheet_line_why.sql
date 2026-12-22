ALTER TABLE "count_sheet_lines" ADD COLUMN "why" text;--> statement-breakpoint
ALTER TABLE "count_sheet_lines" ADD COLUMN "why_note" text;--> statement-breakpoint
ALTER TABLE "count_sheet_lines" ADD CONSTRAINT "count_sheet_lines_why_check" CHECK ("count_sheet_lines"."why" in ('miscount', 'damaged', 'expired', 'lost', 'found'));--> statement-breakpoint
ALTER TABLE "count_sheet_lines" ADD CONSTRAINT "count_sheet_lines_why_shape_check" CHECK (("count_sheet_lines"."why" is null and "count_sheet_lines"."why_note" is null)
          or ("count_sheet_lines"."why" is not null and "count_sheet_lines"."counted_quantity" is not null
            and "count_sheet_lines"."counted_quantity" <> "count_sheet_lines"."book_quantity"));