# MediVault AI service

A Python FastAPI service. Today it reads the text in PDFs and photos (OCR). Filling in record details, summaries and
the assistant (RAG) come later. The website never calls it: only the backend will, after checking who may see a file.
The backend does not use it yet.

## First setup

Needs Python 3.13. In this folder:

```powershell
py -3.13 -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m app.setup
```

The last command writes a random service key into `.env`. Git ignores that file; never share it.

## Commands

| Command | What it does |
| --- | --- |
| `.venv\Scripts\python -m app.try_file "C:\folder\report.pdf"` | Shows the text of one file, without starting the service |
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
| `app/layout.py` | Puts found words back into lines and columns |
| `tests/samples.py` | Makes the papers for the tests. Never add a real one |
