-- CreateEnum
CREATE TYPE "StoreAnalyticsEventType" AS ENUM (
  'PAGE_VISIT',
  'PRODUCT_VIEW',
  'CATEGORY_CLICK',
  'SEARCH_QUERY',
  'ADD_TO_CART',
  'BUY_NOW',
  'WISHLIST_ADD',
  'CHECKOUT_START'
);

-- CreateTable
CREATE TABLE "store_visitors" (
  "id" UUID NOT NULL,
  "visitor_key" VARCHAR(128) NOT NULL,
  "user_id" UUID,
  "first_visit_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_visit_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "visit_count" INTEGER NOT NULL DEFAULT 1,
  "last_page" VARCHAR(200),

  CONSTRAINT "store_visitors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_analytics_events" (
  "id" UUID NOT NULL,
  "visitor_key" VARCHAR(128) NOT NULL,
  "user_id" UUID,
  "event_type" "StoreAnalyticsEventType" NOT NULL,
  "product_id" UUID,
  "product_name" VARCHAR(300),
  "category_slug" VARCHAR(120),
  "category_name" VARCHAR(120),
  "search_query" VARCHAR(200),
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "page_path" VARCHAR(200),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "store_analytics_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "store_visitors_visitor_key_key" ON "store_visitors"("visitor_key");
CREATE INDEX "store_visitors_first_visit_at_idx" ON "store_visitors"("first_visit_at");
CREATE INDEX "store_visitors_last_visit_at_idx" ON "store_visitors"("last_visit_at");

-- CreateIndex
CREATE INDEX "store_analytics_events_event_type_created_at_idx" ON "store_analytics_events"("event_type", "created_at");
CREATE INDEX "store_analytics_events_product_id_event_type_idx" ON "store_analytics_events"("product_id", "event_type");
CREATE INDEX "store_analytics_events_category_slug_event_type_idx" ON "store_analytics_events"("category_slug", "event_type");
CREATE INDEX "store_analytics_events_visitor_key_created_at_idx" ON "store_analytics_events"("visitor_key", "created_at");
