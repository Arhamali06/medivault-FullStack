"""Draws the papers in different fonts, and makes a scan, a phone photo and a bad phone photo of each."""

import random

from PIL import Image, ImageDraw, ImageFilter, ImageFont

from evaluation.papers import PAPERS, Paper
from tests.samples import as_file, photo_of

FONTS = ["arial.ttf", "times.ttf", "calibri.ttf", "verdana.ttf", "georgia.ttf", "cour.ttf"]
"""Of Windows. On another computer the built-in font is used, and the numbers are a little different."""


def _font(name: str, size: int) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
    try:
        return ImageFont.truetype(name, size)
    except OSError:
        return ImageFont.load_default(size)


def draw(paper: Paper) -> Image.Image:
    """An A4 page at 150 dpi. Rows with the same number of columns below each other share their columns."""
    page = Image.new("RGB", (1240, 1754), "white")
    pen = ImageDraw.Draw(page)
    font = _font(FONTS[PAPERS.index(paper) % len(FONTS)], 26)
    rows = [line.split("    ") for line in paper.text.splitlines()]
    tables: list[list[list[str]]] = []
    for row in rows:
        if tables and len(tables[-1][0]) == len(row):
            tables[-1].append(row)
        else:
            tables.append([row])
    top = 100
    for table in tables:
        widths = [
            max(pen.textlength(cell, font=font) for cell in column) for column in zip(*table, strict=True)
        ]
        for row in table:
            left = 80.0
            for cell, width in zip(row, widths, strict=True):
                pen.text((left, top), cell, fill=(25, 25, 35), font=font)
                left += width + 60
            top += 56
    return page


def _bad_photo(page: Image.Image, seed: int) -> Image.Image:
    """Held at a slant, too far away, out of focus, with the grain of a dark room."""
    wide, high = page.size
    slant = (-90, -40, 0, high, wide, high + 30, wide + 60, -70)
    # Where each corner of the new picture comes from in the page
    page = page.transform(page.size, Image.Transform.QUAD, slant, Image.Resampling.BICUBIC, fillcolor="white")
    picture = photo_of(page, tilt=-6)
    picture.thumbnail((1300, 1300))
    picture = picture.filter(ImageFilter.GaussianBlur(0.6))
    chance = random.Random(seed)
    grain = Image.frombytes("L", picture.size, chance.randbytes(picture.width * picture.height))
    return Image.blend(picture, grain.convert("RGB"), 0.07)


def files_of(paper: Paper) -> dict[str, bytes]:
    page = draw(paper)
    return {
        "scan": as_file(page, quality=85),
        "photo": as_file(photo_of(page), quality=60),
        "bad photo": as_file(_bad_photo(page, PAPERS.index(paper)), quality=35),
    }
