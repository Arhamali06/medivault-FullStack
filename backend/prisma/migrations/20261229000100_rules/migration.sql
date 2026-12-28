-- Rules that schema.prisma cannot describe.

-- On Supabase this already exists (see prisma/supabase-setup.sql), so nothing happens here.
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- A visit holds its time while it is requested, confirmed or completed. Two people who book the same
-- time at the same moment can never both succeed, whatever the API does.
ALTER TABLE "Appointment"
  ADD CONSTRAINT "Appointment_time_valid" CHECK ("endsAt" > "startsAt"),
  ADD CONSTRAINT "Appointment_doctor_no_overlap" EXCLUDE USING gist (
    "doctorId" WITH =,
    tstzrange("startsAt", "endsAt") WITH &&
  ) WHERE ("status" IN ('REQUESTED', 'CONFIRMED', 'COMPLETED')),
  ADD CONSTRAINT "Appointment_patient_no_overlap" EXCLUDE USING gist (
    "patientId" WITH =,
    tstzrange("startsAt", "endsAt") WITH &&
  ) WHERE ("status" IN ('REQUESTED', 'CONFIRMED', 'COMPLETED'));

ALTER TABLE "WorkingHours"
  ADD CONSTRAINT "WorkingHours_valid"
  CHECK ("weekday" BETWEEN 0 AND 6 AND "fromMinute" >= 0 AND "fromMinute" < "toMinute" AND "toMinute" <= 1440);

ALTER TABLE "Doctor"
  ADD CONSTRAINT "Doctor_numbers_valid"
  CHECK ("experienceYears" >= 0 AND "fee" >= 0 AND "rating" BETWEEN 0 AND 5 AND "reviewCount" >= 0);

ALTER TABLE "MedicalRecord"
  ADD CONSTRAINT "MedicalRecord_size_valid" CHECK ("sizeBytes" >= 0);

-- The same email, licence or CNIC cannot be used twice by writing it with other capitals or dashes.
CREATE UNIQUE INDEX "User_email_normalized_key" ON "User" (lower("email"));
CREATE UNIQUE INDEX "Doctor_licenseNumber_normalized_key"
  ON "Doctor" (lower(regexp_replace("licenseNumber", '[^A-Za-z0-9]', '', 'g')));
CREATE UNIQUE INDEX "DoctorApplication_cnic_normalized_key"
  ON "DoctorApplication" (regexp_replace("cnic", '[^0-9]', '', 'g'));

-- Second lock behind "Express is the only way in": with row level security on and no policies, every
-- database user except the owner of the tables (the backend) sees nothing. Repeat this for new tables.
DO $$
DECLARE
  item record;
BEGIN
  FOR item IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tableowner = current_user LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', item.tablename);
  END LOOP;
END $$;
