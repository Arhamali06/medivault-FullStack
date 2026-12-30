# MediVault AI service

A Python FastAPI service. It reads the text in PDFs and photos (OCR) and suggests the details of a record with our own
rules. Summaries and the assistant (RAG) come later. The website never calls it: only the backend does, after checking
who is asking.

## First setup

Needs Python 3.13. In this folder:

```powershell
py -3.13 -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m app.setup
```

The last command writes a random service key into `.env`. Git ignores that file; never share it. Then run `npm run setup:ai` in `backend/`, so
the backend knows the key too.

## Commands

| Command | What it does |
| --- | --- |
| `.venv\Scripts\python -m app.try_file "C:\folder\report.pdf"` | Shows the text and suggested details of one file, without starting the service |
| `.venv\Scripts\python -m uvicorn app.main:app --port 8000` | Starts the service on this computer only |
| `.venv\Scripts\python -m pytest` | Runs the tests (about 1.5 minutes) |
| `.venv\Scripts\python -m tests.measure` | Measures how much is read right |

## Reading a file

Send the file itself as the body of `POST /read`, with the key in the header `X-Service-Key`. The answer:

```json
{
  "page_count": 1,
  "text": "Hemoglobin    13.5    g/dL",
  "pages": [{ "number": 1, "text": "Hemoglobin    13.5    g/dL", "method": "ocr", "confidence": 0.98 }]
}
```

- A PDF page with real letters is read directly (`text`), which is exact and takes no time. A scan or photo goes through
  OCR (`ocr`). This is decided for every page.
- Table rows stay on one line, also when a PDF places every letter on its own or has a watermark. Tilted, sideways and upside-down photos are put straight first.
- Files up to 10 MB and the first 20 pages are read. One file is read at a time; when too many wait, the answer is 503.
- `text` is empty when there is none, such as on an X-ray.
- Problems come as `{"error": {"code": "...", "message": "..."}}`: `WRONG_KEY`, `WRONG_TYPE`, `TOO_LARGE`, `EMPTY`,
  `DAMAGED`, `PASSWORD` or `BUSY`.
- The file and its text are only held in memory, and never saved or written to the log. Nothing is sent to the internet:
  the OCR models (PP-OCRv6, run by RapidOCR) are part of the installed packages.

## Suggesting details

`POST /suggest` takes a file in the same way and answers with the details of the record. A field is `null` when the rules
are not sure, because an empty field is noticed and a wrong one may not be.

```json
{
  "title": "Complete Blood Count (CBC)",
  "category": "BLOOD_TESTS",
  "record_date": "2026-11-14",
  "provider": "City Care Laboratory"
}
```

| Field | Rule |
| --- | --- |
| Category | Words such as "discharge summary", "Tab." with a dose, "hemoglobin" or "X-ray". "Other" is never suggested |
| Date | The report date first, then the discharge, visit, plain, collection and printing date. Never a date of birth, a next visit or a day in the future. In 03/04/2026 the day comes first |
| Title | The first heading above the table that names a test or report |
| Hospital or lab | A name at the top with a word such as "hospital" or "laboratory"; on a prescription also the doctor |

Only the first page is read, so a scan does not take longer than needed. The rules know printed English papers only. The
patient sees every suggestion and confirms it before anything is saved.

## How well it reads

On two made-up papers (a lab report and a prescription), each as a PDF, a scan, a tilted photo and a sideways photo,
every letter and number was right. These are clean and typed, so real papers will do worse. A scanned page takes about
8 seconds on a laptop without a graphics card, or 16 when it has to be turned, and about 600 MB of memory.

Handwriting and Urdu have not been tested. Reading can go wrong, so a person must confirm every value.

## Files

| File | What is in it |
| --- | --- |
| `app/main.py` | The addresses of the service, the key and the limits |
| `app/reader.py` | Opens a PDF or picture and decides how to read each page |
| `app/ocr.py` | Text from a picture |
| `app/suggest.py` | The rules that suggest the details |
| `app/layout.py` | Puts found words back into lines and columns |
| `tests/samples.py` | Makes the papers for the tests. Never add a real one |
