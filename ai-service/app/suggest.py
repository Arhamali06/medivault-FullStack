"""Our own rules that suggest the details of a record from its text. No model and no internet.

A field stays None when the rules are not sure: an empty field is noticed, a wrong one may not be.
"""

import re
from dataclasses import dataclass
from datetime import date
from typing import Literal

from app.layout import COLUMN

Category = Literal["BLOOD_TESTS", "PRESCRIPTIONS", "REPORTS", "DISCHARGE_SUMMARIES"]
"""The names the backend uses. There is no rule for "OTHER"; the patient chooses that."""


@dataclass
class Suggestion:
    title: str | None = None
    category: Category | None = None
    record_date: date | None = None
    provider: str | None = None


def suggest(text: str, today: date | None = None) -> Suggestion:
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    category = _category(text)
    return Suggestion(
        title=_title(lines, category),
        category=category,
        record_date=_record_date(lines, today or date.today()),
        provider=_provider(lines, category),
    )


def _any(*words: str) -> re.Pattern[str]:
    return re.compile(rf"\b(?:{'|'.join(words)})\b", re.IGNORECASE)


# --- Category ---------------------------------------------------------------------------------------

DISCHARGE = _any(r"discharge (?:summary|card|slip|certificate|report|note)", "date of discharge")
MEDICINE = re.compile(r"^\W*(?:\d+[.)]?\s*)?(?:tab|cap|syp|syr|inj|tablet|capsule|syrup)\b", re.I | re.M)
DOSE = _any(
    r"(?:once|twice|thrice|three times|\d times) (?:a day|daily)",
    r"(?:before|after) (?:breakfast|lunch|dinner|meals?|food)",
    "at (?:night|bedtime)",
    r"[01½]\s?[+-]\s?[01½]\s?[+-]\s?[01½]",
    "BD",
    "TDS",
    "TID",
    "QID",
)
PRESCRIPTION = _any("prescription", "Rx")
OTHER_SAMPLE = _any("sputum", "urine", "stool", "semen", "swab", "biopsy", "csf", "tissue")
BLOOD = _any(
    "cbc",
    "blood count",
    "blood (?:sugar|glucose|group|test)",
    "ha?emoglobin",
    "hba1c",
    "platelets?",
    "wbc",
    "rbc",
    "esr",
    "glucose",
    "creatinine",
    "urea",
    "bilirubin",
    "cholesterol",
    "triglycerides?",
    "lipid profile",
    "sgpt",
    "alt",
    "tsh",
    "ferritin",
    "vitamin (?:d|b12)",
    "liver function",
    "renal function",
    "thyroid",
)
SURE_BLOOD = _any("complete blood count", "cbc", "platelets?", "serum", "lipid profile", "hba1c")
REPORT = _any(
    "reports?",
    "x-?ray",
    "ultrasound",
    "sonography",
    "mri",
    "ct scan",
    "ecg",
    "echocardiogra(?:phy|m)",
    "radiology",
    "impression",
    "histopathology",
    "culture",
    "reference (?:range|value)",
    "normal range",
)


def _kinds(pattern: re.Pattern[str], text: str) -> int:
    return len({found.lower() for found in pattern.findall(text)})


def _category(text: str) -> Category | None:
    # In this order: a discharge summary also lists medicines, and a prescription can ask for tests.
    if DISCHARGE.search(text):
        return "DISCHARGE_SUMMARIES"
    medicines = len(MEDICINE.findall(text))
    if medicines and (medicines > 1 or DOSE.search(text) or PRESCRIPTION.search(text)):
        return "PRESCRIPTIONS"
    is_other_sample = OTHER_SAMPLE.search(text) and not SURE_BLOOD.search(text)
    if _kinds(BLOOD, text) >= 2 and not is_other_sample:
        return "BLOOD_TESTS"
    if REPORT.search(text):
        return "REPORTS"
    return "PRESCRIPTIONS" if PRESCRIPTION.search(text) else None


# --- Date -------------------------------------------------------------------------------------------

