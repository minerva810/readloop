from typing import Literal
from urllib.parse import urlsplit
from pydantic import Field, field_validator, model_validator
from ai.analysis.schemas.common import StrictModel


class LLMConfig(StrictModel):
    provider: Literal["ollama", "chat_completions"]
    endpoint: str
    endpoint_env: str | None = Field(default=None, min_length=1)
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
    version: Literal[1, 2] = 2
    name: str = Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")
    llm: LLMConfig
    prompt_language: Literal["ko", "en"] = "ko"
    input_policy: Literal["review_only", "review_rating"] = "review_only"
    aggregate_profile: bool = True
    batch_analysis: bool = False
    max_retries: int = Field(default=0, ge=0, le=3)


    @field_validator("version", mode="before")
    @classmethod
    def integer_version(cls, value):
        if type(value) is not int:
            raise ValueError("version must be an integer (1 or 2)")
        return value
