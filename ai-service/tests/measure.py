"""python -m tests.measure: how many letters and numbers are read right on the made-up papers."""

import re
import time
from difflib import SequenceMatcher

from app.reader import read_file
from tests.samples import PAPERS, as_file, photo, scan, scanned_pdf, text_pdf

SHAPES = {
    "PDF with text": text_pdf,
    "scanned PDF": lambda text: scanned_pdf(scan(text)),
    "phone photo, tilted": lambda text: as_file(photo(text), quality=60),
    "phone photo, sideways": lambda text: as_file(photo(text).rotate(90, expand=True), quality=60),
}


def letters_right(real: str, read: str) -> float:
    real, read = ("".join(text.split()) for text in (real, read))
    same = sum(
        block.size for block in SequenceMatcher(None, real, read, autojunk=False).get_matching_blocks()
    )
    return same / max(len(real), len(read))


def numbers_right(real: str, read: str) -> float:
    def numbers(text: str) -> list[str]:
        return re.findall(r"\d+(?:\.\d+)?", text)

    left = numbers(read)
    found = 0
    for number in numbers(real):
        if number in left:
            left.remove(number)
            found += 1
    return found / len(numbers(real))


def rows_right(real: str, read: str) -> float:
    """Lines that are the same from start to end, so a result still stands beside its test."""
    lines = {"".join(line.split()) for line in read.splitlines()}
    wanted = ["".join(line.split()) for line in real.splitlines()]
    return sum(line in lines for line in wanted) / len(wanted)


if __name__ == "__main__":
    print(f"{'':37}letters  numbers     rows  seconds")
    for paper, text in PAPERS.items():
        for shape, make in SHAPES.items():
            content = make(text)
            start = time.perf_counter()
            read = read_file(content).pages[0].text
            took = time.perf_counter() - start
            scores = (letters_right(text, read), numbers_right(text, read), rows_right(text, read))
            print(f"{paper + ', ' + shape:36}", *(f"{score:7.1%} " for score in scores), f"{took:7.1f}")
