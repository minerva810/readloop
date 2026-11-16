"""Both authoring paths feed the same analysis without treating questions as opinions."""
import io
import json
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from ai.analysis.core.analyzer import LLMAnalyzer, WindowAnalyzer
from ai.analysis.data.io import load_reviews, load_windows
from ai.analysis.scripts.run import main as run_main
from ai.api.app import create_app
from ai.qa.qa_question_generator import generate_reading_questions, qa_answers_to_review_text
from ai.qa.schemas import QuestionGenerationInput, QuestionGenerationOutput


def submission():
    return {
        "question_set_id": "set-1",
        "questions": [
            {"question_id": "Q1", "question": "어떤 감정을 느꼈나요?", "question_type": "emotion", "answer_type": "descriptive"},
            {"question_id": "Q2", "question": "가장 마음에 든 요소는 무엇인가요?", "question_type": "aspect", "answer_type": "descriptive"},
            {"question_id": "Q3", "question": "어떤 부분이 아쉬웠나요?", "question_type": "evaluation", "answer_type": "descriptive"},
        ],
        "answers": [
            {"question_id": "Q3", "answer": "아쉬운 점은 없었어요."},
            {"question_id": "Q1", "answer": "후련했어요."},
            {"question_id": "Q2", "answer": "짧고 담백한 문장이요."},
        ],
    }


class RecordingClient:
    def __init__(self, config=None):
        self.config = config
        self.traces = []
        self.calls = []

    def generate(self, system, payload, schema):
        self.calls.append((system, payload, schema))
        self.traces.append({"status": "ok"})
        output = dict(sentiment="positive", emotions=[], aspects=[], reader_responses=[],
                      preferred_elements=[], disliked_elements=[], preferred_themes=[])
        if "review_analyses" in schema.model_fields:
            return schema(review_analyses=[{"review_id": row["review_id"],
                                            "analysis": {**output, "summary": "답변에 대한 요약"}}
                                           for row in payload["reviews"]],
                          batch_summary={"preferred_aspects": [], "disliked_aspects": [],
                                         "preferred_topics": [], "preferred_emotions": [], "summary": "이번 취향"},
                          profile={"summary": "누적 취향"})
        if "summary" in schema.model_fields:
            output["summary"] = "독서 경험 요약"
        return schema(**output)


