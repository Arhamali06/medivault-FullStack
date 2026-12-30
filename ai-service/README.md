# MediVault AI service

A Python FastAPI service. It reads the text in PDFs and photos (OCR), suggests the details of a record with our own
rules and writes summaries with a language model. The assistant (RAG) comes later. The website never calls it: only the backend does, after checking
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

### Summaries (optional)

Summaries need a language model. The standard one is `openai/gpt-oss-20b` at [Groq](https://console.groq.com/keys):

1. Create an account and a key there, and paste the key between the quotes of `LLM_API_KEY=""` in `.env`. No such line?
   Run `app.setup` again: it adds what is missing and changes nothing else. Never share the key.
2. In Groq's [data controls](https://console.groq.com/settings/data-controls) you can switch on Zero Data Retention.
3. Restart this service.

`LLM_URL` and `LLM_MODEL` choose another provider with the same kind of interface, or a model on this computer.
Without a key everything else works, and a summary fails with "Summaries are not set up yet."

## Commands

| Command | What it does |
| --- | --- |
| `.venv\Scripts\python -m app.try_file "C:\folder\report.pdf"` | Shows the text, the suggested details and what a language model may see of one file, without starting the service. Nothing is sent, unless you add `--summary` |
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
- The file and its text are only held in memory, and never saved or written to the log. Reading sends nothing to the internet:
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

## Writing a summary

`POST /summarize` takes a file in the same way, and in the header `X-Private-Words` the words to remove, such as the name
of the patient (a JSON list in base64). The answer:

```json
{
  "summary": "This is a blood test. Your hemoglobin is below its normal range.",
  "findings": ["Hemoglobin (Hb): 12.5 g/dL, low (normal range 13.0 - 17.0)"],
  "is_complete": true
}
```

1. **Read** all pages, as above.
2. **Remove private details.** The top of a page is left out except headings, age, sex and the kind of sample. So are
   signatures, names after a title or label, phone numbers, emails, CNICs and the given words. When it is not clear where
   the medical part begins, nothing is sent (`UNCLEAR`).
3. **Ask the model** once, with at most 12,000 letters. `is_complete` is false when the document was longer.
4. **Check the answer.** A sentence with a number that is not in the document is dropped, and so is one that calls a
   result high, low or normal when it is not. Our own code compares each result with its printed range and adds the ones
   outside it, so a clear one is not missed.

Extra problems: `NO_TEXT`, `UNCLEAR`, `INVALID`, `LLM_OFF` (no key), `LLM_KEY` (wrong key), `LLM_BUSY` and `LLM_FAILED`.

Limits: removing private details is careful but not perfect, because names can stand anywhere and OCR can misread. The
checks find wrong numbers, not every wrong sentence. The tests use a pretend model. The real one was
tried on one sample report only, so its quality has not been measured yet.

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
| `app/redact.py` | Removes private details before a model sees the text |
| `app/results.py` | Compares a result with its normal range |
| `app/summarize.py` | Asks the model and checks its answer |
| `app/layout.py` | Puts found words back into lines and columns |
| `tests/samples.py` | Makes the papers for the tests. Never add a real one |
