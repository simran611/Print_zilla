-- AlterTable
ALTER TABLE "makerworld_models" ADD COLUMN     "allows_remixing" BOOLEAN,
ADD COLUMN     "commercial_evidence" JSONB,
ADD COLUMN     "license_note" TEXT,
ADD COLUMN     "media_rights_note" TEXT;

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "needs_spec_review" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "specs_source" VARCHAR(40) NOT NULL DEFAULT 'PROFILE';

