CREATE TABLE "code_fact_fills" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"rule_version" integer NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"filled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "code_facts" (
	"organization_id" uuid NOT NULL,
	"variant_id" uuid NOT NULL,
	"listed" boolean NOT NULL,
	"usable" numeric(18, 4) NOT NULL,
	"coming" numeric(18, 4) NOT NULL,
	"still_needed" numeric(18, 4) NOT NULL,
	"position" numeric(18, 4) NOT NULL,
	"status" text,
	"expires_on_hand" date,
	"waits_for_cost" boolean NOT NULL,
	"true_through" date,
	"rule_version" integer NOT NULL,
	CONSTRAINT "code_facts_pkey" PRIMARY KEY("organization_id","variant_id"),
	CONSTRAINT "code_facts_status_check" CHECK ("code_facts"."status" in ('out', 'low', 'enough', 'discontinued'))
);
--> statement-breakpoint
CREATE TABLE "waiting_pools" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"variant_id" uuid NOT NULL,
	"lot_id" uuid,
	"waiting" integer NOT NULL,
	"rule_version" integer NOT NULL,
	CONSTRAINT "waiting_pools_org_variant_lot_key" UNIQUE NULLS NOT DISTINCT("organization_id","variant_id","lot_id"),
	CONSTRAINT "waiting_pools_waiting_positive_check" CHECK ("waiting_pools"."waiting" > 0)
);
--> statement-breakpoint
ALTER TABLE "code_fact_fills" ADD CONSTRAINT "code_fact_fills_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_facts" ADD CONSTRAINT "code_facts_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_facts" ADD CONSTRAINT "code_facts_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waiting_pools" ADD CONSTRAINT "waiting_pools_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waiting_pools" ADD CONSTRAINT "waiting_pools_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waiting_pools" ADD CONSTRAINT "waiting_pools_lot_id_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."lots"("id") ON DELETE cascade ON UPDATE no action;