"""Application configuration loaded from environment variables."""

from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    """AeroNivara configuration settings."""

    model_config = SettingsConfigDict(
        env_prefix="AERONIVARA_",
        env_file=str(BASE_DIR.parent / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    env: str = "development"
    host: str = "127.0.0.1"
    port: int = 8000
    log_level: str = "INFO"

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    database_url: str = f"sqlite:///{(BASE_DIR / 'data' / 'aeronivara.db').as_posix()}"

    sim_tick_interval_sec: float = 0.5
    use_jsbsim: str = "auto"  # "auto", "true", "false"

    ollama_enabled: bool = False
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.2"

    upload_dir: str = str(BASE_DIR / "data" / "uploads")
    chroma_dir: str = str(BASE_DIR / "data" / "chroma_db")
    max_upload_mb: int = 10
    max_pdf_pages: int = 100
    max_json_body_bytes: int = 1_048_576  # 1 MB
    rate_limit_per_min: int = 180
    api_token: str = ""  # Optional; when set, state-changing & upload endpoints require X-API-Token or Bearer

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    def ensure_directories(self) -> None:
        (BASE_DIR / "data").mkdir(parents=True, exist_ok=True)
        Path(self.upload_dir).mkdir(parents=True, exist_ok=True)


settings = Settings()
settings.ensure_directories()
