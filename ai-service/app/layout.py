"""Puts pieces of text that were found on a page back into lines, so a table row stays together."""

from dataclasses import dataclass
from statistics import median

COLUMN = "    "
"""Between two columns of a table."""


@dataclass
class Piece:
    text: str
    left: float
    right: float
    top: float
    bottom: float

    @property
    def middle(self) -> float:
        return (self.top + self.bottom) / 2

    @property
    def height(self) -> float:
        return self.bottom - self.top


def join_lines(pieces: list[Piece]) -> str:
    """The text from top to bottom and left to right. `top` is smaller than `bottom`."""
    pieces = [piece for piece in pieces if piece.text.strip()]
    if not pieces:
        return ""
    height = median(piece.height for piece in pieces) or 1
    lines: list[list[Piece]] = []
    for piece in sorted(pieces, key=lambda item: item.middle):
        line = next((line for line in reversed(lines[-3:]) if _belongs(piece, line, height)), None)
        if line:
            line.append(piece)
        else:
            lines.append([piece])
    return "\n".join(_join(line, height) for line in lines)


def _belongs(piece: Piece, line: list[Piece], height: float) -> bool:
    if piece.middle - median(item.middle for item in line) >= height / 2:
        return False
    # The huge letters of a watermark lie behind a row, but are not a part of it.
    usual = median(item.height for item in line)
    return max(piece.height, usual) < 2 * max(min(piece.height, usual), 1)


def _join(line: list[Piece], height: float) -> str:
    line.sort(key=lambda piece: piece.left)
    text = line[0].text.strip()
    for before, piece in zip(line, line[1:], strict=False):
        gap = piece.left - before.right
        text += (COLUMN if gap > height else " " if gap > height * 0.1 else "") + piece.text.strip()
    return text
