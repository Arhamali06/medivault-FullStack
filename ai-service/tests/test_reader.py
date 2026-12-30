import io

import pytest
from PIL import Image
from pypdf import PdfReader, PdfWriter

from app.layout import Piece, join_lines
from app.reader import MAX_PAGES, UnreadableFile, read_file
from tests.measure import letters_right, numbers_right, rows_right
from tests.samples import (
    LAB_REPORT,
    PRESCRIPTION,
    as_file,
    letter_by_letter_pdf,
    photo,
    scan,
    scanned_pdf,
    text_pdf,
)


def changed_pdf(content: bytes, change) -> bytes:
    writer = PdfWriter(clone_from=PdfReader(io.BytesIO(content)))
    change(writer)
    file = io.BytesIO()
    writer.write(file)
    return file.getvalue()


def assert_read_well(real: str, read: str) -> None:
    assert letters_right(real, read) > 0.97
    assert numbers_right(real, read) == 1
    assert rows_right(real, read) > 0.85


@pytest.mark.parametrize("turn", [0, 90, 180, 270])
def test_reads_a_dark_tilted_phone_photo_however_it_was_held(turn):
    picture = photo(LAB_REPORT).rotate(turn, expand=True)
    (page,) = read_file(as_file(picture, quality=60)).pages
    assert page.method == "ocr"
    assert page.confidence > 0.9
    assert_read_well(LAB_REPORT, page.text)


def test_follows_the_direction_a_phone_saves_beside_the_photo():
    exif = Image.Exif()
    exif[0x0112] = 6  # "turn me a quarter to the right"
    content = as_file(scan("Hemoglobin 13.5 g/dL").rotate(90, expand=True), exif=exif)
    assert read_file(content).pages[0].text == "Hemoglobin 13.5 g/dL"


def test_joins_letters_that_were_placed_one_by_one_over_a_watermark():
    (page,) = read_file(letter_by_letter_pdf(LAB_REPORT, "samplelab")).pages
    assert page.method == "text"
    lines = page.text.splitlines()
    assert [line for line in lines if line != "samplelab"] == LAB_REPORT.splitlines()
    assert lines.count("samplelab") == 2


def test_uses_ocr_only_for_the_pages_that_need_it():
    writer = PdfWriter()
    for part in (text_pdf(PRESCRIPTION), scanned_pdf(scan(LAB_REPORT))):
        writer.append(io.BytesIO(part))
    file = io.BytesIO()
    writer.write(file)
    typed, scanned = read_file(file.getvalue()).pages
    assert (typed.number, typed.method, typed.confidence) == (1, "text", None)
    assert_read_well(PRESCRIPTION, typed.text)
    assert (scanned.number, scanned.method) == (2, "ocr")
    assert_read_well(LAB_REPORT, scanned.text)


def test_reads_a_scan_with_a_typed_footer():
    def stamp(writer: PdfWriter) -> None:
        footer = PdfReader(io.BytesIO(text_pdf("\n" * 25 + "City Care Laboratory, Bhimber Road, Gujrat")))
        writer.pages[0].merge_page(footer.pages[0])

    (page,) = read_file(changed_pdf(scanned_pdf(scan(LAB_REPORT)), stamp)).pages
    assert page.method == "ocr"
    assert rows_right(LAB_REPORT, page.text) > 0.85


def test_gives_no_text_for_a_picture_without_any():
    (page,) = read_file(as_file(Image.radial_gradient("L").resize((900, 900)), "PNG")).pages
    assert (page.text, page.confidence) == ("", 0)


def test_reads_black_letters_on_a_see_through_picture():
    picture = scan("Platelet Count 245000").convert("RGBA")
    picture.putalpha(picture.convert("L").point(lambda value: 255 - value))
    assert read_file(as_file(picture, "PNG")).pages[0].text == "Platelet Count 245000"


def test_says_when_a_pdf_has_a_password():
    content = changed_pdf(text_pdf("secret"), lambda writer: writer.encrypt("1234", algorithm="RC4-128"))
    with pytest.raises(UnreadableFile) as problem:
        read_file(content)
    assert problem.value.code == "PASSWORD"


def test_stops_after_the_first_pages_of_a_long_pdf():
    document = read_file(text_pdf(*[PRESCRIPTION] * (MAX_PAGES + 5)))
    assert document.page_count == MAX_PAGES + 5
    assert len(document.pages) == MAX_PAGES


def test_keeps_the_rows_of_a_table_together():
    def piece(text: str, left: float, top: float) -> Piece:
        return Piece(text, left, left + len(text) * 8, top, top + 16)

    column_by_column = [
        piece("Hemoglobin", 0, 0),
        piece("Glucose", 0, 30),
        piece("13.5", 200, 3),
        piece("98", 200, 28),
    ]
    assert join_lines(column_by_column) == "Hemoglobin    13.5\nGlucose    98"
    assert join_lines([]) == ""
