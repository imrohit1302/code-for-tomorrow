-- CreateEnum
CREATE TYPE "ChatMemberRole" AS ENUM ('ADMIN', 'MEMBER');

-- AlterTable
ALTER TABLE "chat_members"
  ADD COLUMN "role" "ChatMemberRole" NOT NULL DEFAULT 'MEMBER';
