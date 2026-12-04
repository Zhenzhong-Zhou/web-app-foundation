ALTER TABLE "stock_movements" DROP CONSTRAINT "stock_movements_reason_check";--> statement-breakpoint
ALTER TABLE "supplier_returns" ADD COLUMN "carrier" text;--> statement-breakpoint
ALTER TABLE "supplier_returns" ADD COLUMN "tracking_number" text;--> statement-breakpoint
ALTER TABLE "supplier_returns" ADD COLUMN "collected_by" text;--> statement-breakpoint
ALTER TABLE "supplier_returns" ADD COLUMN "shipped_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "supplier_returns" ADD COLUMN "shipped_by" uuid;--> statement-breakpoint
ALTER TABLE "supplier_returns" ADD COLUMN "undone_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "supplier_returns" ADD COLUMN "undone_by" uuid;--> statement-breakpoint
ALTER TABLE "supplier_returns" ADD COLUMN "undo_reason" text;--> statement-breakpoint
ALTER TABLE "supplier_returns" ADD CONSTRAINT "supplier_returns_shipped_by_users_id_fk" FOREIGN KEY ("shipped_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_returns" ADD CONSTRAINT "supplier_returns_undone_by_users_id_fk" FOREIGN KEY ("undone_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_reason_check" CHECK ("stock_movements"."reason" in ('receipt', 'shipment', 'transfer', 'adjustment', 'production', 'consumption', 'sample', 'return', 'lot_change', 'supplier_return'));--> statement-breakpoint
ALTER TABLE "supplier_returns" ADD CONSTRAINT "supplier_returns_shipped_shape_check" CHECK (("supplier_returns"."shipped_at" is null) = ("supplier_returns"."shipped_by" is null)
          and ("supplier_returns"."undone_at" is null) = ("supplier_returns"."undone_by" is null)
          and ("supplier_returns"."undone_at" is null) = ("supplier_returns"."undo_reason" is null)
          and ("supplier_returns"."undone_at" is null or "supplier_returns"."shipped_at" is not null)
          and ("supplier_returns"."status" not in ('sent', 'closed')
               or ("supplier_returns"."shipped_at" is not null and "supplier_returns"."undone_at" is null))
          and ("supplier_returns"."status" <> 'open'
               or "supplier_returns"."shipped_at" is null or "supplier_returns"."undone_at" is not null));