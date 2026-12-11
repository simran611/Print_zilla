-- Add product availability flag and real customer product reviews table
ALTER TABLE "products"
  ADD COLUMN IF NOT EXISTS "is_available" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS "product_reviews" (
  "id" UUID NOT NULL,
  "product_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "rating" INTEGER NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "comment" TEXT NOT NULL,
  "variant_label" VARCHAR(120),
  "is_verified_purchase" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "deleted_at" TIMESTAMP(3),

  CONSTRAINT "product_reviews_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "product_reviews_product_id_user_id_key"
  ON "product_reviews"("product_id", "user_id");

CREATE INDEX IF NOT EXISTS "product_reviews_product_id_created_at_idx"
  ON "product_reviews"("product_id", "created_at");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'product_reviews_product_id_fkey'
  ) THEN
    ALTER TABLE "product_reviews"
      ADD CONSTRAINT "product_reviews_product_id_fkey"
      FOREIGN KEY ("product_id") REFERENCES "products"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'product_reviews_user_id_fkey'
  ) THEN
    ALTER TABLE "product_reviews"
      ADD CONSTRAINT "product_reviews_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Ensure product ratings strictly reflect customer reviews (reset imported unreviewed ratings to 0)
UPDATE "products" SET "rating_avg" = 0 WHERE "review_count" = 0;
