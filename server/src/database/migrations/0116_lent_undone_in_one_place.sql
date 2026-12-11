-- An undone hand-over has one home, lent_record_undone_hand_overs (ADR-099,
-- review 51, S41a): each record's last one undone, kept until now on the
-- record itself, is copied there, the record's own hand-over is cleared,
-- and the record's three undo columns go with their check clauses.
--
-- The drop is safe in one deploy: undone_at, undone_by and undo_reason
-- came with this branch (0104), and no release has read them. The release
-- still serving has no lent records at all.
INSERT INTO "lent_record_undone_hand_overs"
  ("organization_id", "lent_record_id", "handed_over_at", "handed_over_by",
   "received_by", "undone_at", "undone_by", "undo_reason")
SELECT "organization_id", "id", "handed_over_at", "handed_over_by",
  "received_by", "undone_at", "undone_by", "undo_reason"
FROM "lent_records"
WHERE "undone_at" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "lent_records" DROP CONSTRAINT "lent_records_handed_over_shape_check";--> statement-breakpoint
UPDATE "lent_records"
SET "from_location_id" = NULL, "handed_over_at" = NULL,
  "handed_over_by" = NULL, "received_by" = NULL
WHERE "undone_at" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "lent_records" DROP CONSTRAINT "lent_records_undone_by_users_id_fk";
--> statement-breakpoint
-- This branch's own column, read by no release (above).
-- squawk-ignore ban-drop-column
ALTER TABLE "lent_records" DROP COLUMN "undone_at";--> statement-breakpoint
-- This branch's own column, read by no release (above).
-- squawk-ignore ban-drop-column
ALTER TABLE "lent_records" DROP COLUMN "undone_by";--> statement-breakpoint
-- This branch's own column, read by no release (above).
-- squawk-ignore ban-drop-column
ALTER TABLE "lent_records" DROP COLUMN "undo_reason";--> statement-breakpoint
ALTER TABLE "lent_records" ADD CONSTRAINT "lent_records_handed_over_shape_check" CHECK (("lent_records"."handed_over_at" is null) = ("lent_records"."handed_over_by" is null)
          and ("lent_records"."handed_over_at" is null) = ("lent_records"."from_location_id" is null)
          and ("lent_records"."status" in ('lent', 'closed')) = ("lent_records"."handed_over_at" is not null));
