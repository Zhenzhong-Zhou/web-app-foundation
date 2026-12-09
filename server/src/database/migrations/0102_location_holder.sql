ALTER TABLE "locations" ADD COLUMN "holder" text;--> statement-breakpoint
CREATE UNIQUE INDEX "locations_org_partner_holder_key" ON "locations" USING btree ("organization_id","partner_id") WHERE "locations"."holder" = 'partner';--> statement-breakpoint
CREATE UNIQUE INDEX "locations_org_own_people_holder_key" ON "locations" USING btree ("organization_id") WHERE "locations"."holder" = 'own_people';--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_holder_check" CHECK ("locations"."holder" is null or "locations"."holder" in ('partner', 'own_people'));--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_holder_is_site_check" CHECK ("locations"."holder" is null or ("locations"."type" = 'site' and not "locations"."is_available"));--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_holder_partner_check" CHECK ("locations"."holder" is null or ("locations"."holder" = 'partner') = ("locations"."partner_id" is not null));