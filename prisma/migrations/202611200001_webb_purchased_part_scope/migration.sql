ALTER TABLE "public"."webb_order_items" ADD COLUMN "requiredPartIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "public"."webb_purchases" ADD COLUMN "requiredPartIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
