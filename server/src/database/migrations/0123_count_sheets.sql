CREATE TABLE "count_sheet_lines" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"count_sheet_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"variant_id" uuid NOT NULL,
	"lot_id" uuid,
	"unit_of_measure" text NOT NULL,
	"book_quantity" numeric(18, 4) NOT NULL,
	"book_read_at" timestamp with time zone NOT NULL,
	"to_count" boolean DEFAULT true NOT NULL,
	"counted_quantity" numeric(18, 4),
	"counted_by" uuid,
	"counted_at" timestamp with time zone,
	"counted_again" boolean DEFAULT false NOT NULL,
	"movement_id" uuid,
	CONSTRAINT "count_sheet_lines_sheet_location_variant_lot_key" UNIQUE NULLS NOT DISTINCT("count_sheet_id","location_id","variant_id","lot_id"),
	CONSTRAINT "count_sheet_lines_book_non_negative_check" CHECK ("count_sheet_lines"."book_quantity" >= 0),
	CONSTRAINT "count_sheet_lines_counted_non_negative_check" CHECK ("count_sheet_lines"."counted_quantity" >= 0),
	CONSTRAINT "count_sheet_lines_counted_shape_check" CHECK (("count_sheet_lines"."counted_quantity" is null) = ("count_sheet_lines"."counted_by" is null)
          and ("count_sheet_lines"."counted_quantity" is null) = ("count_sheet_lines"."counted_at" is null)),
	CONSTRAINT "count_sheet_lines_movement_check" CHECK ("count_sheet_lines"."movement_id" is null
          or ("count_sheet_lines"."counted_quantity" is not null and "count_sheet_lines"."counted_quantity" <> "count_sheet_lines"."book_quantity"))
);
--> statement-breakpoint
CREATE TABLE "count_sheets" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"number" text NOT NULL,
	"location_id" uuid NOT NULL,
	"status" text DEFAULT 'counting' NOT NULL,
	"created_by" uuid NOT NULL,
	"finished_at" timestamp with time zone,
	"finished_by" uuid,
	"submitted_at" timestamp with time zone,
	"submitted_by" uuid,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "count_sheets_status_check" CHECK ("count_sheets"."status" in ('counting', 'to_review', 'submitted', 'cancelled')),
	CONSTRAINT "count_sheets_finished_shape_check" CHECK (("count_sheets"."finished_at" is null) = ("count_sheets"."finished_by" is null)
          and ("count_sheets"."status" <> 'counting' or "count_sheets"."finished_at" is null)
          and ("count_sheets"."status" not in ('to_review', 'submitted') or "count_sheets"."finished_at" is not null)),
	CONSTRAINT "count_sheets_submitted_shape_check" CHECK (("count_sheets"."status" = 'submitted') = ("count_sheets"."submitted_at" is not null)
          and ("count_sheets"."submitted_at" is null) = ("count_sheets"."submitted_by" is null)),
	CONSTRAINT "count_sheets_cancelled_shape_check" CHECK (("count_sheets"."status" = 'cancelled') = ("count_sheets"."cancelled_at" is not null)
          and ("count_sheets"."cancelled_at" is null) = ("count_sheets"."cancelled_by" is null))
);
--> statement-breakpoint
ALTER TABLE "document_numbering" DROP CONSTRAINT "document_numbering_document_type_check";--> statement-breakpoint
ALTER TABLE "document_sequences" DROP CONSTRAINT "document_sequences_document_type_check";--> statement-breakpoint
ALTER TABLE "count_sheet_lines" ADD CONSTRAINT "count_sheet_lines_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "count_sheet_lines" ADD CONSTRAINT "count_sheet_lines_count_sheet_id_count_sheets_id_fk" FOREIGN KEY ("count_sheet_id") REFERENCES "public"."count_sheets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "count_sheet_lines" ADD CONSTRAINT "count_sheet_lines_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "count_sheet_lines" ADD CONSTRAINT "count_sheet_lines_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "count_sheet_lines" ADD CONSTRAINT "count_sheet_lines_lot_id_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."lots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "count_sheet_lines" ADD CONSTRAINT "count_sheet_lines_counted_by_users_id_fk" FOREIGN KEY ("counted_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "count_sheet_lines" ADD CONSTRAINT "count_sheet_lines_movement_id_stock_movements_id_fk" FOREIGN KEY ("movement_id") REFERENCES "public"."stock_movements"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "count_sheets" ADD CONSTRAINT "count_sheets_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "count_sheets" ADD CONSTRAINT "count_sheets_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "count_sheets" ADD CONSTRAINT "count_sheets_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "count_sheets" ADD CONSTRAINT "count_sheets_finished_by_users_id_fk" FOREIGN KEY ("finished_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "count_sheets" ADD CONSTRAINT "count_sheets_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "count_sheets" ADD CONSTRAINT "count_sheets_cancelled_by_users_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "count_sheet_lines_movement_key" ON "count_sheet_lines" USING btree ("movement_id");--> statement-breakpoint
CREATE UNIQUE INDEX "count_sheets_org_number_key" ON "count_sheets" USING btree ("organization_id","number");--> statement-breakpoint
CREATE INDEX "count_sheets_org_status_idx" ON "count_sheets" USING btree ("organization_id","status");--> statement-breakpoint
ALTER TABLE "document_numbering" ADD CONSTRAINT "document_numbering_document_type_check" CHECK ("document_numbering"."document_type" in ('invoice', 'credit_note', 'return_authorization', 'sale_order', 'purchase_order', 'lot', 'supplier_return', 'lent_record', 'borrowed_record', 'consignment_record', 'count_sheet'));--> statement-breakpoint
ALTER TABLE "document_sequences" ADD CONSTRAINT "document_sequences_document_type_check" CHECK ("document_sequences"."document_type" in ('invoice', 'credit_note', 'return_authorization', 'sale_order', 'purchase_order', 'lot', 'supplier_return', 'lent_record', 'borrowed_record', 'consignment_record', 'count_sheet'));--> statement-breakpoint
-- Hand-written: count_sheets has updated_at, so it gets the trigger. Its
-- lines have none: a line's own times say when its book was read and when
-- it was counted.
CREATE TRIGGER count_sheets_set_updated_at BEFORE UPDATE ON count_sheets
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Hand-written: every organization's count sheet series at its default,
-- CNT-000001, never starting again, so starting a sheet always reads a
-- real row (ADR-101); registration writes it from here on, and a start
-- opens the series for an organization the release still serving registers
-- while the deploy goes on. That release reads each series it knows by
-- name; its lookup, reading every prefix, finds no kind for this one and
-- passes over it.
INSERT INTO "document_numbering" ("organization_id", "document_type", "prefix", "digits", "reset")
SELECT o."id", 'count_sheet', 'CNT-', 6, 'never'
FROM "organizations" AS o
ON CONFLICT DO NOTHING;
