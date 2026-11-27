-- CreateEnum
CREATE TYPE "ChatType" AS ENUM ('DIRECT', 'GROUP');

-- AlterTable
ALTER TABLE "chats"
  ADD COLUMN "type" "ChatType" NOT NULL DEFAULT 'DIRECT',
  ADD COLUMN "name" VARCHAR(120),
  ALTER COLUMN "pair_key" DROP NOT NULL;
