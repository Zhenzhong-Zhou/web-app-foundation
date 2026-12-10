CREATE TABLE "lent_record_undone_hand_overs" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"lent_record_id" uuid NOT NULL,
	"handed_over_at" timestamp with time zone NOT NULL,
	"handed_over_by" uuid NOT NULL,
	"received_by" text,
	"undone_at" timestamp with time zone NOT NULL,
	"undone_by" uuid NOT NULL,
	"undo_reason" text NOT NULL,
	CONSTRAINT "lent_record_undone_hand_overs_reason_not_blank_check" CHECK (length(btrim("lent_record_undone_hand_overs"."undo_reason")) > 0)
);
--> statement-breakpoint
ALTER TABLE "lent_record_undone_hand_overs" ADD CONSTRAINT "lent_record_undone_hand_overs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_undone_hand_overs" ADD CONSTRAINT "lent_record_undone_hand_overs_lent_record_id_lent_records_id_fk" FOREIGN KEY ("lent_record_id") REFERENCES "public"."lent_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_undone_hand_overs" ADD CONSTRAINT "lent_record_undone_hand_overs_handed_over_by_users_id_fk" FOREIGN KEY ("handed_over_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_undone_hand_overs" ADD CONSTRAINT "lent_record_undone_hand_overs_undone_by_users_id_fk" FOREIGN KEY ("undone_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lent_record_undone_hand_overs_org_record_idx" ON "lent_record_undone_hand_overs" USING btree ("organization_id","lent_record_id");