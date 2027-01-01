# MediVault project report

State of 31 December 2026. The website, backend, database and file handling are finished and connected.
Of the AI part, reading uploaded files (OCR), suggesting their details, writing summaries and answering questions (RAG) works.

## 1. How the parts fit together

```
Browser (React website)
      │  HTTPS + session cookie
      ▼
Backend (Node.js, Express, TypeScript)   ← the only door; checks every request
      ├──► Supabase PostgreSQL   accounts, appointments, record details, permissions, audit log
      ├──► Private file storage  uploaded reports and doctors' documents
      └──► AI service (FastAPI)     reads a file (OCR), suggests its details, writes summaries, answers questions (RAG)
```

The website never talks to the database or the storage directly. It only shows what the backend sends. Changing the
website in the browser's developer tools therefore gives no extra access.

## 2. Backend

| Item | Used |
| --- | --- |
| Language and server | TypeScript, Node.js 22, Express 5 |
| Database access | Prisma 7 |
| Sign-in | Better Auth |
| Checking input | Zod, with the same rules as the forms |
| Uploads | Multer, in memory until the file has been checked |

Every request goes through the same steps:

1. Log it, without cookies, passwords or secret links.
2. Refuse too many requests.
3. For a change: refuse it unless it comes from the MediVault website.
4. Read the session and the user from the database.
5. Check the role, and for doctors the verification.
6. Check the input.
7. Check that this person may touch this one item.
8. Change the database. Steps that belong together succeed or fail together.

Code is in `backend/src/modules`, one folder per topic: `auth`, `applications`, `appointments`, `records`, `sharing`,
`assistant`, `people`, `admin` and `clinic`.

## 3. Database

Supabase PostgreSQL 17 in Singapore. It has **22 tables** (plus one that Prisma uses to remember migrations).

| Topic | Tables | Contents |
| --- | --- | --- |
| Sign-in | `User`, `Account`, `Session`, `Verification` | Person and role; password hash; who is signed in; reset links |
| Sign-up | `Signup` | Sign-ups that wait for the emailed code; deleted when finished or after a day |
| People | `Patient`, `Doctor`, `WorkingHours`, `SavedDoctor` | Profiles, working hours, favourite doctors |
| Doctor checks | `DoctorApplication`, `DoctorDocument` | CNIC, PMDC number, decision, list of documents |
| Visits | `Appointment` | Time, status, reason |
| Medical | `MedicalRecord`, `RecordPassage`, `HistoryEntry`, `CareNote` | Record details, passages for the assistant, history, the doctor's own notes |
| Sharing | `RecordShare`, `SharedRecord`, `RecordRequest` | Permissions, the records in them, doctors' requests |
| Follow-up | `Notification`, `DoctorActivity`, `AuditLog` | Messages, recent activity, who did what and when |

It holds sample data only: 252 patients, 13 doctors, 1 administrator, 354 appointments and 347 records.

The database itself also refuses mistakes, even if the backend had a bug:

- Two visits of one doctor, or of one patient, cannot overlap.
- A permission can only contain records of the patient who gives it.
- An email address, CNIC or PMDC number can be used once.

## 4. Authentication: who are you?

- **Where credentials are stored:** in the `Account` table, only as a salted **scrypt hash**. The password itself is not
  stored anywhere and cannot be read back, not even by us.
- **Sign-in:** the backend compares the hash, creates a row in `Session` and gives the browser a cookie.
- **The cookie** is signed, and `HttpOnly`, so scripts on the page cannot read it. On a public server it is only sent
  over HTTPS.
- **Length:** seven days with "Remember me", otherwise until the browser closes, and at most one day.
- **Ending it:** logging out deletes the session. Changing the password signs out all other devices; a reset by email or a
  suspension signs out everywhere.
- **Guessing:** eight sign-in attempts per minute from one address.
- **Signing up:** the form is kept in `Signup` and a random 6-digit code is emailed. Only the right code makes the account,
  so an address that does not exist or belongs to somebody else cannot be used. The code is stored as a hash, works for 10
  minutes and allows five tries; a new one can be sent after a minute.
- **Email:** sent through a Gmail account with an app password (`nodemailer`), or through Resend on a public server.
- **Google:** patients can use "Continue with Google" instead of the form. Google has already checked the address, so no
  code is needed; the dashboard then reminds them to add their phone number and other missing details. Only the name, the
  address and the Google account number are kept, no access to the Google account. Doctors and administrators are refused,
  because a doctor has to hand in documents. An existing patient is only connected when the address was checked before.
- **Accounts:** a patient can sign in after the code. A doctor then waits for approval. The administrator is created by us with a
  script; there is no sign-up for that role.

The browser keeps only the chosen theme, the email address with "Remember me", and the email address of a sign-up that
still waits for its code.

## 5. Authorization: what may you do?

| | Patient | Doctor (verified) | Administrator |
| --- | --- | --- | --- |
| Own profile and settings | Yes | Yes | Yes |
| Medical records | Own: everything | Only shared ones | **Never** |
| Medical history | Own | Only when shared | **Never** |
| Appointments | Own | Own | Time, people and status; not the reason |
| Doctors' documents | No | Sends own | Yes |
| Suspend accounts, verify doctors | No | No | Yes |
| Audit log | No | No | Yes |

A doctor can open a record only when **all** of these are true at that moment:

1. The doctor is verified and not suspended.
2. The doctor accepted an appointment with this patient at some time.
3. The patient shared exactly this record with this doctor.
4. The permission has not been revoked and has not expired.
5. For a download: the patient chose "View and Download".

This is checked again for every file. When a patient revokes access, the next attempt fails.

## 6. Uploaded files

