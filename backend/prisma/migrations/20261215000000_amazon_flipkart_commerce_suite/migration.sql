-- CreateEnum
CREATE TYPE "CouponDiscountType" AS ENUM ('PERCENT', 'FLAT');

-- CreateEnum
CREATE TYPE "OrderReturnType" AS ENUM ('CANCEL', 'RETURN', 'REPLACEMENT');

-- CreateEnum
CREATE TYPE "OrderReturnStatus" AS ENUM ('REQUESTED', 'APPROVED', 'REJECTED', 'COMPLETED');

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "coupon_code" VARCHAR(48),
ADD COLUMN     "coupon_discount_paise" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "gift_message" VARCHAR(300),
ADD COLUMN     "gstin" VARCHAR(24),
ADD COLUMN     "is_gift" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "product_reviews" ADD COLUMN     "helpful_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "photo_urls" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "reward_points" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "coupons" (
    "id" UUID NOT NULL,
    "code" VARCHAR(48) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "discount_type" "CouponDiscountType" NOT NULL DEFAULT 'PERCENT',
    "discount_value" INTEGER NOT NULL,
    "min_order_paise" INTEGER NOT NULL DEFAULT 0,
    "max_discount_paise" INTEGER,
    "max_uses" INTEGER,
    "used_count" INTEGER NOT NULL DEFAULT 0,
    "first_order_only" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_questions" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "user_id" UUID,
    "asker_name" VARCHAR(120) NOT NULL,
    "question" TEXT NOT NULL,
    "answer" TEXT,
    "answered_by" VARCHAR(120),
    "answered_at" TIMESTAMP(3),
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "helpful_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_return_requests" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "order_number" VARCHAR(32) NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "OrderReturnType" NOT NULL,
    "reason" VARCHAR(200) NOT NULL,
    "note" TEXT,
    "photo_url" TEXT,
    "status" "OrderReturnStatus" NOT NULL DEFAULT 'REQUESTED',
    "admin_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_return_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_alert_subscriptions" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "user_id" UUID,
    "email" VARCHAR(255),
    "phone" VARCHAR(32),
    "notified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_alert_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "coupons_code_key" ON "coupons"("code");

-- CreateIndex
CREATE INDEX "coupons_code_is_active_idx" ON "coupons"("code", "is_active");

-- CreateIndex
CREATE INDEX "product_questions_product_id_is_published_created_at_idx" ON "product_questions"("product_id", "is_published", "created_at");

-- CreateIndex
CREATE INDEX "order_return_requests_order_id_created_at_idx" ON "order_return_requests"("order_id", "created_at");

-- CreateIndex
CREATE INDEX "order_return_requests_status_created_at_idx" ON "order_return_requests"("status", "created_at");

-- CreateIndex
CREATE INDEX "stock_alert_subscriptions_product_id_notified_at_idx" ON "stock_alert_subscriptions"("product_id", "notified_at");

-- AddForeignKey
ALTER TABLE "product_questions" ADD CONSTRAINT "product_questions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_questions" ADD CONSTRAINT "product_questions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_return_requests" ADD CONSTRAINT "order_return_requests_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_return_requests" ADD CONSTRAINT "order_return_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_alert_subscriptions" ADD CONSTRAINT "stock_alert_subscriptions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_alert_subscriptions" ADD CONSTRAINT "stock_alert_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Default promotional coupons
INSERT INTO "coupons" ("id", "code", "title", "discount_type", "discount_value", "min_order_paise", "max_discount_paise", "first_order_only", "is_active", "updated_at")
VALUES
  ('00000000-0000-4000-8000-00000000c001', 'WELCOME10', 'First Order Welcome Offer (10% Off up to ₹250)', 'PERCENT', 10, 49900, 25000, true, true, CURRENT_TIMESTAMP),
  ('00000000-0000-4000-8000-00000000c002', 'PRINT100', 'Flat ₹100 Off on Orders Above ₹999', 'FLAT', 100, 99900, NULL, false, true, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;
