"""The MediVault AI service. Only the backend calls it, after it has checked who may see the file."""

import secrets
from contextlib import asynccontextmanager
from datetime import date
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from fastapi.security import APIKeyHeader
from pydantic import BaseModel

from app.config import MAX_FILE_SIZE, MAX_WAITING, get_settings
from app.reader import MAX_PAGES, Document, UnreadableFile, read_file
from app.suggest import Category, suggest


class Problem(Exception):
    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


class PageText(BaseModel):
    number: int
    text: str
    method: Literal["text", "ocr"]
    confidence: float | None


class FileText(BaseModel):
    page_count: int
    text: str
    """All pages that were read. Empty when there is no text, such as on an X-ray."""
    pages: list[PageText]


class Details(BaseModel):
    """Each one is null when the rules are not sure."""

    title: str | None
    category: Category | None
    record_date: date | None
    provider: str | None


@asynccontextmanager
async def lifespan(_: FastAPI):
    get_settings()  # stops at once when .env is missing, not at the first request
    yield


app = FastAPI(title="MediVault AI service", version="0.1.0", lifespan=lifespan)
app.state.waiting = 0


@app.exception_handler(Problem)
async def show_problem(_: Request, problem: Problem) -> JSONResponse:
    return JSONResponse({"error": {"code": problem.code, "message": problem.message}}, problem.status)


def check_key(
    key: Annotated[str | None, Depends(APIKeyHeader(name="X-Service-Key", auto_error=False))],
) -> None:
    right = get_settings().ai_service_key.get_secret_value()
    if not key or not secrets.compare_digest(key.encode(), right.encode()):
        raise Problem(401, "WRONG_KEY", "The service key is missing or wrong.")


async def _body(request: Request) -> bytes:
    """Read by hand, so a large file is stopped early and nothing is written to a temporary file."""
    content = bytearray()
    async for part in request.stream():
        content += part
        if len(content) > MAX_FILE_SIZE:
            raise Problem(413, "TOO_LARGE", "The file is larger than 10 MB.")
    if not content:
        raise Problem(422, "EMPTY", "The file is empty.")
    return bytes(content)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


FILE_AS_BODY = {
    "requestBody": {
        "required": True,
        "content": {"application/octet-stream": {"schema": {"type": "string", "format": "binary"}}},
    }
}


async def _read(request: Request, max_pages: int = MAX_PAGES) -> Document:
    content = await _body(request)
    if app.state.waiting > MAX_WAITING:
        raise Problem(503, "BUSY", "Too many files are being read. Try again in a minute.")
    app.state.waiting += 1
    try:
        return await run_in_threadpool(read_file, content, max_pages)
    except UnreadableFile as error:
        raise Problem(415 if error.code == "WRONG_TYPE" else 422, error.code, error.message) from error
    finally:
        app.state.waiting -= 1


@app.post("/read", dependencies=[Depends(check_key)], openapi_extra=FILE_AS_BODY)
async def read(request: Request) -> FileText:
    """Gives the text of a PDF, JPG or PNG. The file itself is the body of the request."""
    document = await _read(request)
    pages = [PageText(**vars(page)) for page in document.pages]
    text = "\n\n".join(page.text for page in pages if page.text)
    return FileText(page_count=document.page_count, text=text, pages=pages)


@app.post("/suggest", dependencies=[Depends(check_key)], openapi_extra=FILE_AS_BODY)
async def suggest_details(request: Request) -> Details:
    """Suggests the details of a record. Only the first page is read: they stand there, and it is quicker."""
    document = await _read(request, max_pages=1)
    return Details(**vars(suggest(document.pages[0].text if document.pages else "")))
