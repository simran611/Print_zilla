-- AlterTable: products
ALTER TABLE "products"
  ADD COLUMN "external_prints_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "is_functional_fit" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "source_profile_title" VARCHAR(300),
  ADD COLUMN "compatible_materials" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "plate_count" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "filament_color_count" INTEGER NOT NULL DEFAULT 1;

-- AlterTable: product_variants
ALTER TABLE "product_variants"
  ADD COLUMN "selling_price_paise" INTEGER,
  ADD COLUMN "source_profile_id" VARCHAR(128),
  ADD COLUMN "estimated_filament_g" DECIMAL(10,2),
  ADD COLUMN "estimated_print_time_min" INTEGER;
