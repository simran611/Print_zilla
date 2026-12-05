-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('CUSTOMER', 'ADMIN', 'SUPER_ADMIN');

-- CreateEnum
CREATE TYPE "CommercialVerificationStatus" AS ENUM ('VERIFIED', 'UNCERTAIN', 'PROHIBITED');

-- CreateEnum
CREATE TYPE "MakerWorldSyncStatus" AS ENUM ('ACTIVE', 'REMOVED_UPSTREAM', 'BLOCKED_LICENSE');

-- CreateEnum
CREATE TYPE "ProductPublishStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ImageCacheStatus" AS ENUM ('PENDING', 'CACHED', 'FAILED');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('ORDER_PLACED', 'PRINTING', 'QUALITY_INSPECTION', 'SHIPPED', 'DELIVERED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "PaymentMethodType" AS ENUM ('UPI', 'CARD', 'COD', 'NETBANKING');

-- CreateEnum
CREATE TYPE "SyncJobStatus" AS ENUM ('RUNNING', 'SUCCEEDED', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "full_name" VARCHAR(160) NOT NULL,
    "phone" VARCHAR(32),
    "role" "UserRole" NOT NULL DEFAULT 'CUSTOMER',
    "tier" VARCHAR(64) NOT NULL DEFAULT 'Standard',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "addresses" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "label" VARCHAR(32) NOT NULL DEFAULT 'Home',
    "full_name" VARCHAR(160) NOT NULL,
    "phone" VARCHAR(32) NOT NULL,
    "street" VARCHAR(500) NOT NULL,
    "landmark" VARCHAR(255),
    "city" VARCHAR(120) NOT NULL,
    "state" VARCHAR(120) NOT NULL,
    "pin_code" VARCHAR(16) NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "addresses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "image_url" TEXT,
    "parent_id" UUID,
    "makerworld_category_map" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "makerworld_models" (
    "id" UUID NOT NULL,
    "makerworld_model_id" VARCHAR(128) NOT NULL,
    "provider_source" VARCHAR(64) NOT NULL DEFAULT 'fetchlayer',
    "makerworld_url" TEXT NOT NULL,
    "design_title" VARCHAR(500) NOT NULL,
    "creator_name" VARCHAR(200) NOT NULL,
    "creator_url" TEXT,
    "license_type" VARCHAR(160) NOT NULL,
    "license_allows_commercial" BOOLEAN NOT NULL DEFAULT false,
    "commercial_verification_status" "CommercialVerificationStatus" NOT NULL DEFAULT 'UNCERTAIN',
    "is_exclusive_program" BOOLEAN NOT NULL DEFAULT false,
    "selected_profile_id" VARCHAR(128),
    "estimated_filament_g" DECIMAL(10,2),
    "estimated_print_time_min" INTEGER,
    "needs_ams" BOOLEAN NOT NULL DEFAULT false,
    "downloads_count" INTEGER NOT NULL DEFAULT 0,
    "likes_count" INTEGER NOT NULL DEFAULT 0,
    "rating_avg" DECIMAL(3,2) NOT NULL DEFAULT 0,
    "raw_payload" JSONB NOT NULL,
    "sync_status" "MakerWorldSyncStatus" NOT NULL DEFAULT 'ACTIVE',
    "last_synced_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "makerworld_models_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(255) NOT NULL,
    "makerworld_ref_id" UUID,
    "category_id" UUID NOT NULL,
    "name" VARCHAR(300) NOT NULL,
    "short_description" VARCHAR(500) NOT NULL,
    "description" TEXT NOT NULL,
    "base_material" VARCHAR(80) NOT NULL DEFAULT 'PLA+',
    "is_customizable" BOOLEAN NOT NULL DEFAULT false,
    "customization_hint" VARCHAR(300),
    "mrp_paise" INTEGER NOT NULL,
    "selling_price_paise" INTEGER NOT NULL,
    "discount_percent" INTEGER NOT NULL DEFAULT 0,
    "price_override_paise" INTEGER,
    "is_auto_priced" BOOLEAN NOT NULL DEFAULT true,
    "publish_status" "ProductPublishStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "is_featured_trending" BOOLEAN NOT NULL DEFAULT false,
    "is_bestseller" BOOLEAN NOT NULL DEFAULT false,
    "is_new_arrival" BOOLEAN NOT NULL DEFAULT false,
    "rating_avg" DECIMAL(3,2) NOT NULL DEFAULT 0,
    "review_count" INTEGER NOT NULL DEFAULT 0,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_images" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "source_url" TEXT NOT NULL,
    "cached_storage_key" TEXT,
    "cdn_url" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "cache_status" "ImageCacheStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_variants" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "sku" VARCHAR(120) NOT NULL,
    "size_label" VARCHAR(80) NOT NULL,
    "color_name" VARCHAR(80) NOT NULL,
    "color_hex" VARCHAR(16) NOT NULL,
    "material" VARCHAR(80) NOT NULL,
    "scale_multiplier" DECIMAL(6,3) NOT NULL DEFAULT 1.0,
    "price_delta_paise" INTEGER NOT NULL DEFAULT 0,
    "in_stock" BOOLEAN NOT NULL DEFAULT true,
    "stock_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pricing_rules" (
    "id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "category_id" UUID,
    "filament_cost_per_kg_paise" INTEGER NOT NULL,
    "waste_factor_percent" DECIMAL(5,2) NOT NULL DEFAULT 10.0,
    "machine_hourly_rate_paise" INTEGER NOT NULL,
    "electricity_kwh_rate_paise" INTEGER NOT NULL,
    "printer_wattage_watts" INTEGER NOT NULL DEFAULT 150,
    "labor_base_paise" INTEGER NOT NULL,
    "labor_per_hour_paise" INTEGER NOT NULL,
    "packaging_cost_paise" INTEGER NOT NULL,
    "target_margin_percent" DECIMAL(5,2) NOT NULL,
    "mrp_markup_percent" DECIMAL(5,2) NOT NULL DEFAULT 25.0,
    "min_selling_price_paise" INTEGER NOT NULL,
    "rounding_step_paise" INTEGER NOT NULL DEFAULT 1000,
    "fallback_filament_g" DECIMAL(8,2) NOT NULL DEFAULT 85.0,
    "fallback_print_time_min" INTEGER NOT NULL DEFAULT 180,
    "is_default_global" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pricing_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_price_breakdowns" (
    "product_id" UUID NOT NULL,
    "pricing_rule_id" UUID NOT NULL,
    "material_cost_paise" INTEGER NOT NULL,
    "machine_electricity_paise" INTEGER NOT NULL,
    "labor_cost_paise" INTEGER NOT NULL,
    "packaging_cost_paise" INTEGER NOT NULL,
    "calculated_cost_paise" INTEGER NOT NULL,
    "calculated_selling_paise" INTEGER NOT NULL,
    "used_fallback_specs" BOOLEAN NOT NULL DEFAULT false,
    "calculated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_price_breakdowns_pkey" PRIMARY KEY ("product_id")
);

-- CreateTable
CREATE TABLE "carts" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "guest_token" VARCHAR(128),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "carts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cart_items" (
    "id" UUID NOT NULL,
    "cart_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "variant_id" UUID,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "custom_note" VARCHAR(500),
    "saved_for_later" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "order_number" VARCHAR(32) NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'ORDER_PLACED',
    "payment_status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "payment_method" "PaymentMethodType" NOT NULL,
    "subtotal_mrp_paise" INTEGER NOT NULL,
    "discount_paise" INTEGER NOT NULL,
    "delivery_fee_paise" INTEGER NOT NULL,
    "total_amount_paise" INTEGER NOT NULL,
    "shipping_address_snapshot" JSONB NOT NULL,
    "estimated_delivery_date" TIMESTAMP(3),
    "tracking_number" VARCHAR(120),
    "courier_name" VARCHAR(120),
    "admin_notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "product_id" UUID,
    "variant_id" UUID,
    "product_name_snapshot" VARCHAR(300) NOT NULL,
    "image_url_snapshot" TEXT,
    "size_snapshot" VARCHAR(80),
    "color_snapshot" VARCHAR(80),
    "material_snapshot" VARCHAR(80),
    "custom_note" VARCHAR(500),
    "quantity" INTEGER NOT NULL,
    "unit_mrp_paise" INTEGER NOT NULL,
    "unit_price_paise" INTEGER NOT NULL,
    "makerworld_model_id_snapshot" VARCHAR(128),
    "makerworld_url_snapshot" TEXT,
    "makerworld_profile_id_snapshot" VARCHAR(128),

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "provider" VARCHAR(40) NOT NULL,
    "provider_order_id" VARCHAR(160),
    "provider_payment_id" VARCHAR(160),
    "amount_paise" INTEGER NOT NULL,
    "currency" VARCHAR(8) NOT NULL DEFAULT 'INR',
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "raw_webhook_payload" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_status_history" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "from_status" "OrderStatus",
    "to_status" "OrderStatus" NOT NULL,
    "changed_by_user_id" UUID,
    "note" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog_sync_logs" (
    "id" UUID NOT NULL,
    "provider" VARCHAR(64) NOT NULL,
    "sync_type" VARCHAR(64) NOT NULL,
    "query_params" JSONB,
    "models_fetched" INTEGER NOT NULL DEFAULT 0,
    "models_created" INTEGER NOT NULL DEFAULT 0,
    "models_updated" INTEGER NOT NULL DEFAULT 0,
    "models_skipped_license" INTEGER NOT NULL DEFAULT 0,
    "credits_or_requests_used" INTEGER NOT NULL DEFAULT 0,
    "status" "SyncJobStatus" NOT NULL DEFAULT 'RUNNING',
    "error_message" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),

    CONSTRAINT "catalog_sync_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "addresses_user_id_idx" ON "addresses"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "categories_slug_key" ON "categories"("slug");

-- CreateIndex
CREATE INDEX "categories_is_active_display_order_idx" ON "categories"("is_active", "display_order");

-- CreateIndex
CREATE UNIQUE INDEX "makerworld_models_makerworld_model_id_key" ON "makerworld_models"("makerworld_model_id");

-- CreateIndex
CREATE INDEX "makerworld_models_commercial_verification_status_sync_statu_idx" ON "makerworld_models"("commercial_verification_status", "sync_status");

-- CreateIndex
CREATE INDEX "makerworld_models_last_synced_at_idx" ON "makerworld_models"("last_synced_at");

-- CreateIndex
CREATE UNIQUE INDEX "products_slug_key" ON "products"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "products_makerworld_ref_id_key" ON "products"("makerworld_ref_id");

-- CreateIndex
CREATE INDEX "products_publish_status_category_id_idx" ON "products"("publish_status", "category_id");

-- CreateIndex
CREATE INDEX "products_selling_price_paise_idx" ON "products"("selling_price_paise");

-- CreateIndex
CREATE INDEX "products_is_featured_trending_is_bestseller_is_new_arrival_idx" ON "products"("is_featured_trending", "is_bestseller", "is_new_arrival");

-- CreateIndex
CREATE INDEX "product_images_product_id_sort_order_idx" ON "product_images"("product_id", "sort_order");

-- CreateIndex
CREATE INDEX "product_images_cache_status_idx" ON "product_images"("cache_status");

-- CreateIndex
CREATE UNIQUE INDEX "product_variants_sku_key" ON "product_variants"("sku");

-- CreateIndex
CREATE INDEX "product_variants_product_id_idx" ON "product_variants"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "pricing_rules_category_id_key" ON "pricing_rules"("category_id");

-- CreateIndex
CREATE INDEX "pricing_rules_is_default_global_is_active_idx" ON "pricing_rules"("is_default_global", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "carts_user_id_key" ON "carts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "carts_guest_token_key" ON "carts"("guest_token");

-- CreateIndex
CREATE INDEX "cart_items_cart_id_idx" ON "cart_items"("cart_id");

-- CreateIndex
CREATE UNIQUE INDEX "orders_order_number_key" ON "orders"("order_number");

-- CreateIndex
CREATE INDEX "orders_user_id_created_at_idx" ON "orders"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "orders_status_created_at_idx" ON "orders"("status", "created_at");

-- CreateIndex
CREATE INDEX "order_items_order_id_idx" ON "order_items"("order_id");

-- CreateIndex
CREATE INDEX "payments_order_id_idx" ON "payments"("order_id");

-- CreateIndex
CREATE INDEX "payments_provider_order_id_idx" ON "payments"("provider_order_id");

-- CreateIndex
CREATE INDEX "order_status_history_order_id_created_at_idx" ON "order_status_history"("order_id", "created_at");

-- CreateIndex
CREATE INDEX "catalog_sync_logs_provider_started_at_idx" ON "catalog_sync_logs"("provider", "started_at");

-- AddForeignKey
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_makerworld_ref_id_fkey" FOREIGN KEY ("makerworld_ref_id") REFERENCES "makerworld_models"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pricing_rules" ADD CONSTRAINT "pricing_rules_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_price_breakdowns" ADD CONSTRAINT "product_price_breakdowns_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_price_breakdowns" ADD CONSTRAINT "product_price_breakdowns_pricing_rule_id_fkey" FOREIGN KEY ("pricing_rule_id") REFERENCES "pricing_rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "carts" ADD CONSTRAINT "carts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_cart_id_fkey" FOREIGN KEY ("cart_id") REFERENCES "carts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_changed_by_user_id_fkey" FOREIGN KEY ("changed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

