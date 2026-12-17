ALTER TABLE "document_numbering" DROP CONSTRAINT "document_numbering_document_type_check";--> statement-breakpoint
ALTER TABLE "document_sequences" DROP CONSTRAINT "document_sequences_document_type_check";--> statement-breakpoint
ALTER TABLE "lent_records" ALTER COLUMN "purpose" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "lent_records" ADD COLUMN "kind" text DEFAULT 'loan' NOT NULL;--> statement-breakpoint
ALTER TABLE "document_numbering" ADD CONSTRAINT "document_numbering_document_type_check" CHECK ("document_numbering"."document_type" in ('invoice', 'credit_note', 'return_authorization', 'sale_order', 'purchase_order', 'lot', 'supplier_return', 'lent_record', 'borrowed_record', 'consignment_record'));--> statement-breakpoint
ALTER TABLE "document_sequences" ADD CONSTRAINT "document_sequences_document_type_check" CHECK ("document_sequences"."document_type" in ('invoice', 'credit_note', 'return_authorization', 'sale_order', 'purchase_order', 'lot', 'supplier_return', 'lent_record', 'borrowed_record', 'consignment_record'));--> statement-breakpoint
ALTER TABLE "lent_records" ADD CONSTRAINT "lent_records_kind_check" CHECK ("lent_records"."kind" in ('loan', 'consignment'));--> statement-breakpoint
ALTER TABLE "lent_records" ADD CONSTRAINT "lent_records_kind_shape_check" CHECK (("lent_records"."kind" = 'loan') = ("lent_records"."purpose" is not null)
          and ("lent_records"."kind" = 'loan' or "lent_records"."partner_id" is not null));--> statement-breakpoint
-- Hand-written: every organization's consignment series at its default,
-- CSG-000001, never starting again, so raising a record always reads a
-- real row (ADR-073, amended by ADR-099's second amendment); registration
-- writes it from here on, and a raise opens the series for an
-- organization the release still serving registers while the deploy goes
-- on. That release reads each series it knows by name, and every lent
-- record it raises takes the column's default, a loan.
INSERT INTO "document_numbering" ("organization_id", "document_type", "prefix", "digits", "reset")
SELECT o."id", 'consignment_record', 'CSG-', 6, 'never'
FROM "organizations" AS o
ON CONFLICT DO NOTHING;
