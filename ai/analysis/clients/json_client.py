"""Ollama native and Chat Completions compatible HTTP adapters."""
import json
import os
from time import perf_counter
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from ..schemas.config import LLMConfig


def strict_schema(schema):
    """Require every object property for OpenAI Structured Outputs."""
    if isinstance(schema, list):
        return [strict_schema(item) for item in schema]
    if not isinstance(schema, dict):
        return schema
    result = {key: strict_schema(value) for key, value in schema.items() if key != "default"}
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
            endpoint = os.environ.get(config.endpoint_env, "").strip()
            if not endpoint:
                raise ValueError(f"Missing or empty endpoint environment variable: {config.endpoint_env}")
            self.endpoint = LLMConfig.valid_endpoint(endpoint)
        if config.model.startswith("REPLACE_WITH_"):
            raise ValueError("Set the router model ID using --model or llm.model in its config file")
        self.api_key = os.environ.get(config.api_key_env) if config.api_key_env else None
        if config.api_key_env and not self.api_key:
            raise ValueError(f"Missing or empty API key environment variable: {config.api_key_env}")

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
                raise RuntimeError(f"LLM HTTP {exc.code}") from None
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
