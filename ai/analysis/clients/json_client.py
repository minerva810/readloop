"""Ollama native and Chat Completions compatible HTTP adapters."""
import json
import os
from pathlib import Path
from time import perf_counter
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from dotenv import dotenv_values

from ..schemas.config import LLMConfig


DOTENV_PATH = Path(__file__).resolve().parents[3] / ".env"
LOCAL_SCHEMA_CONSTRAINTS = {
    "array": {"maxItems"},
    "string": {"minLength", "maxLength"},
    "integer": {"minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf"},
    "number": {"minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf"},
}


def configured_value(name):
    value = os.environ.get(name, "").strip()
    if value:
        return value
    values = dotenv_values(DOTENV_PATH, encoding="utf-8-sig", interpolate=False)
    return (values.get(name) or "").strip()


def strict_schema(schema):
    """Build a common Chat Completions schema, with full validation done locally."""
    if isinstance(schema, list):
        return [strict_schema(item) for item in schema]
    if not isinstance(schema, dict):
        return schema
    schema_type = schema.get("type")
    omitted = LOCAL_SCHEMA_CONSTRAINTS.get(schema_type, set()) if isinstance(schema_type, str) else set()
    if schema_type == "array" and schema.get("minItems", 0) > 1:
        omitted = omitted | {"minItems"}
    result = {key: strict_schema(value) for key, value in schema.items()
              if key != "default" and key not in omitted}
    if result.get("type") == "object":
        result["additionalProperties"] = False
        result["required"] = list(result.get("properties", {}))
    return result


class JSONClient:
    def __init__(self, config: LLMConfig):
        self.config = config
        self.traces = []
        self.endpoint = config.endpoint
        if config.endpoint_env:
            endpoint = configured_value(config.endpoint_env)
            if not endpoint:
                raise ValueError(f"Set {config.endpoint_env} in the project .env file or process environment")
            self.endpoint = LLMConfig.valid_endpoint(endpoint)
        if config.model.startswith("REPLACE_WITH_"):
            raise ValueError("Set the router model ID using --model or llm.model in its config file")
        self.api_key = configured_value(config.api_key_env) if config.api_key_env else None
        if config.api_key_env and not self.api_key:
            raise ValueError(f"Set {config.api_key_env} in the project .env file or process environment")

    def build_body(self, system, payload, schema):
        config = self.config
        specification = schema.model_json_schema()
        instruction = system + "\nReturn only one JSON object matching this JSON Schema. No markdown.\n" + json.dumps(specification, ensure_ascii=False)
        body = {"model": config.model, "stream": False, "messages": [
            {"role": "system", "content": instruction},
            {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
        ]}
        if config.provider == "ollama":
            options = {"num_predict": config.max_tokens}
            if config.temperature is not None:
                options["temperature"] = config.temperature
            if config.context_length is not None:
                options["num_ctx"] = config.context_length
            body["options"] = options
            if config.response_format == "json_schema":
                body["format"] = specification
        else:
            body[config.token_limit_field] = config.max_tokens
            if config.temperature is not None:
                body["temperature"] = config.temperature
            if config.response_format == "json_schema":
                body["response_format"] = {"type": "json_schema", "json_schema": {
                    "name": schema.__name__, "strict": True, "schema": strict_schema(specification),
                }}
        return body

    def generate(self, system, payload, schema):
        body = self.build_body(system, payload, schema)
        headers = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = "Bearer " + self.api_key
        request = Request(self.endpoint, data=json.dumps(body).encode("utf-8"), headers=headers, method="POST")
        trace = {"schema": schema.__name__, "status": "error"}
        self.traces.append(trace)
        started = perf_counter()
        try:
            try:
                with urlopen(request, timeout=self.config.timeout_seconds) as response:
                    result = json.load(response)
            except HTTPError as exc:
                message = f"LLM HTTP {exc.code}"
                if exc.code == 400:
                    try:
                        body = json.loads(exc.read(16384))
                        error = body.get("error") if isinstance(body, dict) else None
                        detail = error.get("message") if isinstance(error, dict) else None
                        if isinstance(detail, str) and detail.strip():
                            if self.api_key:
                                detail = detail.replace(self.api_key, "[redacted]")
                            message += ": " + " ".join(detail.split())[:500]
                    except (ValueError, OSError, AttributeError):
                        pass
                raise RuntimeError(message) from None
            trace["response_model"] = result.get("model")
            if self.config.provider == "ollama":
                trace["usage"] = {"prompt_tokens": result.get("prompt_eval_count"), "completion_tokens": result.get("eval_count")}
                trace["finish_reason"] = result.get("done_reason")
                trace["raw_content"] = result.get("message", {}).get("content")
                if not result.get("done") or result.get("done_reason") == "length":
                    raise ValueError("Incomplete Ollama response")
            else:
                trace["usage"] = result.get("usage", {})
                choice = result["choices"][0]
                trace["finish_reason"] = choice.get("finish_reason")
                trace["raw_content"] = choice["message"].get("content")
                if choice["message"].get("refusal"):
                    raise ValueError("Model refused the analysis request")
                if choice.get("finish_reason") != "stop":
                    raise ValueError("Incomplete or non-text Chat Completions response")
            parsed = schema.model_validate_json(trace["raw_content"])
            trace["status"] = "ok"
            return parsed
        except Exception as exc:
            trace["error_type"] = type(exc).__name__
            raise
        finally:
            trace["latency_seconds"] = perf_counter() - started
