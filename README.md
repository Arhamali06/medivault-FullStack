# MediVault

**AI-Powered Medical Records and Healthcare Coordination Platform.** Final Year Project, Department of Computer Science,
University of Gujrat (BSCS 2022-2026), by Arham Ali and Mirza Abubakar.

Patients keep their medical records in one place, book doctors and decide who may read what. Doctors manage their
appointments and read only what a patient shared. An administrator checks doctors before patients can find them.

## Folders

| Folder                                | What it is                                      | Status                            |
| ------------------------------------- | ----------------------------------------------- | --------------------------------- |
| [`frontend/`](frontend/README.md)     | React app: Patient, Doctor and Admin dashboards | Working, connected to the backend |
| [`backend/`](backend/README.md)       | REST API, database and permission checks        | Working                           |
| [`ai-service/`](ai-service/README.md) | OCR, summaries, RAG search and AI answers       | Works                             |
| [`docs/`](docs/README.md)             | Project report; later proposal, SRS, diagrams   | [Report](docs/project-report.md)  |

Each part has its own packages and its own private `.env` file. Never commit a `.env` file.

## Try it without any setup

Two terminals. This uses a temporary database with sample data, which is deleted afterwards.

```bash
cd backend
npm install
npm run db:generate
npm run dev:local  # prints the password of the test administrator, and every email instead of sending it
```

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

To see the details of an uploaded file being filled in, also start the AI service in a third terminal: see
[`ai-service/README.md`](ai-service/README.md). Without it, patients type the details and there are no summaries and no assistant.

To use Supabase instead, follow [`backend/README.md`](backend/README.md) and start it with `npm run dev`.

The demo accounts and all features are described in [`frontend/README.md`](frontend/README.md).

## Technology

| Part                 | Technology                                                                        |
| -------------------- | --------------------------------------------------------------------------------- |
| Front end            | React, TypeScript, Vite                                                           |
| Backend              | Node.js, Express, TypeScript, Prisma 7, Better Auth                               |
| Data                 | Supabase PostgreSQL, private file storage; pgvector later                         |
| AI service           | Python, FastAPI, RapidOCR (PP-OCRv6), bge-small embeddings, a language model at Groq |
| Hosting (planned)    | Vercel (front end), Railway (backend and AI service)                              |

The front end never talks to the database, the storage or the AI service directly. Every request goes through the backend,
which checks who may see what.
