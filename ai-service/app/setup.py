"""python -m app.setup: writes a random service key into .env, adds the settings that are missing and
downloads the search model of the assistant (134 MB) once.

Values that are already there are never shown or changed.
"""

import hashlib
import re
import secrets
from pathlib import Path

import httpx

from app.config import ENV_FILE
from app.embed import MODEL_FOLDER

LLM_SETTINGS = """
# Writes the summaries and the answers of the assistant.
# Make a free key at https://console.groq.com/keys and paste it between the quotes.
LLM_API_KEY=""
"""

SOURCE = "https://huggingface.co/BAAI/bge-small-en-v1.5/resolve/5c38ec7c405ec4b44b94cc5a9bb96e735b38267a"
MODEL_FILES = {
    "model.onnx": (
        "onnx/model.onnx",
        "828e1496d7fabb79cfa4dcd84fa38625c0d3d21da474a00f08db0f559940cf35",
    ),
    "tokenizer.json": (
        "tokenizer.json",
        "d241a60d5e8f04cc1b2b3e9ef7a4921b27bf526d9f6050ab90f9267a1f9e5c66",
    ),
}
"""Always this version, checked by its fingerprint. Another model needs new passages for every record."""


def download_model(folder: Path = MODEL_FOLDER) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    for name, (path, fingerprint) in MODEL_FILES.items():
        if (folder / name).exists():
            continue
        print(f"Downloading {name} of the search model...")
        unfinished = folder / f"{name}.part"
        found = hashlib.sha256()
        with (
            httpx.stream("GET", f"{SOURCE}/{path}", follow_redirects=True, timeout=60) as response,
            unfinished.open("wb") as file,
        ):
            response.raise_for_status()
            for part in response.iter_bytes():
                file.write(part)
                found.update(part)
        if found.hexdigest() != fingerprint:
            unfinished.unlink()
            raise SystemExit(f"{name} is not the expected file, so it was deleted. Try again.")
        unfinished.replace(folder / name)


def add_missing(text: str) -> str:
    if not re.search(r"^AI_SERVICE_KEY=", text, re.MULTILINE):
        text += f'AI_SERVICE_KEY="{secrets.token_urlsafe(32)}"\n'
    if not re.search(r"^LLM_API_KEY=", text, re.MULTILINE):
        text += LLM_SETTINGS
    return text


if __name__ == "__main__":
    before = ENV_FILE.read_text(encoding="utf-8") if ENV_FILE.exists() else ""
    after = add_missing(before if not before or before.endswith("\n") else before + "\n")
    if after == before:
        print("ai-service/.env already has every setting, so nothing was changed.")
    else:
        ENV_FILE.write_text(after, encoding="utf-8")
        print("Added the missing settings to ai-service/.env. Open it to paste your LLM_API_KEY.")
    try:
        download_model()
    except httpx.HTTPError:
        raise SystemExit("The search model was not downloaded. Check the internet and try again.") from None
    print("The search model of the assistant is ready.")
