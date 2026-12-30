"""python -m app.setup: writes a random key into .env. The key is not shown."""

import secrets

from app.config import ENV_FILE

if __name__ == "__main__":
    if ENV_FILE.exists():
        print("There is already a file .env, so nothing was changed.")
    else:
        ENV_FILE.write_text(f'AI_SERVICE_KEY="{secrets.token_urlsafe(32)}"\n', encoding="utf-8")
        print("Made .env with a random key.")
