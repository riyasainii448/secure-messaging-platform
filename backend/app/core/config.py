"""Application settings shared by the API, database and migrations."""

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")

    app_env: str = "development"
    database_url: str = "sqlite+aiosqlite:///./data/app.sqlite3"
    allowed_origins: list[str] = Field(default_factory=lambda: ["http://localhost:3000"])
    demo_otp: str = Field(default="123456", pattern=r"^[0-9]{6}$")
    session_ttl_seconds: int = Field(default=604800, gt=0)
    max_message_length: int = Field(default=4000, gt=0)

    @property
    def browser_origins(self) -> list[str]:
        """Recognize local Next.js fallback ports only with the stock dev configuration."""
        if (
            self.app_env.lower() == "development"
            and self.allowed_origins == ["http://localhost:3000"]
        ):
            return [
                f"http://{host}:{port}"
                for host in ("localhost", "127.0.0.1")
                for port in range(3000, 3010)
            ]
        return self.allowed_origins


@lru_cache
def get_settings() -> Settings:
    return Settings()
