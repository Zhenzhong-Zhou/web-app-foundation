CREATE TABLE "lent_record_lots" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"lent_record_line_id" uuid NOT NULL,
	"lot_id" uuid,
	"movement_id" uuid NOT NULL,
	"quantity" numeric(18, 4) NOT NULL,
	CONSTRAINT "lent_record_lots_quantity_positive_check" CHECK ("lent_record_lots"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "lent_records" ADD COLUMN "from_location_id" uuid;--> statement-breakpoint
ALTER TABLE "lent_records" ADD COLUMN "handed_over_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "lent_records" ADD COLUMN "handed_over_by" uuid;--> statement-breakpoint
ALTER TABLE "lent_records" ADD COLUMN "received_by" text;--> statement-breakpoint
ALTER TABLE "lent_records" ADD COLUMN "undone_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "lent_records" ADD COLUMN "undone_by" uuid;--> statement-breakpoint
ALTER TABLE "lent_records" ADD COLUMN "undo_reason" text;--> statement-breakpoint
ALTER TABLE "lent_record_lots" ADD CONSTRAINT "lent_record_lots_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_lots" ADD CONSTRAINT "lent_record_lots_lent_record_line_id_lent_record_lines_id_fk" FOREIGN KEY ("lent_record_line_id") REFERENCES "public"."lent_record_lines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_lots" ADD CONSTRAINT "lent_record_lots_lot_id_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."lots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_lots" ADD CONSTRAINT "lent_record_lots_movement_id_stock_movements_id_fk" FOREIGN KEY ("movement_id") REFERENCES "public"."stock_movements"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "lent_record_lots_movement_key" ON "lent_record_lots" USING btree ("movement_id");--> statement-breakpoint
CREATE INDEX "lent_record_lots_line_idx" ON "lent_record_lots" USING btree ("lent_record_line_id");--> statement-breakpoint
CREATE INDEX "lent_record_lots_org_lot_idx" ON "lent_record_lots" USING btree ("organization_id","lot_id") WHERE "lent_record_lots"."lot_id" is not null;--> statement-breakpoint
ALTER TABLE "lent_records" ADD CONSTRAINT "lent_records_from_location_id_locations_id_fk" FOREIGN KEY ("from_location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_records" ADD CONSTRAINT "lent_records_handed_over_by_users_id_fk" FOREIGN KEY ("handed_over_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_records" ADD CONSTRAINT "lent_records_undone_by_users_id_fk" FOREIGN KEY ("undone_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_records" ADD CONSTRAINT "lent_records_received_by_not_blank_check" CHECK ("lent_records"."received_by" is null or length(btrim("lent_records"."received_by")) > 0);--> statement-breakpoint
ALTER TABLE "lent_records" ADD CONSTRAINT "lent_records_handed_over_shape_check" CHECK (("lent_records"."handed_over_at" is null) = ("lent_records"."handed_over_by" is null)
          and ("lent_records"."handed_over_at" is null) = ("lent_records"."from_location_id" is null)
          and ("lent_records"."undone_at" is null) = ("lent_records"."undone_by" is null)
          and ("lent_records"."undone_at" is null) = ("lent_records"."undo_reason" is null)
          and ("lent_records"."undone_at" is null or "lent_records"."handed_over_at" is not null)
          and ("lent_records"."status" not in ('lent', 'closed')
               or ("lent_records"."handed_over_at" is not null and "lent_records"."undone_at" is null))
          and ("lent_records"."status" not in ('to_hand_over', 'cancelled')
               or "lent_records"."handed_over_at" is null or "lent_records"."undone_at" is not null));