-- CreateEnum
CREATE TYPE "MediaRightsStatus" AS ENUM ('PENDING_REVIEW', 'VERIFIED', 'PROHIBITED', 'STUDIO_CREATED');

-- CreateEnum
CREATE TYPE "DescriptionSource" AS ENUM ('PENDING_REVIEW', 'GENERATED_ORIGINAL', 'VERIFIED_SOURCE');

-- AlterTable: makerworld_models
ALTER TABLE "makerworld_models"
  ADD COLUMN "canonical_license_name" VARCHAR(200),
  ADD COLUMN "license_deed_url" TEXT,
  ADD COLUMN "originals_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "has_contest" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "image_rights_status" "MediaRightsStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
  ADD COLUMN "description_rights_status" "MediaRightsStatus" NOT NULL DEFAULT 'PENDING_REVIEW';

-- AlterTable: products
ALTER TABLE "products"
  ADD COLUMN "image_rights_status" "MediaRightsStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
  ADD COLUMN "description_source" "DescriptionSource" NOT NULL DEFAULT 'GENERATED_ORIGINAL',
  ADD COLUMN "is_modified_print" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "modifications_note" VARCHAR(300);

-- AlterTable: product_images
ALTER TABLE "product_images"
  ADD COLUMN "rights_status" "MediaRightsStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
  ADD COLUMN "source_type" VARCHAR(32) NOT NULL DEFAULT 'MAKERWORLD',
  ADD COLUMN "rights_note" TEXT;
