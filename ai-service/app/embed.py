"""Turns text into numbers, so that texts with a similar meaning lie close together.

The model is BAAI/bge-small-en-v1.5. It runs on this computer: nothing is sent to the internet.
"""

import base64
from functools import lru_cache
from pathlib import Path

import numpy as np
import onnxruntime
from tokenizers import CompiledTokenizer, Padding, Tokenizer, Truncation

MODEL_FOLDER = Path(__file__).resolve().parent.parent / "models" / "bge-small-en-v1.5"
SIZE = 384
MAX_TOKENS = 512
BATCH = 16
FOR_QUESTIONS = "Represent this sentence for searching relevant passages: "
"""The makers of the model ask for these words before a question, and for none before a passage."""


class SearchOff(Exception):
    """The model was not downloaded yet: python -m app.setup"""


@lru_cache
def _model() -> tuple[CompiledTokenizer, onnxruntime.InferenceSession]:
    if not all((MODEL_FOLDER / name).exists() for name in ("model.onnx", "tokenizer.json")):
        raise SearchOff
    tokenizer = Tokenizer.from_file(str(MODEL_FOLDER / "tokenizer.json"))
    tokenizer.truncation = Truncation(MAX_TOKENS)
    tokenizer.padding = Padding()
    session = onnxruntime.InferenceSession(MODEL_FOLDER / "model.onnx", providers=["CPUExecutionProvider"])
    return tokenizer.compile(), session


def embed(texts: list[str]) -> np.ndarray:
    """One row of length 1 for each text, so the product of two rows says how similar they are."""
    tokenizer, session = _model()
    rows = [np.empty((0, SIZE), np.float32)]
    for start in range(0, len(texts), BATCH):
        found = tokenizer.encode_batch(texts[start : start + BATCH])
        inputs = {
            "input_ids": [item.ids for item in found],
            "attention_mask": [item.attention_mask for item in found],
            "token_type_ids": [item.type_ids for item in found],
        }
        output = session.run(None, {name: np.array(value, np.int64) for name, value in inputs.items()})[0]
        first = np.asarray(output)[:, 0]
        rows.append((first / np.linalg.norm(first, axis=1, keepdims=True)).astype(np.float32))
    return np.concatenate(rows)


def embed_question(question: str) -> np.ndarray:
    return embed([FOR_QUESTIONS + question])[0]


def to_text(row: np.ndarray) -> str:
    return base64.b64encode(row.astype("<f4").tobytes()).decode()


def from_text(text: str) -> np.ndarray | None:
    """None when it was not made by this model."""
    try:
        row = np.frombuffer(base64.b64decode(text, validate=True), "<f4")
    except ValueError:
        return None
    return row if row.shape == (SIZE,) and np.isfinite(row).all() else None
