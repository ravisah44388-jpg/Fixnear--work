from functools import lru_cache
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: str = "development"  # development | test | production
    database_url: str  # postgresql+asyncpg://...
    secret_key: str  # required: no insecure default
    cors_origins: list[str] = ["http://localhost:5173"]
    db_pool_size: int = 10
    db_max_overflow: int = 20
    max_request_bytes: int = 10 * 1024 * 1024

    @field_validator("secret_key")
    @classmethod
    def _secret_strength(cls, v: str) -> str:
        if len(v) < 32:
            raise ValueError("SECRET_KEY must be at least 32 characters")
        return v

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
