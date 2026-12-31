"""Leaves out who a document is about before its text goes to a language model.

The top of a page, up to the first result, says who and where. Only its headings, the age, the sex and the
kind of sample are kept. A result is recognised by its table, its unit, its normal range, or a medical word.
Everything between a signature and the next result is left out too. In the rest, names and numbers of people
are removed. OCR can misread a label, so this is careful but not perfect.
"""

import re

from app.doses import SCHEDULE
from app.layout import COLUMN
from app.results import read_result
from app.suggest import DOSE, HEADING, LABEL, MEDICINE, OTHER_SAMPLE, PLACE, is_table_top, suggest

START = re.compile(
    r"^\W*(?:\d+[.)]\s*)?(?:(?:clinical|provisional|final|chief|presenting|past|medical|hospital|discharge)\s+)*"
    r"(?:diagnos[ie]s|findings?|impression|history|complaints?|treatment|indications?|advice|procedure|"
    r"technique|investigations?|conclusion|course|medications?|medicines|condition|interpretation|allerg(?:y|ies)|rx|dx|remarks?|comments?|opinion|recommendations?|"
    r"microscopy|advised|results?|\w+ results?)\s*(?::|$|of\b)",
    re.IGNORECASE,
)
UNIT = re.compile(
    r"\d\s*(?:x\s?10\W?\d+/L|[mµμu]?g/d?L|[nµμu]g/m?d?L|pg/mL|mg|mcg|[µμ]g|m?[mµμ]mol/L|umol/L|mEq/L"
    r"|[mµμu]?I?U/m?L|/[µμu]L|/hpf|/?cumm|bpm|/min|mm/hr?|mm\s?hg|cm|mm|ml|°\s?[CF]|(?-i:fL|ms))(?![A-Za-z])",
    re.IGNORECASE,
)
"""A number with a unit of medicine. Not "kg" or "%", which also stand beside a name or in a letterhead."""
IN_WORDS = re.compile(
    r"^\W*[A-Za-z][\w ().,/-]{1,40}?(?::\s*|\s{2,})(?:positive|negative|nil|trace|(?:non[ -]?)?reactive"
    r"|(?:not )?detected|absent|present|normal|clear)\b",
    re.IGNORECASE,
)
ORGAN = re.compile(
    r"^\W*(?:(?:left|right|both|the)\s+)?(?:liver|gall ?bladder|kidneys?|spleen|pancreas|(?:urinary )?bladder"
    r"|prostate|uterus|ovar(?:y|ies)|heart(?: size)?|lungs?(?: fields?)?|thyroid|brain|chest|abdomen)"
    r"\s*(?::|\b(?:is|are|appears?|shows?)\b)",
    re.IGNORECASE,
)
OTHER_SIGN = re.compile(
    r"\bblood group\s*:|\brh factor\s*:|\bBP\W{0,3}\d{2,3}\s?/\s?\d{2,3}|\bsinus rhythm\b",
    re.IGNORECASE,
)
ONLY_A_NAME = re.compile(r"^(?:[A-Z][a-z'-]+\.?|[A-Z]{2,})(?:\s+(?:[A-Z][a-z'-]+|[A-Z]{2,})){1,3}$")
END = re.compile(
    r"end of (?:the )?report|\b(?:technician|technologist|signature|signed|stamp)\b|electronically"
    r"|(?:verified|checked|approved|authori[sz]ed|prepared|reported) by|thanks for"
    r"|consultant\s+\w+(?:ologist|ician|geon)",
    re.IGNORECASE,
)

SURE_LABEL = (
    r"(?:patient|father|husband|mother|guardian|doctor|consultant|attendant)(?:'?s)?\s+name|patient\s+(?:id|no)"
    r"|date of birth|d\.?o\.?b|cnic|nic no|passport|m\.?r\.?(?:n|\s*no|\s*#)|p\.?i\.?d|(?:lab|sample|"
    r"specimen|case|bill|receipt|invoice|registration|reg|admission|episode|visit)\.?\s+(?:id|no|number)"
    r"|ref(?:erred)?\.?\s+(?:by|doctor|dr)"
)
LABEL_WITH_COLON = (
    r"name|patient|address|phone|mobile|tel(?:ephone)?|cell|contact(?:\s+no)?|e-?mail|doctor|physician|surgeon|"
    r"consultant|[sdwcf]/o|ward|bed(?:\s+no)?|city|relative|next of kin"
)
PRIVATE = re.compile(
    rf"(?<![\w/])(?:(?:{SURE_LABEL})(?!\w)\.?|(?:{LABEL_WITH_COLON})\s*:|(?<!.)(?:{LABEL_WITH_COLON})\s*$)"
    r"\s*[:#-]*\s*(?P<value>.*)$",
    re.I,
)
PATTERNS = [
    re.compile(r"\S+@\S+|(?:https?://|www\.)\S+|\b[\w-]+\.(?:com|org|net|pk)\b\S*", re.I),
    re.compile(r"(?<!\d)\d{5}\s?-?\s?\d{7}\s?-?\s?\d(?!\d)"),  # CNIC
    re.compile(r"(?<![\d.])(?:\+\d{1,3}[\s-]?\d|0\d)\d{1,3}[\s-]?\d{6,8}(?!\d)"),  # phone
    re.compile(r"(?<![\d.])\d{10,}(?![\d.])"),
    re.compile(
        r"\b(?:Dr|DR|Prof|PROF|Mr|MR|Mrs|MRS|Ms|MS|Miss|MISS|[SDWC]/[Oo])\b[.:]*\s*"
        r"(?:(?:Dr|DR)\b\.?\s*)?[A-Z][\w'-]*\.?(?:\s[A-Z][\w'-]*\.?){0,3}"
    ),
]
# A watermark or a letterhead that is repeated between the results
PLACE_NAME = re.compile(
    r"^(?:[A-Z][\w.&'-]*\s+){1,5}"
    r"(?i:laborator(?:y|ies)|labs?|hospitals?|clinics?|diagnostics|medical cent(?:er|re))\W*$"
)
REMOVED = "[removed]"


