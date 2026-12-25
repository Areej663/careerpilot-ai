from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "CareerPilot AI"
    VERSION: str = "1.0.0"
    DEBUG: bool = False
    # Comma-separated frontend origins allowed by CORS.
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Real AI (Phase 2). The API key lives ONLY on the server — never put it
    # in frontend code or commit it. With no key set, /ai/* endpoints return
    # clearly labelled template/rule-based fallbacks (source="fallback").
    # Provider: "gemini" (default, free tier via Google AI Studio) or
    # "openai" (any OpenAI-compatible chat-completions API).
    LLM_PROVIDER: str = "gemini"
    LLM_API_KEY: str = ""
    # Empty = provider default (gemini-3.5-flash-lite / gpt-4o-mini).
    LLM_MODEL: str = ""
    # OpenAI-compatible base URL override (ignored for Gemini).
    LLM_BASE_URL: str = ""
    LLM_TIMEOUT_SECONDS: float = 30.0
    # Simple per-IP cap on /ai/* calls, protects the free-tier quota.
    AI_RATE_LIMIT_PER_HOUR: int = 20

    @property
    def llm_provider(self) -> str:
        return (self.LLM_PROVIDER or "gemini").strip().lower()

    @property
    def llm_model(self) -> str:
        if self.LLM_MODEL.strip():
            return self.LLM_MODEL.strip()
        return "gpt-4o-mini" if self.llm_provider == "openai" else "gemini-3.5-flash-lite"

    @property
    def ai_configured(self) -> bool:
        return bool(self.LLM_API_KEY.strip())

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )


settings = Settings()