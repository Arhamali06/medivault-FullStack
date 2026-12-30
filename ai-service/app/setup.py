"""python -m app.setup: writes a random service key into .env and adds the settings that are missing.

Values that are already there are never shown or changed.
"""

import re
import secrets

from app.config import ENV_FILE

LLM_SETTINGS = """
# Writes the summaries. Make a free key at https://console.groq.com/keys and paste it between the quotes.
LLM_API_KEY=""
"""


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