def _known(words: list[str]) -> re.Pattern[str] | None:
    """What the backend knows about the patient, such as the parts of the name."""
    parts = {part for word in words for part in [word, *word.split()] if len(part) >= 3}
    if not parts:
        return None
    longest_first = sorted(map(re.escape, parts), key=len, reverse=True)
    return re.compile(rf"(?<!\w)(?:{'|'.join(longest_first)})(?!\w)", re.IGNORECASE)


def _clean(line: str, known: re.Pattern[str] | None) -> str:
    kept: list[str] = []
    skip_next = False
    for cell in line.split(COLUMN):
        if skip_next:
            skip_next = False
            continue
        if PLACE_NAME.search(cell.strip()):
            continue
        found = PRIVATE.search(cell)
        if found:
            skip_next = not found["value"].strip(" :")  # the value stands in the next column
            cell = cell[: found.start()].rstrip(" ,;|-")
        for pattern in [known, *PATTERNS] if known else PATTERNS:
            cell = pattern.sub(REMOVED, cell)
        if cell.strip():
            kept.append(cell.strip())
    return COLUMN.join(kept)


def without_private(text: str, private_words: list[str]) -> str:
    """For short texts, such as a title or a question."""
    known = _known(private_words)
    return "\n".join(line for line in (_clean(line, known) for line in text.splitlines()) if line)


def _headings(line: str) -> list[str]:
    cells = [cell.strip() for cell in line.split(COLUMN)]
    return [
        cell
        for cell in cells
        if HEADING.search(cell)
        and not (LABEL.search(cell) or PLACE.search(cell) or re.search(r"[:@]|\d{2}", cell))
        and len(cell.split()) <= 9
    ]


def _about(top: str) -> list[str]:
    age = re.search(r"\b(\d{1,3})\s*(?:years?|yrs?)\b|\bage\W{0,12}(\d{1,3})\b", top, re.IGNORECASE)
    sex = re.search(r"\b(?:fe)?male\b", top, re.IGNORECASE)
    sample = OTHER_SAMPLE.search(top)
    return [
        *([f"Age: {age[1] or age[2]} years"] if age else []),
        *([f"Sex: {sex[0].lower()}"] if sex else []),
        *([f"Sample: {sample[0].lower()}"] if sample else []),
    ]


def _begins(line: str) -> bool:
    if is_table_top(line) or START.search(line) or MEDICINE.search(line):
        return True
    if PRIVATE.search(line):  # it also says who the patient is, so the medical part comes later
        return False
    signs = (UNIT, IN_WORDS, ORGAN, OTHER_SIGN, SCHEDULE, DOSE)
    return bool(any(sign.search(line) for sign in signs) or read_result(line))


def _after_the_patient(lines: list[str]) -> list[str]:
    """For a paper that only tells a story: what stands below the lines about the patient.

    Only when there are such lines, because otherwise nobody can say where the medical part begins.
    """
    labels = [number for number, line in enumerate(lines[: len(lines) // 2 + 1]) if PRIVATE.search(line)]
    return lines[labels[-1] + 1 :] if labels else []


def medical_text(pages: list[str], private_words: list[str]) -> str:
    """The medical part of a document. Empty when it is not clear where that part begins."""
    known = _known(private_words)
    result: list[str] = []
    has_begun = False
    for page in pages:
        lines = [line.strip() for line in page.splitlines() if line.strip()]
        # A later page may go on in the middle of a table, without a line that says so.
        inside = has_begun and not any(map(_begins, lines))
        top: list[str] = []
        for line in lines:
            if not inside and _begins(line):
                if not has_begun:
                    result += _about("\n".join(top))
                inside = has_begun = True
            if inside and END.search(line):
                inside = False
            if inside:
                result.append(_clean(line, known))
            else:
                top.append(line)
                result += [_clean(cell, known) for cell in _headings(line) if not END.search(cell)]
    if not has_begun:
        whole = "\n".join(pages)
        lines = [line.strip() for line in whole.splitlines() if line.strip()]
        story = _after_the_patient(lines) if suggest(whole).category else []
        end = next((number for number, line in enumerate(story) if END.search(line)), len(story))
        result += [_clean(line, known) for line in story[:end] if not ONLY_A_NAME.match(line)]
        has_begun = end > 0
        result = list(dict.fromkeys(result))
    return "\n".join(line for line in result if line) if has_begun else ""
