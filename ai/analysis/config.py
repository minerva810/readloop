from typing import Literal
from urllib.parse import urlsplit
from pydantic import Field, field_validator, model_validator
from .schemas.common import StrictModel


class LLMConfig(StrictModel):
    provider: Literal["ollama", "chat_completions"]
    endpoint: str
    model: str = Field(min_length=1)
    api_key_env: str | None = None
    temperature: float | None = Field(default=0, ge=0, le=2)
    max_tokens: int = Field(default=4096, ge=1)
    token_limit_field: Literal["max_tokens", "max_completion_tokens"] = "max_tokens"
    timeout_seconds: float = Field(default=120, gt=0)
    response_format: Literal["prompt", "json_schema"] = "prompt"
    context_length: int | None = Field(default=None, ge=1)

    @field_validator("endpoint")
    @classmethod
    def valid_endpoint(cls, value):
        url = urlsplit(value)
        if url.scheme not in ("http", "https") or not url.netloc or url.username or url.password or url.query:
            raise ValueError("Use a full HTTP(S) endpoint without credentials or query parameters")
        return value

    @model_validator(mode="after")
    def provider_options(self):
        if self.provider != "ollama" and self.context_length is not None:
            raise ValueError("context_length is an Ollama option")
        return self


class ExperimentConfig(StrictModel):
    name: str = Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")
    llm: LLMConfig
    prompt_language: Literal["ko", "en"] = "ko"
    input_policy: Literal["review_only"] = "review_only"
    aggregate_profile: bool = True
