-- CreateEnum
CREATE TYPE "CustomQuoteStatus" AS ENUM ('SUBMITTED', 'QUOTED', 'APPROVED', 'IN_PRODUCTION', 'COMPLETED');

-- CreateTable
CREATE TABLE "custom_print_quotes" (
    "id" UUID NOT NULL,
    "quote_number" VARCHAR(32) NOT NULL,
    "user_id" UUID,
    "guest_token" VARCHAR(128),
    "file_name" VARCHAR(255) NOT NULL,
    "stored_file_key" TEXT,
    "file_size_bytes" INTEGER NOT NULL DEFAULT 0,
    "material" VARCHAR(120) NOT NULL,
    "color_name" VARCHAR(80) NOT NULL,
    "size_label" VARCHAR(120) NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "instructions" TEXT,
    "estimated_unit_paise" INTEGER NOT NULL,
    "estimated_total_paise" INTEGER NOT NULL,
    "status" "CustomQuoteStatus" NOT NULL DEFAULT 'SUBMITTED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "custom_print_quotes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "custom_print_quotes_quote_number_key" ON "custom_print_quotes"("quote_number");

-- CreateIndex
CREATE INDEX "custom_print_quotes_user_id_created_at_idx" ON "custom_print_quotes"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "custom_print_quotes_guest_token_idx" ON "custom_print_quotes"("guest_token");

-- AddForeignKey
ALTER TABLE "custom_print_quotes" ADD CONSTRAINT "custom_print_quotes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
