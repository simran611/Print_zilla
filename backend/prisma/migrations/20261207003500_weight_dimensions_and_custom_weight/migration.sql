-- Add MakerWorld size/height/nozzle/layer specs and customer custom weight support
ALTER TABLE "makerworld_models"
  ADD COLUMN IF NOT EXISTS "nozzle_diameter_mm" DECIMAL(6, 2),
  ADD COLUMN IF NOT EXISTS "layer_height_mm" DECIMAL(6, 3),
  ADD COLUMN IF NOT EXISTS "height_mm" DECIMAL(10, 2),
  ADD COLUMN IF NOT EXISTS "dimensions_text" VARCHAR(160);

ALTER TABLE "cart_items"
  ADD COLUMN IF NOT EXISTS "custom_weight_grams" INTEGER;

ALTER TABLE "order_items"
  ADD COLUMN IF NOT EXISTS "custom_weight_grams" INTEGER;
