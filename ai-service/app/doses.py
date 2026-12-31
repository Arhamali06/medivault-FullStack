"""Doses such as "1+0+1". A language model can read them wrongly, so our own code explains and checks them."""

import re

AMOUNT = r"(?:1/2|[½0-4])"
SCHEDULE = re.compile(
    rf"(?<![\w.,/+-]){AMOUNT}(?:\s?([+-])\s?{AMOUNT})(?:\s?\1\s?{AMOUNT}){{1,2}}(?![\w/+-]|[.,]\d)"
)
"""Morning, noon and evening. A fourth number is for the night."""
TIMES = ("in the morning", "at noon", "in the evening", "at night")

SHORT = {
    "BD": "twice a day",
    "BID": "twice a day",
    "TDS": "three times a day",
    "TID": "three times a day",
    "QID": "four times a day",
    "SOS": "only when needed",
    "PRN": "only when needed",
}
"""Not "OD": it means once a day, but also the right eye."""
SHORT_WORD = re.compile(rf"\b(?:{'|'.join(SHORT)})\b")
EVERY = re.compile(r"\bq\s?(\d{1,2})\s?h\b", re.IGNORECASE)


def _amounts(schedule: str) -> list[str]:
    return re.findall(AMOUNT, schedule)


def _in_words(found: re.Match[str]) -> str:
    amounts = _amounts(found[0])
    if all(amount == "0" for amount in amounts):
        return found[0]
    said = [
        f"{amount} {time}" if amount != "0" else f"none {time}"
        for amount, time in zip(amounts, TIMES, strict=False)
    ]
    return f"{found[0]} ({', '.join(said)})"


def explain(text: str) -> str:
    """ "1+0+1" becomes "1+0+1 (1 in the morning, none at noon, 1 in the evening)"."""
    text = SCHEDULE.sub(_in_words, text)
    text = SHORT_WORD.sub(lambda found: f"{found[0]} ({SHORT[found[0]]})", text)
    return EVERY.sub(lambda found: f"{found[0]} (every {int(found[1])} hours)", text)


# --- Checking ---------------------------------------------------------------------------------------

PARTS_OF_DAY = {
    "morning": re.compile(r"\bmornings?\b|\bbreakfast\b", re.I),
    "noon": re.compile(r"\bnoon\b|\bafternoons?\b|\bmidday\b|\blunch\b", re.I),
    "evening": re.compile(r"\bevenings?\b|\bnights?\b|\bdinner\b|\bbedtime\b", re.I),
}
NOT_THEN = re.compile(
    r"\b(?:0|zero|no|none|not|nothing|without)\s+(?:(?:dose|tablet|capsule)s?\s+)?(?:(?:at|in|for)\s+)?(?:the\s+)?"
    r"(?:morning|noon|afternoon|midday|lunch|evening|night)\b",
    re.I,
)
A_DAY = r"(?:\s+(?:times?\s+)?(?:a|per|each|every)\s+day|\s+(?:times?\s+)?daily)\b"
TIMES_A_DAY = {
    1: re.compile(rf"\b(?:once|(?:one|1)\s+time){A_DAY}", re.I),
    2: re.compile(rf"\b(?:twice|(?:two|2)\s+times){A_DAY}", re.I),
    3: re.compile(rf"\b(?:thrice|(?:three|3)\s+times){A_DAY}", re.I),
    4: re.compile(rf"\b(?:four|4)\s+times{A_DAY}", re.I),
}
NOT_A_NAME = re.compile(
    r"tab(?:let)?s?|cap(?:sule)?s?|syrup|syp|syr|inj(?:ection)?|cream|drops?|medic\w*|dose|oint\w*|gel|the|take",
    re.I,
)


AMOUNT_OF_MEDICINE = re.compile(r"\d\s?(?:mg|mcg|[µμ]g|g|ml|units?|puffs?|drops?)\b", re.IGNORECASE)


def _days_parts(text: str) -> set[str]:
    text = NOT_THEN.sub(" ", text)
    return {part for part, pattern in PARTS_OF_DAY.items() if pattern.search(text)}


def _counts(text: str) -> set[int]:
    return {count for count, pattern in TIMES_A_DAY.items() if pattern.search(text)}


def _name(line: str) -> str | None:
    """The first real word: "2. Tab Metformin 500 mg" is about metformin."""
    words = re.findall(r"[A-Za-z][A-Za-z-]{3,}", line)
    return next((word.lower() for word in words if not NOT_A_NAME.fullmatch(word)), None)


def _fits_line(said: str, line: str) -> bool:
    schedule = SCHEDULE.search(line)
    if not schedule:
        return True
    given = [index for index, amount in enumerate(_amounts(schedule[0])) if amount != "0"]
    parts = {("morning", "noon", "evening", "evening")[index] for index in given}
    # "before breakfast" beside the schedule is about the meal
    beside = _days_parts(re.sub(r"\([^)]*\)", " ", line))
    claimed = _days_parts(said)
    if claimed and not parts <= claimed <= parts | beside:
        return False
    return _counts(said) <= {len(given)}


def doses_fit(said: str, evidence: str) -> bool:
    """False when a sentence names other times of the day for a medicine than its record does."""
    lines: dict[str, list[str]] = {}
    for line in evidence.splitlines():
        # Also medicines without a schedule: their "at bedtime" is not about the medicine beside them
        if (SCHEDULE.search(line) or AMOUNT_OF_MEDICINE.search(line)) and (name := _name(line)):
            lines.setdefault(name, []).append(line)
    places = sorted(
        (found.start(), name) for name in lines if (found := re.search(re.escape(name), said, re.I))
    )
    for index, (start, name) in enumerate(places):
        # With one medicine the times may also stand before its name.
        end = places[index + 1][0] if index + 1 < len(places) else len(said)
        about = said if len(places) == 1 else said[start:end]
        if not any(_fits_line(about, line) for line in lines[name]):
            return False
    return True
