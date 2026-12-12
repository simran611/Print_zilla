-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "ChatThreadStatus" AS ENUM ('OPEN', 'PENDING', 'RESOLVED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ChatSenderType" AS ENUM ('CUSTOMER', 'ADMIN', 'SYSTEM');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "FeedbackLeadType" AS ENUM ('LEAD', 'FEEDBACK', 'BULK_INQUIRY', 'SUPPORT');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "FeedbackLeadStatus" AS ENUM ('NEW', 'CONTACTED', 'QUALIFIED', 'RESOLVED', 'ARCHIVED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "PartnerConversionStatus" AS ENUM ('PENDING', 'APPROVED', 'PAID', 'CANCELLED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "chat_threads" (
  "id" UUID NOT NULL,
  "guest_token" VARCHAR(128),
  "user_id" UUID,
  "customer_name" VARCHAR(160) NOT NULL,
  "customer_phone" VARCHAR(32),
  "customer_email" VARCHAR(255),
  "subject" VARCHAR(200) NOT NULL,
  "channel" VARCHAR(40) NOT NULL DEFAULT 'WEB_CHAT',
  "status" "ChatThreadStatus" NOT NULL DEFAULT 'OPEN',
  "unread_admin_count" INTEGER NOT NULL DEFAULT 0,
  "last_message_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "chat_threads_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "chat_messages" (
  "id" UUID NOT NULL,
  "thread_id" UUID NOT NULL,
  "sender_type" "ChatSenderType" NOT NULL,
  "sender_name" VARCHAR(160) NOT NULL,
  "body" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "feedback_leads" (
  "id" UUID NOT NULL,
  "type" "FeedbackLeadType" NOT NULL DEFAULT 'LEAD',
  "name" VARCHAR(160) NOT NULL,
  "phone" VARCHAR(32),
  "email" VARCHAR(255),
  "company_or_city" VARCHAR(160),
  "subject" VARCHAR(200) NOT NULL,
  "message" TEXT NOT NULL,
  "rating" INTEGER,
  "source_page" VARCHAR(200),
  "status" "FeedbackLeadStatus" NOT NULL DEFAULT 'NEW',
  "admin_notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "feedback_leads_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "partner_links" (
  "id" UUID NOT NULL,
  "partner_name" VARCHAR(160) NOT NULL,
  "partner_email" VARCHAR(255),
  "partner_phone" VARCHAR(32),
  "code" VARCHAR(64) NOT NULL,
  "target_path" VARCHAR(300) NOT NULL DEFAULT '/shop',
  "commission_percent" DECIMAL(5,2) NOT NULL DEFAULT 10.0,
  "customer_discount_percent" INTEGER NOT NULL DEFAULT 0,
  "clicks_count" INTEGER NOT NULL DEFAULT 0,
  "conversions_count" INTEGER NOT NULL DEFAULT 0,
  "total_sales_paise" INTEGER NOT NULL DEFAULT 0,
  "total_commission_paise" INTEGER NOT NULL DEFAULT 0,
  "paid_commission_paise" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "notes" TEXT,
  "last_click_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "partner_links_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "partner_conversions" (
  "id" UUID NOT NULL,
  "partner_link_id" UUID NOT NULL,
  "order_id" UUID,
  "order_number" VARCHAR(48) NOT NULL,
  "order_amount_paise" INTEGER NOT NULL,
  "commission_paise" INTEGER NOT NULL,
  "status" "PartnerConversionStatus" NOT NULL DEFAULT 'APPROVED',
  "note" VARCHAR(300),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "partner_conversions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "store_settings" (
  "id" VARCHAR(40) NOT NULL DEFAULT 'default',
  "store_name" VARCHAR(120) NOT NULL DEFAULT 'Print Zilla',
  "support_email" VARCHAR(255) NOT NULL DEFAULT 'concierge@printzilla.in',
  "support_phone" VARCHAR(40) NOT NULL DEFAULT '+91 22 4890 1122',
  "announcement_enabled" BOOLEAN NOT NULL DEFAULT true,
  "announcement_text" VARCHAR(300) NOT NULL DEFAULT 'Free insured express shipping on orders above ₹999 • Bambu Lab MakerWorld Catalog Live',
  "dispatch_promise_text" VARCHAR(200) NOT NULL DEFAULT 'Ready-to-ship within 24 hours',
  "price_per_gram_paise" INTEGER NOT NULL DEFAULT 500,
  "free_shipping_threshold_paise" INTEGER NOT NULL DEFAULT 99900,
  "standard_delivery_fee_paise" INTEGER NOT NULL DEFAULT 7900,
  "custom_quote_base_paise" INTEGER NOT NULL DEFAULT 14900,
  "cod_enabled" BOOLEAN NOT NULL DEFAULT true,
  "upi_enabled" BOOLEAN NOT NULL DEFAULT true,
  "card_enabled" BOOLEAN NOT NULL DEFAULT true,
  "auto_sync_enabled" BOOLEAN NOT NULL DEFAULT true,
  "makerworld_only_mode" BOOLEAN NOT NULL DEFAULT true,
  "default_sync_limit" INTEGER NOT NULL DEFAULT 24,
  "maintenance_mode" BOOLEAN NOT NULL DEFAULT false,
  "order_alert_email" VARCHAR(255) NOT NULL DEFAULT 'ops@printzilla.in',
  "low_rating_alert_threshold" INTEGER NOT NULL DEFAULT 3,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "store_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "chat_threads_status_last_message_at_idx" ON "chat_threads"("status", "last_message_at");
CREATE INDEX IF NOT EXISTS "chat_threads_guest_token_idx" ON "chat_threads"("guest_token");
CREATE INDEX IF NOT EXISTS "chat_threads_user_id_idx" ON "chat_threads"("user_id");
CREATE INDEX IF NOT EXISTS "chat_messages_thread_id_created_at_idx" ON "chat_messages"("thread_id", "created_at");
CREATE INDEX IF NOT EXISTS "feedback_leads_status_created_at_idx" ON "feedback_leads"("status", "created_at");
CREATE INDEX IF NOT EXISTS "feedback_leads_type_created_at_idx" ON "feedback_leads"("type", "created_at");
CREATE UNIQUE INDEX IF NOT EXISTS "partner_links_code_key" ON "partner_links"("code");
CREATE INDEX IF NOT EXISTS "partner_links_is_active_created_at_idx" ON "partner_links"("is_active", "created_at");
CREATE INDEX IF NOT EXISTS "partner_conversions_partner_link_id_created_at_idx" ON "partner_conversions"("partner_link_id", "created_at");

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chat_messages_thread_id_fkey') THEN
    ALTER TABLE "chat_messages"
      ADD CONSTRAINT "chat_messages_thread_id_fkey"
      FOREIGN KEY ("thread_id") REFERENCES "chat_threads"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'partner_conversions_partner_link_id_fkey') THEN
    ALTER TABLE "partner_conversions"
      ADD CONSTRAINT "partner_conversions_partner_link_id_fkey"
      FOREIGN KEY ("partner_link_id") REFERENCES "partner_links"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
