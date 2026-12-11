-- What a take-back, a close and a give-back took is kept with its line:
-- RESTRICT, so Edit can never remove a line whose undone part History
-- shows (review 2). These keys are this branch's own; no release has read
-- them.
ALTER TABLE "borrowed_record_settlement_lines" DROP CONSTRAINT "borrowed_record_settlement_lines_borrowed_record_line_id_borrowed_record_lines_id_fk";
--> statement-breakpoint
ALTER TABLE "lent_record_close_lots" DROP CONSTRAINT "lent_record_close_lots_lent_record_line_id_lent_record_lines_id_fk";
--> statement-breakpoint
ALTER TABLE "lent_record_take_back_lots" DROP CONSTRAINT "lent_record_take_back_lots_lent_record_line_id_lent_record_lines_id_fk";
--> statement-breakpoint
ALTER TABLE "borrowed_record_settlement_lines" ADD CONSTRAINT "borrowed_record_settlement_lines_borrowed_record_line_id_borrowed_record_lines_id_fk" FOREIGN KEY ("borrowed_record_line_id") REFERENCES "public"."borrowed_record_lines"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_close_lots" ADD CONSTRAINT "lent_record_close_lots_lent_record_line_id_lent_record_lines_id_fk" FOREIGN KEY ("lent_record_line_id") REFERENCES "public"."lent_record_lines"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_take_back_lots" ADD CONSTRAINT "lent_record_take_back_lots_lent_record_line_id_lent_record_lines_id_fk" FOREIGN KEY ("lent_record_line_id") REFERENCES "public"."lent_record_lines"("id") ON DELETE restrict ON UPDATE no action;