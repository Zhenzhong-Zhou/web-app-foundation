CREATE TABLE "lent_record_sale_lots" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"sale_id" uuid NOT NULL,
	"lent_record_line_id" uuid NOT NULL,
	"lot_id" uuid,
	"movement_id" uuid NOT NULL,
	"quantity" numeric(18, 4) NOT NULL,
	CONSTRAINT "lent_record_sale_lots_quantity_positive_check" CHECK ("lent_record_sale_lots"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "lent_record_sales" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" uuid NOT NULL,
	"lent_record_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"shipment_id" uuid NOT NULL,
	"report_number" text,
	"sold_through" date NOT NULL,
	"reported_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lent_record_sales_report_number_not_blank_check" CHECK ("lent_record_sales"."report_number" is null or length(btrim("lent_record_sales"."report_number")) > 0)
);
--> statement-breakpoint
ALTER TABLE "lent_record_sale_lots" ADD CONSTRAINT "lent_record_sale_lots_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_sale_lots" ADD CONSTRAINT "lent_record_sale_lots_sale_id_lent_record_sales_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."lent_record_sales"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_sale_lots" ADD CONSTRAINT "lent_record_sale_lots_lent_record_line_id_lent_record_lines_id_fk" FOREIGN KEY ("lent_record_line_id") REFERENCES "public"."lent_record_lines"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_sale_lots" ADD CONSTRAINT "lent_record_sale_lots_lot_id_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."lots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_sale_lots" ADD CONSTRAINT "lent_record_sale_lots_movement_id_stock_movements_id_fk" FOREIGN KEY ("movement_id") REFERENCES "public"."stock_movements"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_sales" ADD CONSTRAINT "lent_record_sales_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_sales" ADD CONSTRAINT "lent_record_sales_lent_record_id_lent_records_id_fk" FOREIGN KEY ("lent_record_id") REFERENCES "public"."lent_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_sales" ADD CONSTRAINT "lent_record_sales_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_sales" ADD CONSTRAINT "lent_record_sales_shipment_id_shipments_id_fk" FOREIGN KEY ("shipment_id") REFERENCES "public"."shipments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lent_record_sales" ADD CONSTRAINT "lent_record_sales_reported_by_users_id_fk" FOREIGN KEY ("reported_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "lent_record_sale_lots_movement_key" ON "lent_record_sale_lots" USING btree ("movement_id");--> statement-breakpoint
CREATE INDEX "lent_record_sale_lots_sale_idx" ON "lent_record_sale_lots" USING btree ("sale_id");--> statement-breakpoint
CREATE INDEX "lent_record_sale_lots_line_idx" ON "lent_record_sale_lots" USING btree ("lent_record_line_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lent_record_sales_order_key" ON "lent_record_sales" USING btree ("order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lent_record_sales_shipment_key" ON "lent_record_sales" USING btree ("shipment_id");--> statement-breakpoint
CREATE INDEX "lent_record_sales_record_idx" ON "lent_record_sales" USING btree ("lent_record_id");--> statement-breakpoint
CREATE INDEX "lent_record_sales_org_report_number_idx" ON "lent_record_sales" USING btree ("organization_id","report_number") WHERE "lent_record_sales"."report_number" is not null;