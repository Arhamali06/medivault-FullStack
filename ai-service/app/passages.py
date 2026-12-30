"""Splits the medical text of a document into passages for the search."""

from app.suggest import is_table_top

MAX_LETTERS = 600
MAX_PASSAGES = 80


def split(text: str) -> list[str]:
    """Never in the middle of a line. A table that goes on in the next passage repeats its top, because
    a number means little without the names of the columns."""
    passages: list[str] = []
    lines: list[str] = []
    top = ""
    for line in text.splitlines():
        line = line.strip()[:MAX_LETTERS]
        if not line:
            continue
        if lines and sum(map(len, lines)) + len(line) > MAX_LETTERS:
            passages.append("\n".join(lines))
            lines = [top] if top and not is_table_top(line) else []
        if is_table_top(line):
            top = line
        elif line.endswith(":"):
            top = ""  # another part of the document begins
        lines.append(line)
    if lines and lines != [top]:
        passages.append("\n".join(lines))
    return passages[:MAX_PASSAGES]
