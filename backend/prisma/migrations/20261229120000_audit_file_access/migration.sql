-- Opening or downloading a patient's file is written to the audit log.
ALTER TYPE "AuditKind" ADD VALUE 'RECORD_OPENED';

-- Never used: suspending has no end date, and nobody can sign in as somebody else.
ALTER TABLE "User" DROP COLUMN "banExpires";
ALTER TABLE "Session" DROP COLUMN "impersonatedBy";
