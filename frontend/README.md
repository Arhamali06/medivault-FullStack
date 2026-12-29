# MediVault front end

**AI-Powered Medical Records and Healthcare Coordination Platform.** Final Year Project, Department of Computer Science,
University of Gujrat (BSCS 2022-2026), by Arham Ali and Mirza Abubakar.

Patients keep their medical records in one place, book doctors and decide who may read what. Doctors manage their
appointments and read only what a patient shared. An administrator checks doctors before patients can find them.

> This folder is the website. It needs the [backend](../backend/README.md), which stores the data and checks every
> permission. Everything about sign-in, permissions and privacy is in the [project report](../docs/project-report.md).

## Contents

[Quick start](#quick-start) · [Users and demo accounts](#users-and-demo-accounts) ·
[What every feature does](#what-every-feature-does) ·
[Demo in five minutes](#demo-in-five-minutes) · [Known limits](#known-limits) · [For developers](#how-it-talks-to-the-backend)

## Quick start

Start the [backend](../README.md#try-it-without-any-setup) first, then run these commands in the `frontend/` folder.

```bash
npm install
npm run dev        # http://localhost:5173  ->  opens on the Login screen
npm run build      # type-check (tsc) + production build into dist/
npm run preview    # serve the production build locally
```

The website looks for the backend at `http://localhost:4000`. Set `VITE_API_URL` for another address.
Use a current Node LTS (Vite 8 needs Node 20.19+ / 22.12+).
Built with React 19, TypeScript, Vite, React Router and plain CSS. Icons and charts are our own SVG, without a library.

## Users and demo accounts

There are **three kinds of users**, each with their own dashboard, and **five demo accounts**:

| Role | Can do | Gets an account by |
| --- | --- | --- |
| Patient | Keep records, book doctors, share and revoke access | Sign Up (works at once) |
| Doctor | Answer requests, treat own patients, read shared records | Sign Up with documents, then approval by the Admin |
| Admin | Verify doctors, manage accounts, watch the platform | Created by us; there is no admin sign-up |

| Role    | Email                   | Password      | Opens      |
| ------- | ----------------------- | ------------- | ---------- |
| Patient | `patient@medivault.com` | `Patient@123` | `/patient` |
| Patient | `patient2@medivault.com` | `Patient@123` | `/patient` |
| Doctor  | `doctor@medivault.com`  | `Doctor@123`  | `/doctor`  |
| Doctor  | `doctor2@medivault.com` | `Doctor@123`  | `/doctor`  |
| Admin   | `admin@medivault.com`   | see below     | `/admin`   |

The password of the administrator is `SEED_ADMIN_PASSWORD` in `backend/.env`; `npm run dev:local` prints its own.

Everyone uses the same Login screen. The second patient and doctor exist to show that people only see their own data.
The email is case-insensitive. These sample accounts are defined in
[`backend/prisma/sample/accounts.ts`](../backend/prisma/sample/accounts.ts). Everybody can read their passwords, so remove
them before real people use MediVault.

The sample clinic has about 250 patients, 247 of them patients of the first doctor, with appointments placed around today's date.

## What every feature does

### Sign-in and sign-up

| Feature | What it does |
| --- | --- |
| Login | Checks email and password and opens the dashboard of that role. "Remember me" keeps the session. |
| Patient sign-up | Three steps with checks on every field. The account starts empty. |
| Doctor sign-up | Four steps, including CNIC, PMDC number and documents. The account waits for approval. |
| Approval status | A doctor who signs in is told if the application is waiting, sent back or rejected (with the reason). |
| Forgot password | Sends a link that works once, for one hour. Says so honestly when the server has no email service. |

### Patient (8 pages)

| Page | What it does |
| --- | --- |
| Overview | Next appointment, the coming week, number cards, health summary, recent records, quick actions. |
| My Medical Records | Upload PDF, JPG or PNG (up to 10 MB) with title, type and date. Search, filter, sort, preview, edit, download, delete. |
| Medical History | A timeline of records and visits, plus diagnoses, allergies and medications the patient enters. |
| Find Doctors | Search verified doctors by name or specialization, see their profile and free days, save favourites. |
| Appointments | Request a free time slot with a reason, follow the status, cancel. |
| Shared Records | Share chosen records with a doctor (view only, or view and download) until a date. Revoke any time. Answer or decline a doctor's request. |
| AI Medical Assistant | The chat screen. It answers that no AI service is connected; no medical answers are given. |
| Settings | Profile, emergency contact, password, light or dark theme, notifications, export and clear data. |

### Doctor (6 pages)

| Page | What it does |
| --- | --- |
| Overview | Today's schedule, next patient, new requests, activity and statistics. |
| Appointments | Accept, reject, reschedule, complete or cancel visits, mark a no-show, book a visit for an own patient. Weekly working hours, days off and vacation. |
| My Patients | Everyone whose appointment this doctor accepted, with visits and the doctor's own notes. |
| Patient Records | Only what a patient shared. The doctor can ask for a type of record and must give a reason. |
| AI Assistant | Prepared answers to common questions, and the Report Summarizer, which shows a *sample* summary of shared reports. |
| Settings | Professional profile and photo, password, theme, notifications, export. |

### Administrator (9 pages)

| Page | What it does |
| --- | --- |
| Overview | Numbers, growth chart, waiting applications, latest activity. |
| User Management | All patients and doctors: search, filter, edit contact details, suspend or reactivate one or many, export. |
| Doctor Management | Compare the documents with the application, use the checklist, then approve, reject with a reason or ask for documents again. |
| Patient Management | Patient accounts, without any medical data. |
| Appointments | Time, people and status of every appointment. The reason stays private. |
| System Activity | Audit log: who did what and when. Search, filter, export. |
| Notifications | New applications, new users and security events. |
| Reports & Analytics | Charts and four reports for a chosen period, as CSV or PDF (print). |
| Settings | Profile, password, theme, alerts, automatic sign-out. |

On every screen: light and dark theme, a phone layout with a bottom bar, search, notifications and keyboard use.

## Demo in five minutes

1. Sign in as the **patient**, open *Find Doctors*, and request an appointment with Dr. Ahmed Khan.
2. Sign in as the **doctor** (`doctor@medivault.com`) and accept it under *Appointments*.
3. Under *Patient Records*, choose the patient and ask for a type of record.
4. Sign in as the **patient** again, and share a record under *Shared Records > Requests*. The doctor can now open it. Revoke it, and it is gone.
5. Register a **new doctor** with sample files. Sign in as the **admin**, check the documents and approve. The new doctor can now sign in, and patients can find them.

## Known limits

- **No AI.** Assistant answers are prepared texts, and summaries are labelled samples. Files are not read.
- Sample records have no file, so only their details can be downloaded.
- The PMDC number is checked by the administrator by hand, on the PMDC website.
- Accounts cannot be deleted yet. The Terms and the Privacy Policy are placeholder texts.
- The chat is only kept until the page is closed.

More is listed in the [project report](../docs/project-report.md#9-what-is-not-done-yet).

---

The rest of this file is for developers.

## How it talks to the backend

- `services/api.ts` is the only file that sends requests.
- `services/clinic/clinicStore.ts` keeps what the server lets this person see, in memory. It loads the data again after
  every change, when the tab is opened again, and every minute.
- The other files in `services/clinic/` are the actions, such as `shareRecords`. They resolve to an error message or null.
- `access.ts` and `adminView.ts` prepare the data for the pages. They protect nothing; the server does.
- `routes/guards.tsx` only chooses which screen to show.
- `services/auth/` signs in and out. The session is a cookie that scripts cannot read.
- The browser stores the theme (`medivault-theme`) and, with "Remember me", the email address.

## Routes

| Path | Screen | Access |
| --- | --- | --- |
| `/` | redirect (Login or dashboard) | everyone |
| `/login`, `/signup`, `/signup/patient`, `/signup/doctor`, `/forgot-password`, `/reset-password`, `/doctor/pending`, `/doctor/documents` | Authentication | guests only |
| `/patient` | Overview | Patient |
| `/patient/records` `/history` `/doctors` `/appointments` `/shared` `/assistant` `/settings` | Dashboard pages | Patient |
| `/doctor` | Overview | Doctor |
| `/doctor/appointments` (`?tab=availability`, `?view=all`) `/patients` `/records` `/assistant` `/settings` | Dashboard pages | Doctor |
| `/admin` | Overview | Admin |
| `/admin/users` (`?status=Suspended`) `/doctors` (`?tab=pending`) `/patients` `/appointments` `/activity` `/notifications` `/analytics` `/settings` | Dashboard pages | Admin |

All URLs are constants in `src/routes/paths.ts`. Each dashboard has its own prefix, so pages with
the same name (such as `appointments`) do not collide.

## Project structure

```
src/
  assets/
    images/            dashboard images           (+ index.ts registry)
    auth/              login/sign-up illustrations and icons (+ index.ts)
  components/
    auth/              auth screen pieces; auth/ui/ = form primitives (TextField, Button, ...)
    patient/           dashboard components: icons, layout, modals, profile, ui
    doctor/            doctor components: layout, modals, ui (reuses patient Icon, Modal and Dropdown)
    admin/             admin components: layout, modals, ui (tables, charts; reuses doctor and patient parts)
  config/              roles.ts, preferences.ts (default settings), patientNavigation.ts, doctorNavigation.ts,
                       adminNavigation.ts, formOptions.ts, doctorDocuments.ts (documents and checklist)
  context/             AuthContext.tsx (session), AppStore.tsx (patient view), DoctorStore.tsx (doctor view),
                       AdminStore.tsx (admin view)
  data/                options, prepared assistant answers and the terms
  hooks/               useAuth, useForm, useDocumentTitle, useActionHandler, useLogoutRequest, ...
  layouts/             AuthLayout.tsx, PatientLayout.tsx, DoctorLayout.tsx, AdminLayout.tsx (wrap the store + shell)
  pages/
    auth/              Login, RoleSelection, Patient/Doctor registration, ForgotPassword, ResetPassword, DoctorPending, DoctorCorrection
    patient/           Overview, MedicalRecords, MedicalHistory, FindDoctors, Appointments, ...
    doctor/            Overview, Appointments (+ Availability), Patients, Records, AiAssistant, Settings
    admin/             Overview, Users, Doctors, Patients, Appointments, Activity, Notifications, Analytics, Settings
  routes/              AppRoutes.tsx, guards.tsx, paths.ts
  services/auth/       authService.ts (contract), apiAuthService.ts, index.ts
  services/clinic/     shared data and rules: clinicStore, access, appointments, records, requests, people, summarizer,
                       accounts, admin (admin actions), adminView
  styles/
    auth/              tokens, base, layout, forms, status
    patient/           global, interactions, responsive (shared by all dashboards)
    doctor/            doctor, responsive (every class starts with `d-` or is under `.doc`)
    admin/             admin (every class starts with `a-` or is under `.adm`)
    sidebar, look, phone, modern, dark        the shared look of all dashboards; App.tsx sets their order
  types/               auth.ts, clinic.ts (shared data), patient.ts, doctor.ts, admin.ts
  utils/               storage, classNames, passwordStrength, validation/
```

## Keeping the two designs from clashing

- The dashboard's element-level rules (`*`, `body`, `button`, `a`, `:focus-visible`, reduced-motion) are scoped to `body.mv-patient` with `:where()` (zero specificity, so cascade weights are
  unchanged). Every dashboard layout adds that class while mounted and removes it on unmount. Its Dropdown portals into
  `<body>`, which is why the scope is the body rather than `.app`.
- The auth reset is scoped to `.auth` the same way.
- The auth versions of `.btn`, `.card` and `.logo` are called `.mv-btn`, `.mv-card` and `.mv-logo`.
- Light and dark: one saved choice (`medivault-theme`, `utils/theme.ts`) for the sign-in screens and all three
  dashboards. Change it with the button on the sign-in screens or in Settings. Every color is a CSS variable with a
  light and a dark value, in `styles/patient/global.css` (dashboards) and `styles/auth/tokens.css` (sign-in screens),
  so new styles should use those variables. The dark theme's own gradients, buttons and pictures are in
  `styles/dark.css` and `assets/dark/`. Printed reports are always light.

## Rules

The backend enforces all of these.

- **Appointments:** a reason is required and a new appointment is *Requested*. Only the assigned doctor can accept
  (*Confirmed*) or reject it. A slot can be taken once, a patient can have one active appointment per doctor per day, and nobody can
  be in two places at the same time. A visit can be completed from its own day on, not before.
- **My Patients:** patients with at least one appointment that this doctor accepted. Completing or cancelling it, or
  rejecting a later request, does not remove the patient.
- **Record access:** association + the patient shared that record + the permission is active. Every list, search,
  preview, download and summary follows this. Being a patient of a doctor does not give access to records.
- **Record requests:** a doctor can ask a patient of theirs for types of records and must give a reason. The patient
  chooses which records to share, or declines. A request gives no access and does not show the doctor which records exist.
  One request can be open per doctor and patient; it expires when its appointment is over or cancelled.
- **AI Report Summarizer:** checks access again right before it summarizes. The output is a labelled sample; files are not read.
- **Medical history:** entries made by the patient are never marked as verified. A doctor sees them only while the
  patient shares "My medical history", with the same rules, expiry and revoking as records. Doctors can ask for it.
- **Doctor verification** can only be changed by an administrator, and a rejection needs a reason. Approving needs all
  required documents, a license that has not expired and a complete checklist. The PMDC register is checked by
  the administrator by hand; there is no automatic lookup. Verification and
  account status are separate. Patients only find and book doctors who are verified and not suspended.
- **Suspending** an account blocks signing in and deletes nothing. Existing appointments stay.
- **Identity documents:** the CNIC number and files belong to the application. Only the administrator can open them.
- **What an administrator sees:** accounts, applications, and the time and status of appointments. The server sends
  no records, diagnoses, prescriptions, allergies, or the reason and notes of a visit.
- **Audit log:** sign-ups, verification, account changes, appointments and sharing are logged with who, what and when,
  never with the title or content of a medical record.

## Notes

- `npm run build` runs `tsc --noEmit` first, so type errors fail the build.
- Three auth icons (`lock`, `medical-cross`, `pill`) are provided but not referenced by any screen yet.
