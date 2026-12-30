"""Checks whether a sentence of the language model agrees with the results on the paper."""

import re

from app.results import Result

HIGH = re.compile(r"\b(?:high|higher|above|raised|elevated|increased|exceeds?)\b", re.IGNORECASE)
LOW = re.compile(r"\b(?:low|lower|below|reduced|decreased)\b", re.IGNORECASE)
FINE = re.compile(r"\b(?:normal|within|fine|healthy)\b", re.IGNORECASE)
EVERYTHING = re.compile(r"\b(?:all|every|everything|no abnormal\w*|nothing)\b", re.IGNORECASE)


def numbers(text: str) -> set[float]:
    return {float(number.replace(",", "")) for number in re.findall(r"\d+(?:,\d{2,3})*(?:\.\d+)?", text)}


GENERAL = re.compile(r"\b(?:total|count|serum|plasma|blood|fasting|random|level|test)\b", re.IGNORECASE)


def _names(result: Result, text: str) -> bool:
    """Also by the short form in brackets, or without words such as "total" and "count"."""
    name = re.sub(r"\(.*?\)", "", result.name)
    forms = {" ".join(name.split()), " ".join(GENERAL.sub(" ", name).split())}
    forms |= set(re.findall(r"\((\w{2,})\)", result.name))
    return any(
        re.search(rf"(?<!\w){re.escape(form)}s?(?!\w)", text, re.IGNORECASE)
        for form in forms
        if len(form) > 1
    )


def is_mentioned(text: str, evidence: str, results: list[Result]) -> bool:
    """Whether "high", "low" and "normal" are in the record at all, as a word or as a compared result."""
    status = {result.status for result in results}
    if HIGH.search(text) and not (HIGH.search(evidence) or status & {"high", "borderline", "critical"}):
        return False
    if LOW.search(text) and not (LOW.search(evidence) or status & {"low", "borderline", "critical"}):
        return False
    if HIGH.search(text) or LOW.search(text) or not FINE.search(text):
        return True
    return bool(FINE.search(evidence) or status)


def fits(text: str, results: list[Result]) -> bool:
    """Whether "high", "low" and "normal" agree with the values and ranges on the paper."""
    says_high, says_low = bool(HIGH.search(text)), bool(LOW.search(text))
    odd = [result for result in results if result.status != "normal"]
    named = {result.status for result in results if _names(result, text)}
    if odd and FINE.search(text) and EVERYTHING.search(text) and not named - {"normal"}:
        return False
    if not named:
        return True
    if named & {"borderline", "critical"}:
        return True
    if (says_high and "high" not in named) or (says_low and "low" not in named):
        return False
    return not (FINE.search(text) and not says_high and not says_low and named != {"normal"})
