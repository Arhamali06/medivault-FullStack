"""The settings of the service, read from ai-service/.env."""

from functools import lru_cache
from ipaddress import ip_address
from pathlib import Path
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"

MAX_FILE_SIZE = 10 * 1024 * 1024
"""The same limit as for a medical record in the backend."""
MAX_WAITING = 4
"""One document is read at a time, because reading uses the whole processor. This many may wait."""


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ENV_FILE, extra="ignore")

    ai_service_key: SecretStr = Field(min_length=32)

    llm_url: str = "https://api.groq.com/openai/v1"
    """Any service that speaks the same language as OpenAI, also a model on this computer (Ollama)."""
    llm_model: str = "openai/gpt-oss-20b"
    llm_api_key: SecretStr = SecretStr("")

    @field_validator("llm_url")
    @classmethod
    def _is_safe(cls, url: str) -> str:
        if urlsplit(url).scheme != "https" and not _is_here(url):
            raise ValueError("must start with https://, unless the model runs on this computer")
        return url

    @property
    def can_summarize(self) -> bool:
        return bool(self.llm_api_key.get_secret_value()) or _is_here(self.llm_url)


def _is_here(url: str) -> bool:
    host = urlsplit(url).hostname or ""
    try:
        return host == "localhost" or ip_address(host).is_loopback
    except ValueError:
        return False


@lru_cache
def get_settings() -> Settings:
    return Settings()