| Files | Place | Who can open them | Limit |
| --- | --- | --- | --- |
| Medical records | Private bucket `medical-records` | The patient, and doctors with permission | 10 MB |
| Doctors' documents | Private bucket `doctor-documents` | The administrator | 5 MB each |

- The database stores only the details and the place of a file. The file itself is in the storage.
- The backend looks at the first bytes of a file. A text file renamed to `.pdf` is refused.
- Files are saved under random names, because a file name can say something medical.
- There are no public links. The backend checks permission and then sends the file itself; the browser may not keep a copy.
- Deleting a record deletes its file and all access to it.

### Suggested details

1. The patient chooses a file. The backend checks it and sends it to the [AI service](../ai-service/README.md).
2. The service reads the first page: letters from the PDF, or OCR for a scan or photo. Our own rules then suggest the
   title, category, date and hospital or lab. No language model is used.
3. The website fills these in, marks them "Found on the document" and asks "Are they correct?". What the patient has
   already typed is never replaced.
4. Only "Confirm and upload" saves the file. The AI service keeps nothing, and the text is not written to a log.

When the service is off, busy or not sure, the patient types the details.

### Summaries

1. The patient leaves "Write a summary with AI" ticked, or starts it later from the record. The record shows "Processing".
2. The upload does not wait. The backend works through the summaries one after the other, and goes on after a restart.
3. The AI service reads all pages, removes private details, and sends the rest to a language model
   (`openai/gpt-oss-20b` at Groq; provider and model are settings).
4. It drops sentences with numbers that are not in the document or with a wrong "high", "low" or "normal". Our own code
   compares the results with their printed ranges and adds those outside them.
5. The record becomes "Processed", or "Failed" with the reason and a button to try again. Doctors with permission see the
   same summary. Both read that it was written by AI and can be wrong.

### Assistant (RAG)

1. A patient asks about the own records; a doctor first chooses a patient. For every question the backend decides again
   which records may be used: the patient's own, or those shared with this doctor right now. The medical history is only
   used for a doctor when it is shared too.
2. Only records with the label "Processed" are used, because only for those did the patient agree to AI.
3. The AI service finds the fitting passages by meaning and by words. The language model at Groq answers from them only.
4. Every sentence is checked against the record it names. The website shows that record as a button.
5. Greetings, thanks and "what can you do?" get a fixed friendly reply from the website, and nothing is sent.
6. When the answer is not in the records, the assistant says so. Words such as "chest pain" show the emergency number
   1122 at once.

The passages of a record are saved without private details in the table `RecordPassage` and disappear with the record.
Questions and answers are not saved. A patient can switch the assistant off in Settings, also for doctors.

Both buckets are in the same Supabase project as the database (Singapore) and are private. A developer who has no
storage key in `backend/.env` works with the private folder `backend/.files` instead.

## 7. Privacy

- Every person receives only their own part of the data. Other patients' visits only appear as "this time is taken".
- A record that is not shared and a record that does not exist give a doctor the same answer.
- A doctor's request for records gives no access and does not show which records exist.
- For a summary or an answer, medical text goes to Groq in the USA. Names, contact details and ID numbers are removed first, but this
  cannot be perfect. The patient reads this and can leave the summary out. The file itself is never sent.
- The audit log says who opened whose record and when, but never the title or content. A question of a doctor to the
  assistant is logged too, without the question itself.
- The connection to the database is encrypted and its certificate is checked (TLS 1.3).
- Supabase's own public access is switched off, and row level security is on for every table.
- Secrets are only in `backend/.env`, which Git ignores.

## 8. What was tested

- **102 automated tests** pass on a temporary database: sign-up codes, sign-in, Google sign-in (with a pretend Google), roles, files, suggested details, summaries, the assistant, sharing, expiry, booking and settings.
- **196 automated tests** of the AI service pass: reading PDFs, scans and photos, the rules for the details, removing private
  details, search, and checking summaries and answers (with a pretend language model).
- **In the browser**, on a throw-away copy: sign-up of a patient and a doctor, approval with a correction in between,
  upload, sharing, revoking, booking, history, profile, password change and reset, clearing data and suspension.
- **Against Supabase:** health check, sign-in, loading a dashboard and signing out. A test file was uploaded, opened by the patient,
  refused to a doctor, shared, opened by that doctor, not downloadable with "View Only", and deleted with its file.
- **Accuracy of the AI:** on 24 made-up papers the rules found 74% of the details and a language model 93%. Reading was
  almost without mistakes. After fixes, the assistant gave the right facts for 20 of 20 questions. The full result, with its limits, is in [ai-accuracy.md](ai-accuracy.md).

Testing found one privacy mistake: the secret of a password-reset link was written to the server log. It is fixed, and a
test now guards it.

## 9. What is not done yet

| Open point | Effect |
| --- | --- |
| Email on a public server | Railway can block the ports Gmail needs. Then Resend and an own domain are needed |
| Accounts from before the email codes | Their addresses were never checked |
| Hosting | Runs only on a developer's computer |
| Backups | The free Supabase plan has none |
| Deleting an account | Not possible in the website; "Clear All Data" is |
| Virus scan | Files are checked for type, not for viruses |
| Specialization | A verified doctor can change it without a new check |
| Speed | A dashboard needs about 1.5 seconds from Pakistan. On the slow connection of the test, a file of 0.7 MB took 15 seconds to upload and about 10 to open. Hosting the backend in Singapore removes one of the two long trips |
| AI | The [AI service](../ai-service/README.md) was [measured on 24 made-up papers](ai-accuracy.md). A wrong dose, lost results and an invented illness were found and fixed, but others can still get through. Tesseract, handwriting, Urdu and real papers were not measured |

"View Only" removes the download, but nothing can stop a doctor from taking a photo of the screen.

**Use sample data only.** Real patient data also needs backups, a privacy policy and legal advice.
