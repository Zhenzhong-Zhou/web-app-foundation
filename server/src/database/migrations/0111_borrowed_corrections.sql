CREATE TABLE "borrowed_record_day_moves" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"borrowed_record_id" uuid NOT NULL,
	"from_day" date NOT NULL,
	"to_day" date NOT NULL,
	"reason" text NOT NULL,
	"moved_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "borrowed_record_day_moves_moved_check" CHECK ("borrowed_record_day_moves"."from_day" <> "borrowed_record_day_moves"."to_day"),
	CONSTRAINT "borrowed_record_day_moves_reason_not_blank_check" CHECK (length(btrim("borrowed_record_day_moves"."reason")) > 0)
);
--> statement-breakpoint
ALTER TABLE "borrowed_records" DROP CONSTRAINT "borrowed_records_status_check";--> statement-breakpoint
ALTER TABLE "borrowed_record_settlements" ADD COLUMN "undone_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "borrowed_record_settlements" ADD COLUMN "undone_by" uuid;--> statement-breakpoint
ALTER TABLE "borrowed_record_settlements" ADD COLUMN "undo_reason" text;--> statement-breakpoint
ALTER TABLE "borrowed_records" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "borrowed_records" ADD COLUMN "cancelled_by" uuid;--> statement-breakpoint
ALTER TABLE "borrowed_records" ADD COLUMN "cancel_reason" text;--> statement-breakpoint
ALTER TABLE "borrowed_record_day_moves" ADD CONSTRAINT "borrowed_record_day_moves_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrowed_record_day_moves" ADD CONSTRAINT "borrowed_record_day_moves_borrowed_record_id_borrowed_records_id_fk" FOREIGN KEY ("borrowed_record_id") REFERENCES "public"."borrowed_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrowed_record_day_moves" ADD CONSTRAINT "borrowed_record_day_moves_moved_by_users_id_fk" FOREIGN KEY ("moved_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "borrowed_record_day_moves_org_record_idx" ON "borrowed_record_day_moves" USING btree ("organization_id","borrowed_record_id");--> statement-breakpoint
ALTER TABLE "borrowed_record_settlements" ADD CONSTRAINT "borrowed_record_settlements_undone_by_users_id_fk" FOREIGN KEY ("undone_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrowed_records" ADD CONSTRAINT "borrowed_records_cancelled_by_users_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrowed_record_settlements" ADD CONSTRAINT "borrowed_record_settlements_undone_shape_check" CHECK (("borrowed_record_settlements"."undone_at" is null) = ("borrowed_record_settlements"."undone_by" is null)
          and ("borrowed_record_settlements"."undone_at" is null) = ("borrowed_record_settlements"."undo_reason" is null)
          and ("borrowed_record_settlements"."undo_reason" is null or length(btrim("borrowed_record_settlements"."undo_reason")) > 0));--> statement-breakpoint
ALTER TABLE "borrowed_records" ADD CONSTRAINT "borrowed_records_cancelled_shape_check" CHECK (("borrowed_records"."status" = 'cancelled') = ("borrowed_records"."cancelled_at" is not null)
          and ("borrowed_records"."cancelled_at" is null) = ("borrowed_records"."cancelled_by" is null)
          and ("borrowed_records"."cancelled_at" is null) = ("borrowed_records"."cancel_reason" is null)
          and ("borrowed_records"."cancel_reason" is null or length(btrim("borrowed_records"."cancel_reason")) > 0));--> statement-breakpoint
ALTER TABLE "borrowed_records" ADD CONSTRAINT "borrowed_records_status_check" CHECK ("borrowed_records"."status" in ('borrowed', 'closed', 'cancelled'));