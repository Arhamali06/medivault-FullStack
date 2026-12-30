"""Compares the results in a table with the normal range printed beside them. No model is needed for that."""

import re
from dataclasses import dataclass
from typing import Literal

from app.layout import COLUMN

NUMBER = r"\d[\d,]*(?:\.\d+)?"
VALUE = re.compile(rf"^({NUMBER})\s*([^\d\s<>-][^\d]{{0,14}})?$")
RANGE = re.compile(rf"(?<![\d.,])({NUMBER})\s*(?:-|–|to)\s*({NUMBER})(?![\d.])")
LIMIT = re.compile(rf"(?:^|\s)([<>≤≥])\s*=?\s*({NUMBER})(?![\d.])")
PRINTED = re.compile(r"\b(high|low|borderline|critical)\b", re.IGNORECASE)

Status = Literal["high", "low", "borderline", "critical", "normal"]


@dataclass
class Result:
    name: str
    value: str
    unit: str
    normal: str
    status: Status

    def __str__(self) -> str:
        value = f"{self.value} {self.unit}".strip()
        return f"{self.name}: {value}, {self.status}" + (
            f" (normal range {self.normal})" if self.normal else ""
        )


def _number(text: str) -> float:
    return float(text.replace(",", ""))


def read_result(line: str) -> Result | None:
    """None when the row is not clear. That is better than a wrong "high" or "low"."""
    name, *cells = [cell.strip() for cell in line.split(COLUMN)]
    if len(cells) < 2 or not re.search(r"[A-Za-z]{2}", name):
        return None
    value = VALUE.match(cells[0])
    if not value:
        return None
    rest = COLUMN.join(cells[1:])
    ranges, limits, printed = RANGE.findall(rest), LIMIT.findall(rest), PRINTED.findall(rest)
    found = _number(value[1])
    computed: Status | None = None
    normal = ""
    if len(ranges) == 1 and not limits:
        low, high = map(_number, ranges[0])
        if low < high:
            computed = "low" if found < low else "high" if found > high else "normal"
            normal = f"{ranges[0][0]} - {ranges[0][1]}"
    elif len(limits) == 1 and not ranges:
        sign, limit = limits[0][0], _number(limits[0][1])
        if sign in "<≤":
            computed = "high" if found > limit or (found == limit and sign == "<") else "normal"
        else:
            computed = "low" if found < limit or (found == limit and sign == ">") else "normal"
        normal = f"{sign} {limits[0][1]}"
    status = computed
    if printed:
        word = printed[0].lower()
        # The paper and our own comparison disagree: something was probably misread.
        if word in ("high", "low") and computed not in (None, word):
            return None
        status = word if word in ("borderline", "critical") or computed is None else computed
    if status is None:
        return None
    unit = value[2] or next(
        (
            cell
            for cell in cells[1:]
            if len(cell) <= 12 and not re.search(r"\d", cell) and not PRINTED.search(cell)
        ),
        "",
    )
    return Result(name, value[1], unit.strip(), normal, status)
