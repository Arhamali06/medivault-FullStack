"""The settings of the service, read from ai-service/.env."""

from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"

MAX_FILE_SIZE = 10 * 1024 * 1024
"""The same limit as for a medical record in the backend."""
MAX_WAITING = 4
"""One document is read at a time, because reading uses the whole processor. This many may wait."""


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ENV_FILE, extra="ignore")

    ai_service_key: SecretStr = Field(min_length=32)


@lru_cache
def get_settings() -> Settings:
    return Settings()
