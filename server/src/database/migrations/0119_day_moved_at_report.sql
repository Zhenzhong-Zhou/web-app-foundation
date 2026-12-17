ALTER TABLE "lent_record_day_moves" DROP CONSTRAINT "lent_record_day_moves_reason_not_blank_check";--> statement-breakpoint
ALTER TABLE "lent_record_day_moves" ALTER COLUMN "reason" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "lent_record_day_moves" ADD COLUMN "sale_id" uuid;--> statement-breakpoint
ALTER TABLE "lent_record_day_moves" ADD CONSTRAINT "lent_record_day_moves_sale_id_lent_record_sales_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."lent_record_sales"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lent_record_day_moves_sale_idx" ON "lent_record_day_moves" USING btree ("sale_id") WHERE "lent_record_day_moves"."sale_id" is not null;--> statement-breakpoint
ALTER TABLE "lent_record_day_moves" ADD CONSTRAINT "lent_record_day_moves_reason_or_sale_check" CHECK (num_nonnulls("lent_record_day_moves"."reason", "lent_record_day_moves"."sale_id") = 1);--> statement-breakpoint
ALTER TABLE "lent_record_day_moves" ADD CONSTRAINT "lent_record_day_moves_reason_not_blank_check" CHECK ("lent_record_day_moves"."reason" is null or length(btrim("lent_record_day_moves"."reason")) > 0);