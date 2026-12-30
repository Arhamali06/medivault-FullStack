# MediVault backend

The REST API: Node.js, Express and TypeScript, with Prisma 7 on Supabase PostgreSQL. It is the only part of MediVault
that may reach the database and the stored files.

How it works is explained in the [project report](../docs/project-report.md).

## First setup

1. Run `npm install` in this folder, then `npm run db:generate`.
2. In Supabase, open **SQL Editor**, paste `prisma/supabase-setup.sql`, replace `CHANGE_THIS_PASSWORD` with a new
   password (20 or more letters and numbers) and run it. Do not save the password in the file.
3. In Supabase, open **Database > Settings > SSL Configuration** and download the certificate. Save it in this folder as
   `supabase-ca.crt`.
4. Copy `.env.example` to `.env`. In Supabase, click **Connect** and choose **Session pooler**. Copy the address into
   `DATABASE_URL`, then change the user from `postgres.` to `prisma.` and use the password of step 2.
5. Choose the password of the sample administrator in `SEED_ADMIN_PASSWORD`.
6. Run `npm run setup:secret`. It writes a random key for the session cookies into `.env`.
7. Create the tables with `npm run db:deploy`, then add the sample clinic with `npm run db:seed`.
8. For files: in Supabase, open **Project Settings > API Keys**, copy a **secret key** into `SUPABASE_SECRET_KEY` and the
   project address into `SUPABASE_URL`. Then run `npm run setup:storage`, which makes two private buckets and tests them.
   Without this step, files are kept in the folder `.files`.
9. For emails (sign-up codes and "Forgot password"): in a Google account, turn on **2-Step Verification** and make an
   **app password** at <https://myaccount.google.com/apppasswords>. Put the Gmail address into `SMTP_USER` and the app
   password into `SMTP_PASSWORD`. Then run `npm run setup:email`, which sends a test email to that address. Without this
   step nobody can sign up.
10. Start the API with `npm run dev` and open <http://localhost:4000/api/health>.

`.env` holds secrets. It is ignored by Git and must never be shared.

## Commands

| Command                 | What it does                                                       |
| ----------------------- | ------------------------------------------------------------------ |
| `npm run dev`           | Starts the API and restarts it after a change                      |
| `npm run dev:local`     | Starts the API with a temporary database, without `.env`           |
| `npm run setup:storage` | Makes and tests the private buckets                                |
| `npm run setup:email`   | Sends a test email                                                 |
| `npm test`              | Runs the tests on a temporary database on this computer            |
| `npm run typecheck`     | Checks the types                                                   |
| `npm run build`         | Builds the API into `dist/`; `npm start` runs it                   |
| `npm run db:deploy`     | Runs the migrations that the database does not have yet            |
| `npm run db:seed`       | Adds the sample clinic to an empty database; it never deletes data |

## Folders

| Folder            | Contents                                             |
| ----------------- | ---------------------------------------------------- |
| `prisma/`         | Tables (`schema.prisma`), migrations and sample data |
| `scripts/`        | Local test server and setup                          |
| `src/config/`     | Settings from `.env`                                 |
| `src/lib/`        | Shared tools: database, log, errors                  |
| `src/middleware/` | Steps that every request goes through                |
| `src/modules/`    | One folder for each part of the API                  |
| `tests/`          | Tests; they never use Supabase                       |

## Rules the database enforces

- Two visits of one doctor, or of one patient, can never overlap.
- A share can only contain records of the patient who made it.
- An email address, PMDC licence or CNIC can only be used once, however it is written.
- Row level security is on for every table without any policy. Only the backend's own database user and the Supabase
  project owner can read them.

## On a public server

- Set `NODE_ENV=production`. Then the Supabase storage is required and cookies are only sent over HTTPS.
- The website and the API must share one address, because browsers do not send the cookie to another site: let Vercel
  forward `/api/*` to Railway, build the website with an empty `VITE_API_URL`, and set both `API_URL` and
  `FRONTEND_URL` to the address of the website.
- If the server blocks email ports, set `RESEND_API_KEY` and `EMAIL_FROM` instead of `SMTP_USER` and `SMTP_PASSWORD`.

The sample clinic is in `prisma/sample`. Never add real patient data or CNIC numbers.
