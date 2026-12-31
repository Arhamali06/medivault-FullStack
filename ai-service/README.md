# MediVault AI service

A Python FastAPI service. It reads the text in PDFs and photos (OCR), suggests the details of a record with our own
rules, writes summaries with a language model and answers questions about records (RAG). The website never calls it: only the backend does, after checking
who is asking.

## First setup

Needs Python 3.13. In this folder:

```powershell
py -3.13 -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m app.setup
```

The last command writes a random service key into `.env` and downloads the search model of the assistant once (134 MB,
into `models/`, which Git ignores). Git ignores that file; never share it. Then run `npm run setup:ai` in `backend/`, so
the backend knows the key too.

### Summaries and the assistant (optional)

Both need a language model. The standard one is `openai/gpt-oss-20b` at [Groq](https://console.groq.com/keys):

1. Create an account and a key there, and paste the key between the quotes of `LLM_API_KEY=""` in `.env`. No such line?
   Run `app.setup` again: it adds what is missing and changes nothing else. Never share the key.
2. In Groq's [data controls](https://console.groq.com/settings/data-controls) you can switch on Zero Data Retention.
3. Restart this service.

`LLM_URL` and `LLM_MODEL` choose another provider with the same kind of interface, or a model on this computer.
Without a key everything else works, the assistant says that it is not set up, and a summary fails with "Summaries are not set up yet."

## Commands

| Command | What it does |
| --- | --- |
| `.venv\Scripts\python -m app.try_file "C:\folder\report.pdf"` | Shows the text, the suggested details and what a language model may see of one file, without starting the service. Nothing is sent, unless you add `--summary` |
| `.venv\Scripts\python -m uvicorn app.main:app --port 8000` | Starts the service on this computer only |
| `.venv\Scripts\python -m pytest` | Runs the tests (about 1.5 minutes) |
| `.venv\Scripts\python -m tests.measure` | Measures how much is read right |
| `.venv\Scripts\python -m evaluation.run` | Shows the saved results of the accuracy test. `read` and `ask` after it measure what is missing |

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
  "is_complete": true,
  "passages": [{ "text": "Hemoglobin (Hb)    12.5    13.0 - 17.0    g/dL", "embedding": "..." }]
}
```

`passages` is what the assistant can search later. The backend stores it with the record.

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

## Answering a question (RAG)

`POST /ask` takes a question and the records it may use. The backend decides which ones those are; this service knows
nobody and stores nothing. The answer has parts, each with the ids of the records it comes from:

```json
{ "parts": [{ "text": "Your fasting glucose was 98 mg/dL, within the normal range.", "sources": ["rec-1"] }] }
```

1. **Prepare**, once per record: the text without private details is split into passages of about 600 letters. A table
   that is split repeats its column names. The search model `bge-small-en-v1.5` turns each passage into 384 numbers that
   say what it means. It runs on this computer.
2. **Search**: the question is compared with all passages by meaning (cosine similarity) and by words (BM25), and both
   rankings are joined (reciprocal rank fusion). "Latest" also counts the date. A question about everything uses the
   summaries first.
3. **Ask**: the best passages, at most 7,000 letters, go to the language model with the question. It may only use them,
   and must name the record of every sentence.
4. **Check**: a sentence is dropped when its record does not exist, does not hold its numbers, or does not support its
   "high", "low" or "normal". Sentences without a record may only explain a word: no numbers, nothing about the patient.

Our own code does five things without the model: it explains and checks doses such as `1+0+1`, it drops illnesses that the
paper does not name, it answers "is anything abnormal?" by comparing each result with its
printed range, it writes "were prescribed" instead of "are taking" for an old prescription, and it adds "ask your doctor
first" to questions about treatment.

`parts` is empty when the answer is not in the records. Extra problems: `SEARCH_OFF` (run `app.setup`) and `UNSURE`
(nothing was left after the check). `POST /passages` only prepares a record that was summarized before the assistant
existed.

All passages of a person are compared one by one, without a vector database. One person has a few hundred at most, which
takes milliseconds and misses nothing.

Limits: the search model knows English only. The checks do not find every wrong sentence. What they missed
in the accuracy test is in [the results](../docs/ai-accuracy.md).

## How well it reads

On two made-up papers (a lab report and a prescription), each as a PDF, a scan, a tilted photo and a sideways photo,
every letter and number was right. A larger test with 24 other papers also measured the details, the summaries and the
assistant: see [the results](../docs/ai-accuracy.md). All papers are clean and typed, so real ones will do worse. A scanned
page takes about 8 seconds on a laptop without a graphics card, or 16 when it has to be turned, and about 600 MB of memory.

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
| `app/doses.py` | Explains doses such as `1+0+1`, and checks what the model says about them |
| `app/illnesses.py` | Finds illnesses that the model names although the paper does not |
| `app/summarize.py` | Writes a summary |
| `app/ask.py` | Finds passages, answers a question and checks the answer |
| `app/passages.py`, `app/embed.py` | Splits a text, and turns text into numbers for the search |
| `app/llm.py` | Talks to the language model |
| `app/checks.py` | Compares sentences of the model with the document |
| `app/layout.py` | Puts found words back into lines and columns |
| `tests/samples.py` | Makes the papers for the tests. Never add a real one |
| `evaluation/` | The accuracy test: papers, questions, right answers and results |
