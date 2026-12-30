-- What the assistant searches: parts of summarized documents, without names and contact details.
CREATE TABLE "RecordPassage" (
    "recordId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "embedding" BYTEA NOT NULL,

    CONSTRAINT "RecordPassage_pkey" PRIMARY KEY ("recordId","position")
);

ALTER TABLE "RecordPassage" ADD CONSTRAINT "RecordPassage_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "MedicalRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Only the backend reads it, never Supabase's public API.
ALTER TABLE "RecordPassage" ENABLE ROW LEVEL SECURITY;
