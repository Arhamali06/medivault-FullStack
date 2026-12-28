# MediVault

**AI-Powered Medical Records and Healthcare Coordination Platform.** Final Year Project, Department of Computer Science,
University of Gujrat (BSCS 2022-2026), by Arham Ali and Mirza Abubakar.

Patients keep their medical records in one place, book doctors and decide who may read what. Doctors manage their
appointments and read only what a patient shared. An administrator checks doctors before patients can find them.

## Folders

| Folder                                | What it is                                      | Status                                      |
| ------------------------------------- | ----------------------------------------------- | ------------------------------------------- |
| [`frontend/`](frontend/README.md)     | React app: Patient, Doctor and Admin dashboards | Working, with sample data in the browser    |
| [`backend/`](backend/README.md)       | REST API, database and permission checks        | In progress: server, tables and sample data |
| [`ai-service/`](ai-service/README.md) | OCR, RAG search and AI answers                  | Not started                                 |
| [`docs/`](docs/README.md)             | Proposal, SRS and diagrams                      | Empty                                       |

Each part has its own packages and its own private `.env` file. Never commit a `.env` file.

## Run the front end

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

The demo accounts and all features are described in [`frontend/README.md`](frontend/README.md).

## Technology

| Part                 | Technology                                                                        |
| -------------------- | --------------------------------------------------------------------------------- |
| Front end            | React, TypeScript, Vite, TanStack Query (planned)                                 |
| Backend              | Node.js, Express, TypeScript, Prisma 7, Better Auth                               |
| Data (planned)       | Supabase PostgreSQL with pgvector, Supabase private storage                       |
| AI service (planned) | Python, FastAPI, Tesseract OCR, OpenCV, open-source embedding and language models |
| Hosting (planned)    | Vercel (front end), Railway (backend and AI service)                              |

The front end never talks to the database, the storage or the AI service directly. Every request goes through the backend,
which checks who may see what.