MONTHS = {
    name: number
    for number, name in enumerate(
        ("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"), 1
    )
}
MONTH = (
    r"(?P<{}>jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?"
    r"|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
)
YEAR = r"(?P<{}>(?:19|20)\d\d|\d\d)(?![\d:]|[.,]\d)"
DATE = re.compile(
    r"(?<![\d.,/-])(?:"
    r"(?P<y1>(?:19|20)\d\d)\s?[-/.]\s?(?P<m1>\d\d?)\s?[-/.]\s?(?P<d1>\d\d?)(?!\d)"
    rf"|(?P<d2>\d\d?)(?P<sign>\s?[-/.]\s?)(?P<m2>\d\d?)(?P=sign){YEAR.format('y2')}"
    rf"|(?P<d3>\d\d?)(?:st|nd|rd|th)?[\s,./-]*{MONTH.format('m3')}[\s,./'-]*{YEAR.format('y3')}"
    rf"|(?<![a-z]){MONTH.format('m4')}\.?\s*(?P<d4>\d\d?)(?:st|nd|rd|th)?[\s,]+(?P<y4>(?:19|20)\d\d)(?!\d)"
    r")",
    re.IGNORECASE,
)

NEVER = -1
LABELS: list[tuple[int, re.Pattern[str]]] = [
    (NEVER, re.compile(r"birth|\bd\.?o\.?b\b|next|follow|review|valid|expir|\bexp\b|\blmp\b|\bedd\b", re.I)),
    (0, re.compile(r"report(?:ed|ing)?\s*(?:date|on|time|at)|date of (?:the )?report|result date", re.I)),
    (1, re.compile(r"discharged?\b|date of discharge", re.I)),
    (2, re.compile(r"(?:visit|exam(?:ination)?|test|study|scan|consultation|prescription) date", re.I)),
    (
        4,
        re.compile(r"collect(?:ed|ion)|sampl(?:e|ing)|receiv(?:ed|ing)|regist(?:ered|ration)", re.I),
    ),
    (5, re.compile(r"print(?:ed)?|generated|admission|admitted|issued?", re.I)),
    (3, re.compile(r"\bdated?\b", re.I)),
]
"""Which date is the best one: lower is better. Rules without a clear label come last."""
NO_LABEL = 6


def _as_date(found: re.Match[str]) -> date | None:
    part = found.groupdict()
    year, month, day = next(
        (part[f"y{form}"], part[f"m{form}"], part[f"d{form}"]) for form in "1234" if part[f"y{form}"]
    )
    number = MONTHS.get(month[:3].lower()) or int(month)
    numbers = [int(year) + (2000 if len(year) == 2 else 0), number, int(day)]
    if month.isdigit() and number > 12:  # 11/14/2026; otherwise the day comes first, as in Pakistan
        numbers[1:] = numbers[:0:-1]
    try:
        return date(*numbers)
    except ValueError:
        return None


def _rank(label: str) -> int | None:
    """The label that stands closest before the date decides. A more exact one wins a tie."""
    best: tuple[int, int] | None = None
    for rank, pattern in LABELS:
        for found in pattern.finditer(label):
            if best is None or found.end() > best[0]:
                best = (found.end(), rank)
    return best[1] if best else None


def _labels_above(line: str, count: int) -> list[int | None]:
    """For papers that print "Report Date" above the date. Only when it is clear which belongs to which."""
    ranks = [rank for cell in line.split(COLUMN) if (rank := _rank(cell)) is not None]
    if len(ranks) == count:
        return list(ranks)
    return [NEVER if NEVER in ranks else None] * count


def _record_date(lines: list[str], today: date) -> date | None:
    dates: list[tuple[int, date]] = []
    before = ""
    for line in lines:
        matches = list(DATE.finditer(line))
        above = _labels_above(before, len(matches)) if matches and not DATE.search(before) else []
        start = 0
        for index, found in enumerate(matches):
            rank = _rank(line[start : found.start()])
            if rank is None and above:
                rank = above[index]
            start = found.end()
            day = _as_date(found)
            if day and rank != NEVER and date(1950, 1, 1) <= day <= today:
                dates.append((NO_LABEL if rank is None else rank, day))
        before = line
    if not dates:
        return None
    best = min(rank for rank, _ in dates)
    same = {day for rank, day in dates if rank == best}
    # Several dates without a label: nobody can say which one is meant.
    if best == NO_LABEL and len(same) > 1:
        return None
    return next(day for rank, day in dates if rank == best)


# --- Hospital or lab --------------------------------------------------------------------------------

