-- Add printable 3D model file metadata to products & order items, plus external sync sources
ALTER TABLE "products"
  ADD COLUMN IF NOT EXISTS "print_file_name" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "print_file_storage_key" TEXT,
  ADD COLUMN IF NOT EXISTS "print_file_url" TEXT;

ALTER TABLE "order_items"
  ADD COLUMN IF NOT EXISTS "print_file_name_snapshot" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "print_file_url_snapshot" TEXT;

CREATE TABLE IF NOT EXISTS "sync_sources" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" VARCHAR(120) NOT NULL,
  "provider_type" VARCHAR(64) NOT NULL,
  "base_url" TEXT,
  "default_query" VARCHAR(200) NOT NULL DEFAULT '3d print',
  "is_enabled" BOOLEAN NOT NULL DEFAULT true,
  "last_synced_at" TIMESTAMP(3),
  "last_sync_note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sync_sources_pkey" PRIMARY KEY ("id")
);
