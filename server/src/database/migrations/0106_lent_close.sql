CREATE TABLE "lent_record_close_lots" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"close_id" uuid NOT NULL,
	"lent_record_line_id" uuid NOT NULL,
	"lot_id" uuid,
	"outcome" text NOT NULL,
	"note" text,
	"movement_id" uuid NOT NULL,
	"quantity" numeric(18, 4) NOT NULL,
	CONSTRAINT "lent_record_close_lots_quantity_positive_check" CHECK ("lent_record_close_lots"."quantity" > 0),
	CONSTRAINT "lent_record_close_lots_outcome_check" CHECK ("lent_record_close_lots"."outcome" in ('lost', 'damaged', 'handed_out')),
	CONSTRAINT "lent_record_close_lots_note_check" CHECK ("lent_record_close_lots"."outcome" = 'handed_out'
          or ("lent_record_close_lots"."note" is not null and length(btrim("lent_record_close_lots"."note")) > 0))
);
--> statement-breakpoint
CREATE TABLE "lent_record_closes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"lent_record_id" uuid NOT NULL,
	"closed_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"undone_at" timestamp with time zone,
	"undone_by" uuid,
	"undo_reason" text,
	CONSTRAINT "lent_record_closes_undone_shape_check" CHECK (("lent_record_closes"."undone_at" is null) = ("lent_record_closes"."undone_by" is null)
          and ("lent_record_closes"."undone_at" is null) = ("lent_record_closes"."undo_reason" is null))
);
--> statement-breakpoint
ALTER TABLE "stock_movements" ADD COLUMN "reverses_movement_id" uuid;--> statement-breakpoint
ALTER TABLE "lent_record_close_lots" ADD CONSTRAINT "lent_record_close_lots_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_close_lots" ADD CONSTRAINT "lent_record_close_lots_close_id_lent_record_closes_id_fk" FOREIGN KEY ("close_id") REFERENCES "public"."lent_record_closes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_close_lots" ADD CONSTRAINT "lent_record_close_lots_lent_record_line_id_lent_record_lines_id_fk" FOREIGN KEY ("lent_record_line_id") REFERENCES "public"."lent_record_lines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_close_lots" ADD CONSTRAINT "lent_record_close_lots_lot_id_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."lots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_close_lots" ADD CONSTRAINT "lent_record_close_lots_movement_id_stock_movements_id_fk" FOREIGN KEY ("movement_id") REFERENCES "public"."stock_movements"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_closes" ADD CONSTRAINT "lent_record_closes_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_closes" ADD CONSTRAINT "lent_record_closes_lent_record_id_lent_records_id_fk" FOREIGN KEY ("lent_record_id") REFERENCES "public"."lent_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_closes" ADD CONSTRAINT "lent_record_closes_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_closes" ADD CONSTRAINT "lent_record_closes_undone_by_users_id_fk" FOREIGN KEY ("undone_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "lent_record_close_lots_movement_key" ON "lent_record_close_lots" USING btree ("movement_id");--> statement-breakpoint
CREATE INDEX "lent_record_close_lots_close_idx" ON "lent_record_close_lots" USING btree ("close_id");--> statement-breakpoint
CREATE INDEX "lent_record_close_lots_line_idx" ON "lent_record_close_lots" USING btree ("lent_record_line_id");--> statement-breakpoint
CREATE INDEX "lent_record_closes_record_idx" ON "lent_record_closes" USING btree ("lent_record_id");--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_reverses_movement_id_stock_movements_id_fk" FOREIGN KEY ("reverses_movement_id") REFERENCES "public"."stock_movements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "stock_movements_reverses_movement_key" ON "stock_movements" USING btree ("reverses_movement_id") WHERE "stock_movements"."reverses_movement_id" is not null;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_reverses_other_check" CHECK ("stock_movements"."reverses_movement_id" <> "stock_movements"."id");