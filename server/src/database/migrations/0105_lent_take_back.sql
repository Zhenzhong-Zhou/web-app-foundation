CREATE TABLE "lent_record_take_back_lots" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"take_back_id" uuid NOT NULL,
	"lent_record_line_id" uuid NOT NULL,
	"lot_id" uuid,
	"condition" text NOT NULL,
	"note" text,
	"movement_id" uuid NOT NULL,
	"quantity" numeric(18, 4) NOT NULL,
	CONSTRAINT "lent_record_take_back_lots_quantity_positive_check" CHECK ("lent_record_take_back_lots"."quantity" > 0),
	CONSTRAINT "lent_record_take_back_lots_condition_check" CHECK ("lent_record_take_back_lots"."condition" in ('good', 'damaged')),
	CONSTRAINT "lent_record_take_back_lots_damaged_note_check" CHECK ("lent_record_take_back_lots"."condition" <> 'damaged'
          or ("lent_record_take_back_lots"."note" is not null and length(btrim("lent_record_take_back_lots"."note")) > 0))
);
--> statement-breakpoint
CREATE TABLE "lent_record_take_backs" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"lent_record_id" uuid NOT NULL,
	"taken_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"undone_at" timestamp with time zone,
	"undone_by" uuid,
	"undo_reason" text,
	CONSTRAINT "lent_record_take_backs_undone_shape_check" CHECK (("lent_record_take_backs"."undone_at" is null) = ("lent_record_take_backs"."undone_by" is null)
          and ("lent_record_take_backs"."undone_at" is null) = ("lent_record_take_backs"."undo_reason" is null))
);
--> statement-breakpoint
ALTER TABLE "lent_record_take_back_lots" ADD CONSTRAINT "lent_record_take_back_lots_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_take_back_lots" ADD CONSTRAINT "lent_record_take_back_lots_take_back_id_lent_record_take_backs_id_fk" FOREIGN KEY ("take_back_id") REFERENCES "public"."lent_record_take_backs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_take_back_lots" ADD CONSTRAINT "lent_record_take_back_lots_lent_record_line_id_lent_record_lines_id_fk" FOREIGN KEY ("lent_record_line_id") REFERENCES "public"."lent_record_lines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_take_back_lots" ADD CONSTRAINT "lent_record_take_back_lots_lot_id_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."lots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_take_back_lots" ADD CONSTRAINT "lent_record_take_back_lots_movement_id_stock_movements_id_fk" FOREIGN KEY ("movement_id") REFERENCES "public"."stock_movements"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_take_backs" ADD CONSTRAINT "lent_record_take_backs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_take_backs" ADD CONSTRAINT "lent_record_take_backs_lent_record_id_lent_records_id_fk" FOREIGN KEY ("lent_record_id") REFERENCES "public"."lent_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_take_backs" ADD CONSTRAINT "lent_record_take_backs_taken_by_users_id_fk" FOREIGN KEY ("taken_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_take_backs" ADD CONSTRAINT "lent_record_take_backs_undone_by_users_id_fk" FOREIGN KEY ("undone_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "lent_record_take_back_lots_movement_key" ON "lent_record_take_back_lots" USING btree ("movement_id");--> statement-breakpoint
CREATE INDEX "lent_record_take_back_lots_take_back_idx" ON "lent_record_take_back_lots" USING btree ("take_back_id");--> statement-breakpoint
CREATE INDEX "lent_record_take_back_lots_line_idx" ON "lent_record_take_back_lots" USING btree ("lent_record_line_id");--> statement-breakpoint
CREATE INDEX "lent_record_take_backs_record_idx" ON "lent_record_take_backs" USING btree ("lent_record_id");