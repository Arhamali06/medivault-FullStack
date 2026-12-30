"""Reads the text in a picture (OCR) with the PP-OCRv6 models, on this computer and without internet."""

from dataclasses import dataclass
from functools import lru_cache
from math import atan2, cos, sin
from statistics import median

import numpy as np
from PIL import Image
from rapidocr import RapidOCR

from app.layout import Piece, join_lines

GOOD_SCORE = 0.88
"""Upright text scores about 0.98. A page that lies on its side or upside down stays below 0.85."""


@dataclass
class PictureText:
    text: str
    confidence: float
    """From 0 to 1: how sure the model is. It says nothing about whether a value makes sense."""


@lru_cache(maxsize=1)
def _engine() -> RapidOCR:
    return RapidOCR(params={"Global.log_level": "error", "Global.use_cls": False})


@dataclass
class _Attempt:
    boxes: np.ndarray
    texts: tuple[str, ...]
    scores: tuple[float, ...]

    @property
    def score(self) -> float:
        """Long texts count more, because a single letter is easily "read" in a drawing."""
        letters = sum(map(len, self.texts))
        return (
            sum(len(t) * s for t, s in zip(self.texts, self.scores, strict=True)) / letters if letters else 0
        )

    @property
    def is_on_its_side(self) -> bool:
        """Judged by the words, because a single number can be taller than it is wide."""
        words = self.boxes[[len(text) >= 4 for text in self.texts]] if self.texts else self.boxes
        if not len(words):
            return False
        width = np.linalg.norm(words[:, 1] - words[:, 0], axis=1)
        height = np.linalg.norm(words[:, 3] - words[:, 0], axis=1)
        return bool(np.median(height / np.maximum(width, 1)) > 1.5)


def _attempt(picture: Image.Image) -> _Attempt:
    result = _engine()(np.asarray(picture)[:, :, ::-1])  # the model expects blue first
    if result.boxes is None or not result.txts:
        return _Attempt(np.empty((0, 4, 2)), (), ())
    return _Attempt(np.asarray(result.boxes, dtype=float), result.txts, tuple(map(float, result.scores)))


def _pieces(found: _Attempt) -> list[Piece]:
    """Turns the places of the text level first: in a tilted photo a row climbs into the next one."""
    edges = found.boxes[:, 1] - found.boxes[:, 0]
    long_ones = edges[np.linalg.norm(edges, axis=1) >= np.median(np.linalg.norm(edges, axis=1))]
    angle = median(atan2(y, x) for x, y in long_ones)
    level = np.array([[cos(angle), -sin(angle)], [sin(angle), cos(angle)]])
    return [
        Piece(text, box[:, 0].min(), box[:, 0].max(), box[:, 1].min(), box[:, 1].max())
        for text, box in zip(found.texts, found.boxes @ level, strict=True)
    ]


def read_picture(picture: Image.Image) -> PictureText:
    """`picture` is in RGB. It is turned when it was photographed sideways or upside down."""
    best = _attempt(picture)
    if best.is_on_its_side:
        # The model turns single words to the left by itself. If that made them readable, the page
        # has to be turned the same way, so that its lines are in order too.
        best = _attempt(picture.rotate(90 if best.score >= GOOD_SCORE else 270, expand=True))
    elif best.texts and best.score < GOOD_SCORE:
        upside_down = _attempt(picture.rotate(180))
        if upside_down.score > best.score:
            best = upside_down
    if not best.texts:
        return PictureText("", 0)
    return PictureText(join_lines(_pieces(best)), round(best.score, 3))
