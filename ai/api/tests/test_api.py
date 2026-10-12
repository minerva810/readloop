import copy
import unittest
from concurrent.futures import ThreadPoolExecutor
from threading import Event
from urllib.error import URLError

from fastapi.testclient import TestClient

from ai.api.app import create_app


class FakeClient:
    def __init__(self, config):
        self.traces = []
        self.calls = []

    def generate(self, system, payload, schema):
        self.calls.append(payload)
        self.traces.append({"status": "ok"})
        fields = schema.model_fields
        if "sentiment" in fields:
            return schema(sentiment="positive", emotions=["Interest"], aspects=[],
                          reader_responses=[], preferred_elements=[], disliked_elements=[],
                          preferred_themes=[], summary="문장이 인상적이다.")
        if "preferred_aspects" in fields:
            return schema(preferred_aspects=["문장"], disliked_aspects=[], preferred_topics=[],
                          preferred_emotions=["Interest"], summary="문장 표현을 선호한다.")
        return schema(summary="문장 표현을 선호하는 독자이다.")


class APITests(unittest.TestCase):
    def setUp(self):
        self.clients = []

        def factory(config):
            client = FakeClient(config)
            self.clients.append(client)
            return client

        self.app = create_app(client_factory=factory)
        self.http = TestClient(self.app)
        self.review = {"user_id": "u1", "review_id": "r1", "book_id": "b1",
                       "review": "문장이 인상적이다.", "rating": 5}
        self.batch = {"user_id": "u1", "reviews": [
            {k: v for k, v in {**self.review, "review_id": f"r{i}"}.items() if k != "user_id"}
            for i in range(7)]}

    def test_single_and_request_isolation(self):
        for _ in range(2):
            response = self.http.post("/v1/reviews/analyze", json=self.review)
            self.assertEqual(response.status_code, 200, response.text)
            body = response.json()
            self.assertEqual(body["review_id"], "r1")
            self.assertEqual(body["metadata"]["model"], "qwen3:8b")
            self.assertEqual(body["analysis"]["sentiment"], "positive")
            self.assertNotIn("llm_calls", body)
        self.assertEqual(len(self.clients), 2)
        self.assertEqual(self.clients[0].calls[0]["rating"], 5)

    def test_profile_and_existing_profile(self):
        for existing in (None, {"user_id": "u1", "summary": "역사도 선호한다."}):
            response = self.http.post("/v1/profiles/generate", json={**self.batch, "existing_profile": existing})
            self.assertEqual(response.status_code, 200, response.text)
            body = response.json()
            self.assertEqual(len(body["review_analyses"]), 7)
            self.assertEqual(body["profile"]["user_id"], "u1")
            self.assertEqual(len(self.clients[-1].calls), 9)
            self.assertEqual(self.clients[-1].calls[-1]["existing_profile"], existing["summary"] if existing else None)

    def test_validation_before_inference(self):
        invalid = []
        invalid.append({**self.batch, "reviews": self.batch["reviews"][:6]})
        duplicate = copy.deepcopy(self.batch)
        duplicate["reviews"][1]["review_id"] = "r0"
        invalid.append(duplicate)
        invalid.append({**self.batch, "existing_profile": {"user_id": "u2", "summary": "다른 사용자"}})
        for payload in invalid:
            self.assertEqual(self.http.post("/v1/profiles/generate", json=payload).status_code, 422)
        for changes in ({"review": " "}, {"rating": 6}, {"unexpected": True}, {"review": "x" * 12001}):
            self.assertEqual(self.http.post("/v1/reviews/analyze", json={**self.review, **changes}).status_code, 422)
        self.assertTrue(all(not client.calls for client in self.clients))

    def test_model_errors_and_no_partial_response(self):
        for error, status in ((TimeoutError("private"), 504),
                              (URLError("private"), 503), (ValueError("private"), 502)):
            class BrokenClient(FakeClient):
                def generate(self, *args):
                    raise error
            http = TestClient(create_app(client_factory=BrokenClient))
            response = http.post("/v1/profiles/generate", json=self.batch)
            self.assertEqual(response.status_code, status, response.text)
            self.assertNotIn("private", response.text)
            self.assertNotIn("profile", response.json())

    def test_busy_and_lock_release(self):
        started, release = Event(), Event()

        class BlockingClient(FakeClient):
            def generate(self, *args):
                started.set()
                if not release.wait(5):
                    raise TimeoutError()
                return super().generate(*args)

        http = TestClient(create_app(client_factory=BlockingClient))
        with ThreadPoolExecutor(max_workers=1) as pool:
            first = pool.submit(http.post, "/v1/reviews/analyze", json=self.review)
            try:
                self.assertTrue(started.wait(5))
                second = http.post("/v1/reviews/analyze", json=self.review)
                self.assertEqual(second.status_code, 503)
                self.assertEqual(second.headers["Retry-After"], "5")
                self.assertEqual(http.get("/health").status_code, 200)
            finally:
                release.set()
            self.assertEqual(first.result().status_code, 200)
        self.assertEqual(http.post("/v1/reviews/analyze", json=self.review).status_code, 200)

    def test_openapi(self):
        response = self.http.get("/openapi.json")
        self.assertEqual(response.status_code, 200)
        self.assertIn("/v1/profiles/generate", response.json()["paths"])


if __name__ == "__main__":
    unittest.main()
