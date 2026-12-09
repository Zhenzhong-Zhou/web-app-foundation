CREATE TABLE "lent_record_day_moves" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"lent_record_id" uuid NOT NULL,
	"from_day" date NOT NULL,
	"to_day" date NOT NULL,
	"reason" text NOT NULL,
	"moved_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lent_record_day_moves_moved_check" CHECK ("lent_record_day_moves"."from_day" <> "lent_record_day_moves"."to_day"),
	CONSTRAINT "lent_record_day_moves_reason_not_blank_check" CHECK (length(btrim("lent_record_day_moves"."reason")) > 0)
);
--> statement-breakpoint
ALTER TABLE "lent_record_day_moves" ADD CONSTRAINT "lent_record_day_moves_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_day_moves" ADD CONSTRAINT "lent_record_day_moves_lent_record_id_lent_records_id_fk" FOREIGN KEY ("lent_record_id") REFERENCES "public"."lent_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_day_moves" ADD CONSTRAINT "lent_record_day_moves_moved_by_users_id_fk" FOREIGN KEY ("moved_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lent_record_day_moves_org_record_idx" ON "lent_record_day_moves" USING btree ("organization_id","lent_record_id");