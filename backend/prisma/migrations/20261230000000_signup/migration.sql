-- Sign-ups that wait for the code that was emailed to the person.
CREATE TABLE "Signup" (
  "id" TEXT NOT NULL,
  "role" "Role" NOT NULL,
  "email" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "details" JSONB NOT NULL,
  "documents" JSONB NOT NULL,
  "codeHash" TEXT NOT NULL,
  "codeSentAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "codeExpiresAt" TIMESTAMPTZ(3) NOT NULL,
  "codesSent" INTEGER NOT NULL DEFAULT 1,
  "tries" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "Signup_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Signup_email_idx" ON "Signup"("email");
CREATE INDEX "Signup_createdAt_idx" ON "Signup"("createdAt");

-- Like every table: nobody except the backend can read it.
ALTER TABLE "Signup" ENABLE ROW LEVEL SECURITY;
