"""Made-up medical papers with known text, so reading can be measured. No real patient is in them."""

import io

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

LAB_REPORT = """CITY CARE LABORATORY
Bhimber Road, Gujrat
COMPLETE BLOOD COUNT (CBC)
Patient: Sample Patient    Age: 34 Years
Report Date: 14-11-2026    Lab No: 48213
Test    Result    Unit    Normal Range
Hemoglobin    13.5    g/dL    12.0 - 16.0
WBC Count    7800    /uL    4000 - 11000
Platelet Count    245000    /uL    150000 - 400000
Fasting Glucose    98    mg/dL    70 - 100
Serum Creatinine    0.9    mg/dL    0.6 - 1.2
Total Cholesterol    187    mg/dL    < 200
Comment: All values are within the normal range."""

PRESCRIPTION = """DR. SAMPLE DOCTOR, MBBS, FCPS
Consultant Cardiologist
Date: 02-12-2026
Diagnosis: Hypertension
Tab. Amlodipine 5 mg    once daily    30 days
Tab. Atorvastatin 20 mg    at night    30 days
Cap. Omeprazole 20 mg    before breakfast    14 days
Advice: Low salt diet, walk 30 minutes daily.
Next visit: 02-01-2027"""

PAPERS = {"lab report": LAB_REPORT, "prescription": PRESCRIPTION}
COLUMNS = (90, 470, 720, 940)


def scan(text: str) -> Image.Image:
    """A clean A4 page at 150 dpi. Four spaces in the text start the next column of a table."""
    page = Image.new("RGB", (1240, 1754), "white")
    draw = ImageDraw.Draw(page)
    font = ImageFont.load_default(28)
    for row, line in enumerate(text.splitlines()):
        for column, words in zip(COLUMNS, line.split("    "), strict=False):
            draw.text((column, 110 + row * 62), words, fill=(25, 25, 35), font=font)
    return page


def photo(text: str) -> Image.Image:
    return photo_of(scan(text))


def photo_of(page: Image.Image, tilt: float = 4) -> Image.Image:
    """The page as a phone sees it: on a desk, tilted, darker at one side, a little out of focus."""
    page = page.rotate(tilt, expand=True, resample=Image.Resampling.BICUBIC, fillcolor=(120, 95, 70))
    desk = Image.new("RGB", (page.width + 160, page.height + 160), (120, 95, 70))
    desk.paste(page, (80, 80))
    shadow = (
        Image.linear_gradient("L").rotate(90).resize(desk.size).point(lambda value: 110 + value * 145 // 255)
    )
    dark = Image.composite(desk, ImageEnhance.Brightness(desk).enhance(0.35), shadow)
    return dark.filter(ImageFilter.GaussianBlur(1.1))


def as_file(picture: Image.Image, kind: str = "JPEG", **options: object) -> bytes:
    file = io.BytesIO()
    picture.save(file, kind, **options)
    return file.getvalue()


def text_pdf(*pages: str, extra: str = "", font: str = "Helvetica") -> bytes:
    """A PDF with real letters, like the ones laboratories email. `extra` is drawn first on every page."""
    objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "",
        f"<< /Type /Font /Subtype /Type1 /BaseFont /{font} >>",
    ]
    kids = []
    for text in pages:
        lines = [
            line.replace("\\", r"\\").replace("(", r"\(").replace(")", r"\)") for line in text.splitlines()
        ]
        shown = " ".join(f"({line}) Tj T*" for line in lines)
        stream = f"{extra} BT /F1 12 Tf 50 780 Td 20 TL {shown} ET"
        objects.append(f"<< /Length {len(stream)} >>\nstream\n{stream}\nendstream")
        objects.append(
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents {len(objects)} 0 R"
            " /Resources << /Font << /F1 3 0 R >> >> >>"
        )
        kids.append(f"{len(objects)} 0 R")
    objects[1] = f"<< /Type /Pages /Kids [{' '.join(kids)}] /Count {len(kids)} >>"
    body, places = "%PDF-1.4\n", []
    for number, content in enumerate(objects, 1):
        places.append(len(body))
        body += f"{number} 0 obj\n{content}\nendobj\n"
    table = "".join(f"{place:010} 00000 n \n" for place in places)
    size = len(objects) + 1
    end = f"xref\n0 {size}\n0000000000 65535 f \n{table}trailer\n<< /Size {size} /Root 1 0 R >>\n"
    end += f"startxref\n{len(body)}\n%%EOF"
    return (body + end).encode("latin-1")


def letter_by_letter_pdf(text: str, watermark: str) -> bytes:
    """Design programs place every letter on its own, column after column, over a big watermark."""
    places = []
    rows = [line.split("    ") for line in text.splitlines()]
    for column in range(max(map(len, rows))):
        for row, words in enumerate(rows):
            x = 40 + column * 135
            for letter in words[column] if column < len(words) else "":
                if letter != " ":
                    safe = "\\" + letter if letter in "()\\" else letter
                    places.append(f"BT /F1 7 Tf {x:.1f} {780 - row * 22} Td ({safe}) Tj ET")
                x += 4.5  # a letter of Courier is 4.2 wide at this size
    big = "".join(
        f"BT /F1 44 Tf {90 + number * 27} {535 - row * 46} Td ({letter}) Tj ET "
        for row in range(2)
        for number, letter in enumerate(watermark)
    )
    return text_pdf("", extra=f"0.9 g {big} 0 g " + " ".join(places), font="Courier")


def scanned_pdf(*pictures: Image.Image) -> bytes:
    return as_file(pictures[0], "PDF", save_all=True, append_images=list(pictures[1:]), resolution=150)
