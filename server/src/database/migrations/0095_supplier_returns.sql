CREATE TABLE "supplier_return_credits" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"supplier_return_id" uuid NOT NULL,
	"currency" char(3) NOT NULL,
	"kind" text NOT NULL,
	"reference" text,
	"credit_date" date NOT NULL,
	"amount" numeric(18, 4) NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supplier_return_credits_kind_check" CHECK ("supplier_return_credits"."kind" in ('credit_note', 'refund', 'off_invoice')),
	CONSTRAINT "supplier_return_credits_currency_check" CHECK ("supplier_return_credits"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "supplier_return_credits_amount_check" CHECK ("supplier_return_credits"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "supplier_return_lines" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"supplier_return_id" uuid NOT NULL,
	"order_line_id" uuid,
	"variant_id" uuid NOT NULL,
	"sku" text NOT NULL,
	"quantity" numeric(18, 4) NOT NULL,
	"reason" text NOT NULL,
	"answer_wanted" text NOT NULL,
	"answer" text,
	"unit_price" numeric(18, 4),
	"currency" char(3),
	CONSTRAINT "supplier_return_lines_quantity_positive_check" CHECK ("supplier_return_lines"."quantity" > 0),
	CONSTRAINT "supplier_return_lines_reason_check" CHECK ("supplier_return_lines"."reason" in ('damaged', 'wrong_item', 'too_many', 'expired_or_quality', 'recalled', 'other')),
	CONSTRAINT "supplier_return_lines_answer_wanted_check" CHECK ("supplier_return_lines"."answer_wanted" in ('credit', 'replace', 'none')),
	CONSTRAINT "supplier_return_lines_answer_check" CHECK ("supplier_return_lines"."answer" is null or "supplier_return_lines"."answer" in ('credit', 'replace', 'none')),
	CONSTRAINT "supplier_return_lines_unit_price_check" CHECK ("supplier_return_lines"."unit_price" is null or "supplier_return_lines"."unit_price" >= 0),
	CONSTRAINT "supplier_return_lines_price_currency_check" CHECK (("supplier_return_lines"."unit_price" is null) = ("supplier_return_lines"."currency" is null)
          and ("supplier_return_lines"."currency" is null or "supplier_return_lines"."currency" ~ '^[A-Z]{3}$'))
);
--> statement-breakpoint
CREATE TABLE "supplier_return_lots" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"supplier_return_line_id" uuid NOT NULL,
	"lot_id" uuid NOT NULL,
	"quantity" numeric(18, 4) NOT NULL,
	CONSTRAINT "supplier_return_lots_quantity_positive_check" CHECK ("supplier_return_lots"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "supplier_returns" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"number" text NOT NULL,
	"partner_id" uuid NOT NULL,
	"order_id" uuid,
	"supplier_return_number" text,
	"status" text DEFAULT 'open' NOT NULL,
	"note" text,
	"created_by" uuid NOT NULL,
	"closed_at" timestamp with time zone,
	"closed_by" uuid,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supplier_returns_status_check" CHECK ("supplier_returns"."status" in ('open', 'sent', 'closed', 'cancelled')),
	CONSTRAINT "supplier_returns_supplier_return_number_not_blank_check" CHECK ("supplier_returns"."supplier_return_number" is null or length(btrim("supplier_returns"."supplier_return_number")) > 0),
	CONSTRAINT "supplier_returns_closed_shape_check" CHECK (("supplier_returns"."status" = 'closed') = ("supplier_returns"."closed_at" is not null)
          and ("supplier_returns"."closed_at" is null) = ("supplier_returns"."closed_by" is null)),
	CONSTRAINT "supplier_returns_cancelled_shape_check" CHECK (("supplier_returns"."status" = 'cancelled') = ("supplier_returns"."cancelled_at" is not null)
          and ("supplier_returns"."cancelled_at" is null) = ("supplier_returns"."cancelled_by" is null))
);
--> statement-breakpoint
ALTER TABLE "document_numbering" DROP CONSTRAINT "document_numbering_document_type_check";--> statement-breakpoint
ALTER TABLE "document_sequences" DROP CONSTRAINT "document_sequences_document_type_check";--> statement-breakpoint
ALTER TABLE "supplier_return_credits" ADD CONSTRAINT "supplier_return_credits_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_return_credits" ADD CONSTRAINT "supplier_return_credits_supplier_return_id_supplier_returns_id_fk" FOREIGN KEY ("supplier_return_id") REFERENCES "public"."supplier_returns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_return_lines" ADD CONSTRAINT "supplier_return_lines_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_return_lines" ADD CONSTRAINT "supplier_return_lines_supplier_return_id_supplier_returns_id_fk" FOREIGN KEY ("supplier_return_id") REFERENCES "public"."supplier_returns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_return_lines" ADD CONSTRAINT "supplier_return_lines_order_line_id_order_lines_id_fk" FOREIGN KEY ("order_line_id") REFERENCES "public"."order_lines"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_return_lines" ADD CONSTRAINT "supplier_return_lines_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_return_lots" ADD CONSTRAINT "supplier_return_lots_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_return_lots" ADD CONSTRAINT "supplier_return_lots_supplier_return_line_id_supplier_return_lines_id_fk" FOREIGN KEY ("supplier_return_line_id") REFERENCES "public"."supplier_return_lines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_return_lots" ADD CONSTRAINT "supplier_return_lots_lot_id_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."lots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_returns" ADD CONSTRAINT "supplier_returns_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_returns" ADD CONSTRAINT "supplier_returns_partner_id_partners_id_fk" FOREIGN KEY ("partner_id") REFERENCES "public"."partners"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_returns" ADD CONSTRAINT "supplier_returns_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_returns" ADD CONSTRAINT "supplier_returns_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_returns" ADD CONSTRAINT "supplier_returns_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_returns" ADD CONSTRAINT "supplier_returns_cancelled_by_users_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_return_credits_return_currency_key" ON "supplier_return_credits" USING btree ("supplier_return_id","currency");--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_return_lines_return_variant_key" ON "supplier_return_lines" USING btree ("supplier_return_id","variant_id");--> statement-breakpoint
CREATE INDEX "supplier_return_lines_org_order_line_idx" ON "supplier_return_lines" USING btree ("organization_id","order_line_id") WHERE "supplier_return_lines"."order_line_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_return_lots_line_lot_key" ON "supplier_return_lots" USING btree ("supplier_return_line_id","lot_id");--> statement-breakpoint
CREATE INDEX "supplier_return_lots_org_lot_idx" ON "supplier_return_lots" USING btree ("organization_id","lot_id");--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_returns_org_number_key" ON "supplier_returns" USING btree ("organization_id","number");--> statement-breakpoint
CREATE INDEX "supplier_returns_number_trgm_idx" ON "supplier_returns" USING gin ("organization_id","number" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "supplier_returns_supplier_return_number_trgm_idx" ON "supplier_returns" USING gin ("organization_id","supplier_return_number" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "supplier_returns_org_order_idx" ON "supplier_returns" USING btree ("organization_id","order_id") WHERE "supplier_returns"."order_id" is not null;--> statement-breakpoint
CREATE INDEX "supplier_returns_org_status_idx" ON "supplier_returns" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "supplier_returns_org_partner_idx" ON "supplier_returns" USING btree ("organization_id","partner_id");--> statement-breakpoint
ALTER TABLE "document_numbering" ADD CONSTRAINT "document_numbering_document_type_check" CHECK ("document_numbering"."document_type" in ('invoice', 'credit_note', 'return_authorization', 'sale_order', 'purchase_order', 'lot', 'supplier_return'));--> statement-breakpoint
ALTER TABLE "document_sequences" ADD CONSTRAINT "document_sequences_document_type_check" CHECK ("document_sequences"."document_type" in ('invoice', 'credit_note', 'return_authorization', 'sale_order', 'purchase_order', 'lot', 'supplier_return'));--> statement-breakpoint
-- Hand-written: supplier_returns has updated_at, so it gets the trigger.
CREATE TRIGGER supplier_returns_set_updated_at BEFORE UPDATE ON supplier_returns
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Hand-written: every organization's supplier return series at its
-- default, SR-000001 and never starting again, so raising a return always
-- reads a real row (ADR-073, amended by ADR-098); registration writes it
-- from here on, and the raise opens it for an organization the release
-- still serving registers while the deploy goes on. That release reads
-- each series it knows by name; its lookup, reading every prefix, finds
-- no kind for this one and passes over it.
INSERT INTO "document_numbering" ("organization_id", "document_type", "prefix", "digits", "reset")
SELECT o."id", 'supplier_return', 'SR-', 6, 'never'
FROM "organizations" AS o;
