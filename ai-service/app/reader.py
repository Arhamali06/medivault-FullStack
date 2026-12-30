"""Gets the text out of an uploaded file. The file is only held in memory and never saved."""

import io
import time
from dataclasses import dataclass
from math import sin
from threading import Lock
from typing import Literal

import pypdfium2 as pdfium
import pypdfium2.raw as pdfium_raw
from PIL import Image, ImageOps

from app.layout import Piece, join_lines
from app.ocr import read_picture

MAX_PAGES = 20
MAX_PIXELS = 120_000_000
"""More than any phone photo. A tiny file can claim to be a huge picture and fill the memory."""
PICTURE_SIDE = 2000
"""Longest side in pixels. A bigger picture takes longer and is not read better."""

_one_at_a_time = Lock()
"""For one page: pdfium must not be used by two threads, and OCR already uses every core."""


class UnreadableFile(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass
class Page:
    number: int
    text: str
    method: Literal["text", "ocr"]
    """"text" = the letters were in the PDF; "ocr" = they were read from a picture."""
    confidence: float | None
    """Only for "ocr"."""


@dataclass
class Document:
    page_count: int
    """All pages of the file, also the ones that were not read."""
    pages: list[Page]


def read_file(content: bytes, max_pages: int = MAX_PAGES) -> Document:
    """Reads the first pages. Looks at the first bytes, because a name or type can say anything."""
    if content.startswith(b"%PDF-"):
        return _read_pdf(content, max_pages)
    if content.startswith((b"\xff\xd8\xff", b"\x89PNG\r\n\x1a\n")):
        with _one_at_a_time:
            return Document(1, [_ocr_page(1, _open_picture(content))])
    raise UnreadableFile("WRONG_TYPE", "Use a PDF, JPG or PNG file.")


def _ocr_page(number: int, picture: Image.Image) -> Page:
    found = read_picture(picture)
    return Page(number, found.text, "ocr", found.confidence)


def _open_picture(content: bytes) -> Image.Image:
    try:
        with Image.open(io.BytesIO(content), formats=["JPEG", "PNG"]) as picture:
            if picture.width * picture.height > MAX_PIXELS:
                raise UnreadableFile("TOO_LARGE", "This picture has too many pixels.")
            picture.draft("RGB", (PICTURE_SIDE, PICTURE_SIDE))  # opens a big JPEG smaller, to save memory
            upright = ImageOps.exif_transpose(picture)
            upright.thumbnail((PICTURE_SIDE, PICTURE_SIDE))
            if not upright.has_transparency_data:
                return upright.convert("RGB")
            see_through = upright.convert("RGBA")
            paper = Image.new("RGBA", see_through.size, "white")
            return Image.alpha_composite(paper, see_through).convert("RGB")
    except UnreadableFile:
        raise
    except Exception as error:  # a damaged file can fail in many ways
        raise UnreadableFile("DAMAGED", "This picture cannot be opened.") from error


def _read_pdf(content: bytes, max_pages: int) -> Document:
    try:
        with _one_at_a_time:
            pdf = pdfium.PdfDocument(content)
            count = len(pdf)
    except pdfium.PdfiumError as error:
        if getattr(error, "err_code", None) == pdfium_raw.FPDF_ERR_PASSWORD:
            raise UnreadableFile("PASSWORD", "This PDF is protected with a password.") from error
        raise UnreadableFile("DAMAGED", "This PDF cannot be opened.") from error
    try:
        pages = []
        for index in range(min(count, max_pages)):
            with _one_at_a_time:
                pages.append(_read_pdf_page(pdf, index))
            time.sleep(0.01)  # lets a short file go in between the pages of a long one
        return Document(count, pages)
    except pdfium.PdfiumError as error:
        raise UnreadableFile("DAMAGED", "This PDF cannot be opened.") from error
    finally:
        with _one_at_a_time:
            pdf.close()


def _read_pdf_page(pdf: pdfium.PdfDocument, index: int) -> Page:
    page = pdf[index]
    try:
        text = _letters_of(page)
        letters = _count_letters(text)
        # Little text beside a big picture is often only the letterhead of a scan.
        if letters >= 200 or (letters >= 30 and _picture_share(page) < 0.4):
            return Page(index + 1, text, "text", None)
        width, height = page.get_size()
        picture = page.render(scale=PICTURE_SIDE / max(width, height, 1)).to_pil().convert("RGB")
    finally:
        page.close()
    scanned = _ocr_page(index + 1, picture)
    if letters > _count_letters(scanned.text):
        return Page(index + 1, text, "text", None)
    return scanned


def _count_letters(text: str) -> int:
    """0 when the PDF hides which letters it shows: then the text is full of signs without meaning."""
    good = sum(sign.isalnum() for sign in text)
    strange = sum(sign == "\ufffd" or "\ue000" <= sign <= "\uf8ff" or sign < "\t" for sign in text)
    return 0 if strange > good / 5 else good


def _letters_of(page: pdfium.PdfPage) -> str:
    words = page.get_textpage()
    try:
        if page.get_rotation():
            return words.get_text_range().replace("\r\n", "\n").strip()
        level, turned = _words_of(words)
        return "\n".join(part for part in (join_lines(level), " ".join(turned)) if part)
    finally:
        words.close()


def _words_of(page: pdfium.PdfTextPage) -> tuple[list[Piece], list[str]]:
    """The words of a page with their places, and the words that are written at an angle.

    Many programs place every letter on its own. The order of the letters is still right, so a word ends
    where pdfium sees a space or where the next letter is somewhere else.
    """
    level: list[Piece] = []
    turned: list[str] = []
    word: Piece | None = None
    slanted = ""
    for index in range(page.count_chars()):
        sign = _sign(pdfium_raw.FPDFText_GetUnicode(page, index))
        is_turned = abs(sin(pdfium_raw.FPDFText_GetCharAngle(page, index))) > 0.05
        if slanted and (sign.isspace() or not is_turned):
            turned.append(slanted)
            slanted = ""
        if sign.isspace():
            word = None
        elif is_turned:
            slanted += sign
            word = None
        else:
            left, bottom, right, top = page.get_charbox(index, loose=True)
            letter = Piece(sign, left, right, -top, -bottom)  # PDF counts upwards
            if word and _continues(word, letter):
                word.text += sign
                word.right = max(word.right, right)
            else:
                word = letter
                level.append(word)
    return level, [*turned, slanted] if slanted else turned


def _sign(code: int) -> str:
    if code == 2:  # how pdfium marks a hyphen at the end of a line
        return "-"
    return "\ufffd" if 0xD800 <= code <= 0xDFFF else chr(code)


def _continues(word: Piece, letter: Piece) -> bool:
    height = max(word.height, 1)
    return abs(letter.middle - word.middle) < height / 2 and abs(letter.left - word.right) < height / 2


def _picture_share(page: pdfium.PdfPage) -> float:
    """How much of the page its biggest picture covers, from 0 to 1."""
    width, height = page.get_size()
    share = 0.0
    for item in page.get_objects(filter=[pdfium_raw.FPDF_PAGEOBJ_IMAGE]):
        left, bottom, right, top = item.get_bounds()
        share = max(share, (right - left) * (top - bottom) / max(width * height, 1))
    return share