class InputSourceTests(unittest.TestCase):
    def setUp(self):
        self.clients = []

        def factory(config):
            client = RecordingClient(config)
            self.clients.append(client)
            return client

        self.http = TestClient(create_app(client_factory=factory))
        self.request = {"user_id": "u1", "review_id": "r1", "book_id": "b1", "rating": 4}

    def test_default_review_retains_legacy_payload(self):
        result = self.http.post("/v1/reviews/analyze", json={**self.request, "review": "문장이 좋았어요."})
        self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(result.json()["input_type"], "review")
        self.assertEqual(self.clients[0].calls[0][1], {"review": "문장이 좋았어요.", "rating": 4})

    def test_qna_answers_are_structured_and_ordered(self):
        result = self.http.post("/v1/reviews/analyze", json={**self.request, "input_type": "qna", "qna": submission()})
        self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(result.json()["input_type"], "qna")
        self.assertNotIn("evidence", json.dumps(result.json()))
        system, payload, _ = self.clients[0].calls[0]
        self.assertNotIn("review", payload)
        self.assertEqual(payload["input_type"], "qna")
        self.assertEqual([row["question_id"] for row in payload["qna_answers"]], ["Q1", "Q2", "Q3"])
        self.assertEqual(payload["qna_answers"][0]["answer"], "후련했어요.")
        self.assertIn("never evidence of the user's opinions", system)
        self.assertNotIn("qna", result.json())  # Raw source is not echoed in API results.

    def test_invalid_or_ambiguous_source_is_rejected_before_inference(self):
        invalid = [
            {}, {"input_type": "unknown", "review": "text"}, {"input_type": "qna"},
            {"qna": submission()},
            {"input_type": "review", "review": "text", "qna": submission()},
            {"input_type": "qna", "review": "text", "qna": submission()},
        ]
        for data in invalid:
            with self.subTest(data=data):
                result = self.http.post("/v1/reviews/analyze", json={**self.request, **data})
                self.assertEqual(result.status_code, 422, result.text)
        self.assertTrue(all(not client.calls for client in self.clients))

    def test_submission_rejects_bad_ids_empty_answers_and_invalid_labels(self):
        mutations = [
            lambda q: q["answers"].pop(),
            lambda q: q["answers"][0].update(question_id="unknown"),
            lambda q: q["answers"][0].update(question_id="Q1"),
            lambda q: q["questions"][0].update(question_id="Q2"),
            lambda q: q["answers"][0].update(answer="  "),
            lambda q: q["answers"][0].update(answer="a" * 3001),
            lambda q: q["questions"][0].update(question_type="invalid"),
            lambda q: q["questions"][0].update(extra="unsupported"),
        ]
        for mutate in mutations:
            data = submission()
            mutate(data)
            with self.subTest(mutate=mutate):
                result = self.http.post("/v1/reviews/analyze", json={**self.request, "input_type": "qna", "qna": data})
                self.assertEqual(result.status_code, 422, result.text)
        self.assertTrue(all(not client.calls for client in self.clients))

    def test_mixed_window_analyzes_both_sources_in_one_call(self):
        reviews = [{"review_id": f"r{i}", "review": "글이 좋았어요."} for i in range(6)]
        reviews.append({"review_id": "r6", "input_type": "qna", "qna": submission()})
        result = self.http.post("/v1/profiles/generate", json={"user_id": "u1", "reviews": reviews})
        self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual([r["input_type"] for r in result.json()["review_analyses"]], ["review"] * 6 + ["qna"])
        self.assertEqual(len(self.clients[0].calls), 1)
        system, payload, _ = self.clients[0].calls[0]
        self.assertEqual(payload["reviews"][0], {"review_id": "r0", "review": "글이 좋았어요."})
        self.assertEqual(payload["reviews"][-1]["qna_answers"][0]["answer"], "후련했어요.")
        self.assertIn("Questions and question_type labels are context", system)

    def test_generation_schemas_are_used_by_generator(self):
        request = QuestionGenerationInput(book={"title": "읽은 책", "user_genre": "소설"})
        result = generate_reading_questions(**request.model_dump(mode="json"))
        parsed = QuestionGenerationOutput.model_validate(result)
        self.assertEqual(len(parsed.questions), 3)
        self.assertEqual(parsed.source, "rule_based")
        self.assertIn("question_type", QuestionGenerationOutput.model_json_schema()["$defs"]["Question"]["properties"])

    def test_text_adapter_does_not_treat_questions_as_user_text(self):
        data = submission()
        text = qa_answers_to_review_text(data["questions"], data["answers"])
        self.assertEqual(text, "후련했어요.\n\n짧고 담백한 문장이요.\n\n아쉬운 점은 없었어요.")
        self.assertNotIn(data["questions"][0]["question"], text)

    def test_review_only_policy_omits_rating_on_qna_too(self):
        client = RecordingClient()
        LLMAnalyzer(client, version=2, input_policy="review_only").analyze(
            input_type="qna", qna=submission(), rating=5)
        self.assertNotIn("rating", client.calls[0][1])

    def test_cli_loaders_and_execution_support_qna(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            source, output = root / "input.jsonl", root / "output.jsonl"
            source.write_text(json.dumps({"review_id": "r1", "input_type": "qna", "qna": submission()}), encoding="utf-8")
            self.assertEqual(load_reviews(source)[0].input_type, "qna")
            with patch("ai.analysis.scripts.run.JSONClient", RecordingClient), redirect_stdout(io.StringIO()):
                status = run_main(["--config", "ai/analysis/configs/openai.json", "--input", str(source),
                                   "--input-format", "reviews", "--output", str(output)])
            self.assertEqual(status, 0)
            record = json.loads(output.read_text(encoding="utf-8"))
            self.assertEqual(record["review_results"][0]["input_type"], "qna")
            windows = [{"review_id": f"r{i}", "title": "책", "author": "저자", "rating": 4,
                        "input_type": "qna", "qna": submission()} for i in range(7)]
            source.write_text(json.dumps({"user_id": "u1", "window_id": "w1", "reviews": windows}), encoding="utf-8")
            window = load_windows(source)[0]
            worker = WindowAnalyzer(RecordingClient(), version=2)
            before = worker.fingerprint(window.user_id, window.reviews)
            window.reviews[0].qna.answers[0].answer = "생각이 바뀌었어요."
            self.assertNotEqual(before, worker.fingerprint(window.user_id, window.reviews))
