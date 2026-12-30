import struct
import zlib

import pytest
from fastapi.testclient import TestClient

from app import main
from app.config import MAX_FILE_SIZE, MAX_WAITING, get_settings
from tests.samples import LAB_REPORT, as_file, scan, text_pdf

KEY = "only-for-these-tests-0123456789-abcdef"


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("AI_SERVICE_KEY", KEY)
    get_settings.cache_clear()
    with TestClient(main.app, headers={"X-Service-Key": KEY}) as client:
        yield client
    get_settings.cache_clear()


def code(answer) -> tuple[int, str]:
    return answer.status_code, answer.json()["error"]["code"]


def test_says_that_it_works(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_reads_a_pdf_and_a_picture(client):
    answer = client.post("/read", content=text_pdf(LAB_REPORT, "Page two")).json()
    assert answer["page_count"] == 2
    assert "Report Date: 14-11-2026" in answer["text"]
    assert answer["text"].endswith("\n\nPage two")
    assert answer["pages"][0]["method"] == "text"

    answer = client.post("/read", content=as_file(scan("Hemoglobin 13.5 g/dL"))).json()
    assert answer["text"] == "Hemoglobin 13.5 g/dL"
    assert answer["pages"][0]["method"] == "ocr"
    assert answer["pages"][0]["confidence"] > 0.9


def test_suggests_the_details_from_the_first_page(client):
    answer = client.post("/suggest", content=text_pdf(LAB_REPORT, "Date: 01-01-2026"))
    assert answer.json() == {
        "title": "Complete Blood Count (CBC)",
        "category": "BLOOD_TESTS",
        "record_date": "2026-11-14",
        "provider": "City Care Laboratory",
    }
    nothing = client.post("/suggest", content=text_pdf("Hello, this is only a letter to a friend of mine."))
    assert set(nothing.json().values()) == {None}
    assert code(client.post("/suggest", content=b"MZ a program")) == (415, "WRONG_TYPE")
    refused = client.post("/suggest", content=text_pdf("x"), headers={"X-Service-Key": "wrong"})
    assert code(refused) == (401, "WRONG_KEY")


@pytest.mark.parametrize("key", ["", "wrong", KEY + "x", "é"])
def test_needs_the_right_key(client, key):
    answer = client.post("/read", content=text_pdf("x"), headers={"X-Service-Key": key.encode()})
    assert code(answer) == (401, "WRONG_KEY")


def test_refuses_other_files(client):
    assert code(client.post("/read", content=b"")) == (422, "EMPTY")
    assert code(client.post("/read", content=b"MZ a program")) == (415, "WRONG_TYPE")
    assert code(client.post("/read", content=b"%PDF-1.4 nothing")) == (422, "DAMAGED")
    assert code(client.post("/read", content=b"\xff\xd8\xff nothing")) == (422, "DAMAGED")
    assert code(client.post("/read", content=b"x" * (MAX_FILE_SIZE + 1))) == (413, "TOO_LARGE")


def test_refuses_a_small_file_that_claims_to_be_a_huge_picture(client):
    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    size = struct.pack(">IIBBBBB", 50_000, 50_000, 8, 2, 0, 0, 0)
    picture = (
        b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", size) + chunk(b"IDAT", zlib.compress(b"")) + chunk(b"IEND", b"")
    )
    status, _ = code(client.post("/read", content=picture))
    assert status == 422


def test_does_not_let_too_many_wait(client, monkeypatch):
    monkeypatch.setattr(main.app.state, "waiting", MAX_WAITING + 1)
    assert code(client.post("/read", content=text_pdf("x"))) == (503, "BUSY")


def test_does_not_start_without_a_key(monkeypatch):
    monkeypatch.setenv("AI_SERVICE_KEY", "short")
    get_settings.cache_clear()
    with pytest.raises(ValueError, match="ai_service_key"), TestClient(main.app):
        pass
    get_settings.cache_clear()
