-- AlterTable users
ALTER TABLE "users"
  ALTER COLUMN "email" DROP NOT NULL,
  ADD COLUMN "phone_verified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "tamper_strike_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "blocked_until" TIMESTAMP(3),
  ADD COLUMN "permanently_banned" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "ban_reason" TEXT,
  ADD COLUMN "last_active_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "deleted_at" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "users_phone_key" ON "users"("phone");
CREATE INDEX IF NOT EXISTS "users_deleted_at_idx" ON "users"("deleted_at");

-- AlterTable soft-delete columns on existing tables
ALTER TABLE "addresses" ADD COLUMN "deleted_at" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "addresses_user_id_deleted_at_idx" ON "addresses"("user_id", "deleted_at");

ALTER TABLE "categories" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "makerworld_models" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "products" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "product_images" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "product_variants" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "cart_items" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "orders" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "custom_print_quotes" ADD COLUMN "deleted_at" TIMESTAMP(3);

-- CreateTable phone_otps
CREATE TABLE "phone_otps" (
    "id" UUID NOT NULL,
    "phone" VARCHAR(32) NOT NULL,
    "otp_hash" VARCHAR(255) NOT NULL,
    "purpose" VARCHAR(32) NOT NULL DEFAULT 'LOGIN',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "phone_otps_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "phone_otps_phone_created_at_idx" ON "phone_otps"("phone", "created_at");

-- CreateTable user_sessions
CREATE TABLE "user_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "device_id" VARCHAR(128) NOT NULL,
    "device_name" VARCHAR(160),
    "token_hash" VARCHAR(255) NOT NULL,
    "last_active_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "user_sessions_token_hash_key" ON "user_sessions"("token_hash");
CREATE INDEX "user_sessions_user_id_device_id_idx" ON "user_sessions"("user_id", "device_id");
CREATE INDEX "user_sessions_expires_at_idx" ON "user_sessions"("expires_at");

ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable security_violation_logs
CREATE TABLE "security_violation_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "ip_address" VARCHAR(80),
    "reason" TEXT NOT NULL,
    "endpoint" VARCHAR(255) NOT NULL,
    "strike_number" INTEGER NOT NULL,
    "action_taken" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "security_violation_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "security_violation_logs_user_id_created_at_idx" ON "security_violation_logs"("user_id", "created_at");

ALTER TABLE "security_violation_logs" ADD CONSTRAINT "security_violation_logs_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable push_subscriptions
CREATE TABLE "push_subscriptions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "device_id" VARCHAR(128),
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "push_subscriptions_endpoint_key" ON "push_subscriptions"("endpoint");
CREATE INDEX "push_subscriptions_user_id_deleted_at_idx" ON "push_subscriptions"("user_id", "deleted_at");

ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable notifications
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "body" TEXT NOT NULL,
    "type" VARCHAR(40) NOT NULL DEFAULT 'ORDER_UPDATE',
    "link_url" VARCHAR(300),
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "pushed_via_web_push" BOOLEAN NOT NULL DEFAULT false,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "notifications_user_id_is_read_deleted_at_created_at_idx"
  ON "notifications"("user_id", "is_read", "deleted_at", "created_at");

ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