PLACE = _any(
    "laborator(?:y|ies)",
    "labs?",
    "hospitals?",
    "clinics?",
    "polyclinic",
    "diagnostics?",
    "(?:medical|health|healthcare|diagnosis|diagnostic|imaging|heart|cancer|kidney|eye|dental) cent(?:er|re)",
    "medical (?:complex|college|institute)",
    "infirmary",
)
NOT_A_PLACE = _any(
    "reports?",
    "results?",
    "technician",
    "technologist",
    "department",
    "dept",
    "tests?",
    "findings",
    "number",
    "no",
    "id",
    "road",
    "street",
    "visit",
    "doctor",
    "history",
    "examination",
)
DOCTOR = re.compile(r"^(?:prof\.?\s*)?dr\b\.?\s*[a-z]", re.IGNORECASE)


def _provider(lines: list[str], category: Category | None) -> str | None:
    top = [cell.strip() for line in lines[:8] for cell in line.split(COLUMN)]
    for cell in top:
        is_name = 5 <= len(cell) <= 80 and not re.search(r"[\d:@]|www\.|\.com", cell)
        if is_name and PLACE.search(cell) and not NOT_A_PLACE.search(cell) and len(cell.split()) > 1:
            return _in_title_case(cell.strip(" ,.-|"))
    if category == "PRESCRIPTIONS":
        for cell in top[:6]:
            if DOCTOR.match(cell) and ":" not in cell:
                return _in_title_case(re.split(r"[,(]", cell)[0].strip())[:80]
    return None


# --- Title ------------------------------------------------------------------------------------------

HEADING = _any(
    "reports?",
    "summary",
    "count",
    "profile",
    "panel",
    "tests?",
    "analysis",
    "examination",
    "culture",
    "x-?ray",
    "ultrasound",
    "sonography",
    "mri",
    "ct",
    "ecg",
    "echocardiogra(?:phy|m)",
    "histopathology",
    "urinalysis",
    "screening",
    "mammogra(?:phy|m)",
    "endoscopy",
)
GENERAL = re.compile(
    r"^(?:(?:the|final|medical|clinical|patient|test|lab|laboratory|diagnostic|investigation|pathology)\s+)*"
    r"(?:reports?|results?|tests?|summary|examination)$",
    re.IGNORECASE,
)
TABLE = _any("test", "tests", "test name", "investigation", "results?", "units?", "reference", "range")
LABEL = _any("date", "time", "no", "number", "id", "name", "type", "status", "by", "on")
SHORT_WORDS = {"and", "of", "with", "for", "the", "in", "on", "by"}
LETTERS = _any(
    "cbc",
    "mri",
    "ct",
    "ecg",
    "pa",
    "ap",
    "lft",
    "rft",
    "kft",
    "tsh",
    "esr",
    "hiv",
    "usg",
    "kub",
    "wbc",
    "rbc",
)
USUAL = {
    "PRESCRIPTIONS": "Prescription",
    "DISCHARGE_SUMMARIES": "Discharge Summary",
    "BLOOD_TESTS": "Blood Test",
}


def is_table_top(line: str) -> bool:
    # In a narrow table the columns stand so close together that they look like one sentence.
    kinds = _kinds(TABLE, line)
    return kinds >= (2 if len(line.split(COLUMN)) > 1 else 3) and len(line.split()) <= 10


def _title(lines: list[str], category: Category | None) -> str | None:
    if category in ("PRESCRIPTIONS", "DISCHARGE_SUMMARIES"):
        return USUAL[category]
    general = None
    for line in lines[:25]:
        if is_table_top(line):
            break
        for cell in (part.strip(" *-_=|") for part in line.split(COLUMN)):
            # A heading has no values, and it is not the name of the laboratory.
            if not 3 <= len(cell) <= 80 or len(cell.split()) > 9 or re.search(r"[:@]|\d{2}|[a-z]\.$", cell):
                continue
            if not HEADING.search(cell) or LABEL.search(cell):
                continue
            if GENERAL.match(cell):
                general = general or cell
            else:
                return _in_title_case(re.sub(r"^\d+[.)]\s*", "", cell))
    if category == "BLOOD_TESTS":
        return USUAL[category]
    return _in_title_case(general) if general else None


def _in_title_case(words: str) -> str:
    """HEADINGS in capitals become Headings; anything else already looks as its writer wants it."""
    words = " ".join(words.split())
    if not words.isupper():
        return words

    def change(found: re.Match[str]) -> str:
        word = found.group()
        if LETTERS.fullmatch(word) or word.count(".") > 1:
            return word
        return word.lower() if word.lower() in SHORT_WORDS and found.start() else word.capitalize()

    return re.sub(r"[^\s()/&,]+", change, words)
