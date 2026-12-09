CREATE TABLE "lent_record_lines" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"lent_record_id" uuid NOT NULL,
	"variant_id" uuid NOT NULL,
	"sku" text NOT NULL,
	"quantity" numeric(18, 4) NOT NULL,
	CONSTRAINT "lent_record_lines_quantity_positive_check" CHECK ("lent_record_lines"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "lent_records" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"number" text NOT NULL,
	"partner_id" uuid,
	"who_and_where" text,
	"purpose" text NOT NULL,
	"contact" text,
	"expected_back" date NOT NULL,
	"their_reference" text,
	"note" text,
	"status" text DEFAULT 'to_hand_over' NOT NULL,
	"created_by" uuid NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lent_records_status_check" CHECK ("lent_records"."status" in ('to_hand_over', 'lent', 'closed', 'cancelled')),
	CONSTRAINT "lent_records_purpose_check" CHECK ("lent_records"."purpose" in ('try_or_use', 'show', 'repair', 'other')),
	CONSTRAINT "lent_records_holder_check" CHECK (("lent_records"."partner_id" is null) = ("lent_records"."who_and_where" is not null)
          and ("lent_records"."who_and_where" is null or length(btrim("lent_records"."who_and_where")) > 0)),
	CONSTRAINT "lent_records_their_reference_not_blank_check" CHECK ("lent_records"."their_reference" is null or length(btrim("lent_records"."their_reference")) > 0),
	CONSTRAINT "lent_records_cancelled_shape_check" CHECK (("lent_records"."status" = 'cancelled') = ("lent_records"."cancelled_at" is not null)
          and ("lent_records"."cancelled_at" is null) = ("lent_records"."cancelled_by" is null))
);
--> statement-breakpoint
ALTER TABLE "document_numbering" DROP CONSTRAINT "document_numbering_document_type_check";--> statement-breakpoint
ALTER TABLE "document_sequences" DROP CONSTRAINT "document_sequences_document_type_check";--> statement-breakpoint
ALTER TABLE "lent_record_lines" ADD CONSTRAINT "lent_record_lines_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_lines" ADD CONSTRAINT "lent_record_lines_lent_record_id_lent_records_id_fk" FOREIGN KEY ("lent_record_id") REFERENCES "public"."lent_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_lines" ADD CONSTRAINT "lent_record_lines_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_records" ADD CONSTRAINT "lent_records_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_records" ADD CONSTRAINT "lent_records_partner_id_partners_id_fk" FOREIGN KEY ("partner_id") REFERENCES "public"."partners"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_records" ADD CONSTRAINT "lent_records_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_records" ADD CONSTRAINT "lent_records_cancelled_by_users_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "lent_record_lines_record_variant_key" ON "lent_record_lines" USING btree ("lent_record_id","variant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lent_records_org_number_key" ON "lent_records" USING btree ("organization_id","number");--> statement-breakpoint
CREATE INDEX "lent_records_number_trgm_idx" ON "lent_records" USING gin ("organization_id","number" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "lent_records_org_status_idx" ON "lent_records" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "lent_records_org_partner_idx" ON "lent_records" USING btree ("organization_id","partner_id") WHERE "lent_records"."partner_id" is not null;--> statement-breakpoint
ALTER TABLE "document_numbering" ADD CONSTRAINT "document_numbering_document_type_check" CHECK ("document_numbering"."document_type" in ('invoice', 'credit_note', 'return_authorization', 'sale_order', 'purchase_order', 'lot', 'supplier_return', 'lent_record', 'borrowed_record'));--> statement-breakpoint
ALTER TABLE "document_sequences" ADD CONSTRAINT "document_sequences_document_type_check" CHECK ("document_sequences"."document_type" in ('invoice', 'credit_note', 'return_authorization', 'sale_order', 'purchase_order', 'lot', 'supplier_return', 'lent_record', 'borrowed_record'));--> statement-breakpoint
-- Hand-written: lent_records has updated_at, so it gets the trigger.
CREATE TRIGGER lent_records_set_updated_at BEFORE UPDATE ON lent_records
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Hand-written: every organization's lent and borrowed series at their
-- defaults, LN-000001 and BW-000001, never starting again, so raising a
-- record always reads a real row (ADR-073, amended by ADR-099);
-- registration writes them from here on, and a raise opens its series for
-- an organization the release still serving registers while the deploy
-- goes on. That release reads each series it knows by name; its lookup,
-- reading every prefix, finds no kind for these and passes over them.
INSERT INTO "document_numbering" ("organization_id", "document_type", "prefix", "digits", "reset")
SELECT o."id", s."document_type", s."prefix", 6, 'never'
FROM "organizations" AS o
CROSS JOIN (VALUES ('lent_record', 'LN-'), ('borrowed_record', 'BW-')) AS s ("document_type", "prefix");
