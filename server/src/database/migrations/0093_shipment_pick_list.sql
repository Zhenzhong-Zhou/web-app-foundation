ALTER TABLE "shipments" ADD COLUMN "pick_list_id" uuid;--> statement-breakpoint
ALTER TABLE "shipments" ADD COLUMN "differs_reason" text;--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_pick_list_id_pick_lists_id_fk" FOREIGN KEY ("pick_list_id") REFERENCES "public"."pick_lists"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shipments_pick_list_idx" ON "shipments" USING btree ("pick_list_id");--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_differs_reason_needs_list_check" CHECK ("shipments"."differs_reason" is null or "shipments"."pick_list_id" is not null);