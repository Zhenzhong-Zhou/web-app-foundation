CREATE TABLE "borrowed_record_lines" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"borrowed_record_id" uuid NOT NULL,
	"variant_id" uuid,
	"sku" text,
	"description" text,
	"lot_or_serial" text,
	"location_id" uuid NOT NULL,
	"quantity" numeric(18, 4) NOT NULL,
	CONSTRAINT "borrowed_record_lines_quantity_positive_check" CHECK ("borrowed_record_lines"."quantity" > 0),
	CONSTRAINT "borrowed_record_lines_what_check" CHECK (("borrowed_record_lines"."variant_id" is null) = ("borrowed_record_lines"."sku" is null)
          and ("borrowed_record_lines"."variant_id" is null) = ("borrowed_record_lines"."description" is not null)
          and ("borrowed_record_lines"."description" is null or length(btrim("borrowed_record_lines"."description")) > 0)),
	CONSTRAINT "borrowed_record_lines_lot_or_serial_not_blank_check" CHECK ("borrowed_record_lines"."lot_or_serial" is null or length(btrim("borrowed_record_lines"."lot_or_serial")) > 0)
);
--> statement-breakpoint
CREATE TABLE "borrowed_record_settlement_lines" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"settlement_id" uuid NOT NULL,
	"borrowed_record_line_id" uuid NOT NULL,
	"quantity" numeric(18, 4) NOT NULL,
	CONSTRAINT "borrowed_record_settlement_lines_quantity_positive_check" CHECK ("borrowed_record_settlement_lines"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "borrowed_record_settlements" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"borrowed_record_id" uuid NOT NULL,
	"outcome" text NOT NULL,
	"what_happened" text,
	"owner_told_on" date,
	"recorded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "borrowed_record_settlements_outcome_check" CHECK ("borrowed_record_settlements"."outcome" in ('given_back', 'lost_or_damaged')),
	CONSTRAINT "borrowed_record_settlements_lost_shape_check" CHECK (("borrowed_record_settlements"."outcome" = 'lost_or_damaged') = ("borrowed_record_settlements"."what_happened" is not null)
          and ("borrowed_record_settlements"."outcome" = 'lost_or_damaged') = ("borrowed_record_settlements"."owner_told_on" is not null)
          and ("borrowed_record_settlements"."what_happened" is null or length(btrim("borrowed_record_settlements"."what_happened")) > 0))
);
--> statement-breakpoint
CREATE TABLE "borrowed_records" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"number" text NOT NULL,
	"partner_id" uuid NOT NULL,
	"purpose" text NOT NULL,
	"contact" text,
	"give_back_by" date NOT NULL,
	"their_reference" text,
	"condition_on_arrival" text,
	"note" text,
	"status" text DEFAULT 'borrowed' NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "borrowed_records_status_check" CHECK ("borrowed_records"."status" in ('borrowed', 'closed')),
	CONSTRAINT "borrowed_records_purpose_check" CHECK ("borrowed_records"."purpose" in ('to_use', 'repair_or_test', 'to_show', 'other')),
	CONSTRAINT "borrowed_records_their_reference_not_blank_check" CHECK ("borrowed_records"."their_reference" is null or length(btrim("borrowed_records"."their_reference")) > 0),
	CONSTRAINT "borrowed_records_condition_not_blank_check" CHECK ("borrowed_records"."condition_on_arrival" is null
          or length(btrim("borrowed_records"."condition_on_arrival")) > 0)
);
--> statement-breakpoint
ALTER TABLE "recent_records" DROP CONSTRAINT "recent_records_kind_check";--> statement-breakpoint
ALTER TABLE "borrowed_record_lines" ADD CONSTRAINT "borrowed_record_lines_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrowed_record_lines" ADD CONSTRAINT "borrowed_record_lines_borrowed_record_id_borrowed_records_id_fk" FOREIGN KEY ("borrowed_record_id") REFERENCES "public"."borrowed_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrowed_record_lines" ADD CONSTRAINT "borrowed_record_lines_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrowed_record_lines" ADD CONSTRAINT "borrowed_record_lines_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrowed_record_settlement_lines" ADD CONSTRAINT "borrowed_record_settlement_lines_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrowed_record_settlement_lines" ADD CONSTRAINT "borrowed_record_settlement_lines_settlement_id_borrowed_record_settlements_id_fk" FOREIGN KEY ("settlement_id") REFERENCES "public"."borrowed_record_settlements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrowed_record_settlement_lines" ADD CONSTRAINT "borrowed_record_settlement_lines_borrowed_record_line_id_borrowed_record_lines_id_fk" FOREIGN KEY ("borrowed_record_line_id") REFERENCES "public"."borrowed_record_lines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrowed_record_settlements" ADD CONSTRAINT "borrowed_record_settlements_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrowed_record_settlements" ADD CONSTRAINT "borrowed_record_settlements_borrowed_record_id_borrowed_records_id_fk" FOREIGN KEY ("borrowed_record_id") REFERENCES "public"."borrowed_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrowed_record_settlements" ADD CONSTRAINT "borrowed_record_settlements_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrowed_records" ADD CONSTRAINT "borrowed_records_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrowed_records" ADD CONSTRAINT "borrowed_records_partner_id_partners_id_fk" FOREIGN KEY ("partner_id") REFERENCES "public"."partners"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrowed_records" ADD CONSTRAINT "borrowed_records_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "borrowed_record_lines_record_idx" ON "borrowed_record_lines" USING btree ("borrowed_record_id");--> statement-breakpoint
CREATE UNIQUE INDEX "borrowed_record_settlement_lines_settlement_line_key" ON "borrowed_record_settlement_lines" USING btree ("settlement_id","borrowed_record_line_id");--> statement-breakpoint
CREATE INDEX "borrowed_record_settlement_lines_line_idx" ON "borrowed_record_settlement_lines" USING btree ("borrowed_record_line_id");--> statement-breakpoint
CREATE INDEX "borrowed_record_settlements_record_idx" ON "borrowed_record_settlements" USING btree ("borrowed_record_id");--> statement-breakpoint
CREATE UNIQUE INDEX "borrowed_records_org_number_key" ON "borrowed_records" USING btree ("organization_id","number");--> statement-breakpoint
CREATE INDEX "borrowed_records_number_trgm_idx" ON "borrowed_records" USING gin ("organization_id","number" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "borrowed_records_org_status_idx" ON "borrowed_records" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "borrowed_records_org_partner_idx" ON "borrowed_records" USING btree ("organization_id","partner_id");--> statement-breakpoint
ALTER TABLE "recent_records" ADD CONSTRAINT "recent_records_kind_check" CHECK ("recent_records"."kind" in ('order', 'invoice', 'lot', 'product', 'partner', 'run', 'return', 'priceList', 'supplierReturn', 'lentRecord', 'borrowedRecord'));--> statement-breakpoint
-- Hand-written: borrowed_records has updated_at, so it gets the trigger.
CREATE TRIGGER borrowed_records_set_updated_at BEFORE UPDATE ON borrowed_records
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
