"""OpenAI wire contract and API integration without network calls."""
import io
import json
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from ai.analysis.clients.json_client import JSONClient
from ai.analysis.schemas.config import ExperimentConfig
from ai.analysis.schemas.output_schema import get_generation_schema, get_window_schema
from ai.api.app import create_app
from ai.api.tests.test_api import FakeClient


CONFIG = Path(__file__).resolve().parents[1] / "configs/openai.json"


def config():
    return ExperimentConfig.model_validate_json(CONFIG.read_text(encoding="utf-8"))


class OpenAITests(unittest.TestCase):
    def test_request_schema_for_reviews_and_windows(self):
        with patch.dict("os.environ", {"OPENAI_API_KEY": "test-key"}):
            client = JSONClient(config().llm)
        for schema in (get_generation_schema(2, True), get_window_schema(2)):
            body = client.build_body("Analyze", {"review": "A review"}, schema)
            self.assertEqual(body["max_completion_tokens"], 8192)
            self.assertNotIn("max_tokens", body)
            self.assertNotIn("options", body)
            self.assertTrue(body["response_format"]["json_schema"]["strict"])

            def check(node):
                if isinstance(node, dict):
                    self.assertNotIn("default", node)
                    if node.get("type") == "object":
                        self.assertIs(node["additionalProperties"], False)
                        self.assertEqual(set(node["required"]), set(node["properties"]))
                    for value in node.values():
                        check(value)
                elif isinstance(node, list):
                    for value in node:
                        check(value)

            check(body["response_format"]["json_schema"]["schema"])

    def test_missing_key_is_actionable(self):
        with patch.dict("os.environ", {}, clear=True):
            with self.assertRaisesRegex(ValueError, "OPENAI_API_KEY"):
                JSONClient(config().llm)

    def test_rest_api_sends_authenticated_openai_requests(self):
        selected = config()
        review = {"user_id": "u1", "review_id": "r1", "review": "A thoughtful book", "rating": 5}
        batch = {"user_id": "u1", "reviews": [
            {"review_id": f"r{i}", "review": "A thoughtful book", "rating": 5} for i in range(7)]}
        calls = []

        def respond(request, timeout):
            body = json.loads(request.data)
            calls.append(body)
            self.assertEqual(request.full_url, selected.llm.endpoint)
            self.assertEqual(request.get_header("Authorization"), "Bearer test-key")
            schema = (get_window_schema(2) if "reviews" in json.loads(body["messages"][1]["content"])
                      else get_generation_schema(2, True))
            output = FakeClient(selected.llm).generate("", json.loads(body["messages"][1]["content"]), schema)
            return io.BytesIO(json.dumps({"model": selected.llm.model,
                "choices": [{"finish_reason": "stop", "message": {"content": output.model_dump_json()}}],
                "usage": {"prompt_tokens": 100, "completion_tokens": 50}}).encode())

        with patch.dict("os.environ", {"OPENAI_API_KEY": "test-key"}), patch(
                "ai.analysis.clients.json_client.urlopen", side_effect=respond):
            http = TestClient(create_app(config=selected))
            for path, payload in (("/v1/reviews/analyze", review), ("/v1/profiles/generate", batch)):
                result = http.post(path, json=payload)
                self.assertEqual(result.status_code, 200, result.text)
                self.assertEqual(result.json()["metadata"]["provider"], "chat_completions")
                self.assertEqual(result.json()["metadata"]["model"], selected.llm.model)
        self.assertEqual(len(calls), 2)

    def test_refusal_is_not_treated_as_analysis(self):
        with patch.dict("os.environ", {"OPENAI_API_KEY": "test-key"}):
            client = JSONClient(config().llm)
        wire = {"choices": [{"finish_reason": "stop", "message": {"content": None, "refusal": "refused"}}]}
        with patch("ai.analysis.clients.json_client.urlopen", return_value=io.BytesIO(json.dumps(wire).encode())):
            with self.assertRaisesRegex(ValueError, "refused"):
                client.generate("Analyze", {}, get_generation_schema(2, True))
        self.assertEqual(client.traces[0]["status"], "error")
