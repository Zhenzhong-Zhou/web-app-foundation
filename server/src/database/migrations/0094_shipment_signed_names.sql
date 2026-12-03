ALTER TABLE "organizations" ADD COLUMN "ship_needs_second_check" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "shipments" ADD COLUMN "picked_by" text;--> statement-breakpoint
ALTER TABLE "shipments" ADD COLUMN "checked_by" text;--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_second_check_needs_list_check" CHECK (not "organizations"."ship_needs_second_check" or "organizations"."ship_needs_pick_list");--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_signed_names_need_list_check" CHECK (("shipments"."picked_by" is null and "shipments"."checked_by" is null) or "shipments"."pick_list_id" is not null);