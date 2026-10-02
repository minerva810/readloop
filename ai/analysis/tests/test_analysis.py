import copy
import io
import json
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest.mock import patch
from pydantic import ValidationError

from ai.analysis.analyzer import LLMAnalyzer
from ai.analysis.clients.json_client import JSONClient
from ai.analysis.config import ExperimentConfig, LLMConfig
from ai.analysis.scripts import compare, evaluate, evaluation_main
from ai.analysis.io import load_windows, load_reviews
from ai.analysis.scripts import AnalysisPipeline
from ai.analysis.run import format_elapsed, main, metadata
from ai.analysis.schemas.input_schema import AnalysisInput
from ai.analysis.schemas.output_schema import PreferenceProfile, ReviewResult

BASE = Path(__file__).resolve().parents[1]
INPUT = BASE / "data/samples/llm_windows.jsonl"


def window():
    return load_windows(INPUT)[0]


def config(name="test", provider="ollama"):
    return ExperimentConfig(name=name, llm=LLMConfig(provider=provider, endpoint="http://localhost/test", model=name))


class FakeClient:
    def __init__(self, config=None):
        self.calls = []
        self.traces = []
        self.config = config

    def generate(self, system, payload, schema):
        self.calls.append((system, payload, schema))
        self.traces.append({"status": "ok", "usage": {"prompt_tokens": 10, "completion_tokens": 5}})
        if schema is PreferenceProfile:
            return schema(preferred_aspects=[], disliked_aspects=[], preferred_topics=[], preferred_emotions=[], summary="Limited evidence.")
        return schema(sentiment="positive", emotions=["Sadness"], aspects=[], reader_responses=[])


def record(client=None):
    data = AnalysisPipeline(client or FakeClient()).analyze(window())
    return {"user_id": window().user_id, "window_id": window().window_id, "metadata": metadata(config(), INPUT),
            "latency_seconds": 1.0, "llm_calls": [], **data}


def gold(row):
    return {"user_id": row["user_id"], "window_id": row["window_id"],
            "review_analyses": [r["analysis"] for r in row["review_results"]]}


class ContractTests(unittest.TestCase):
    def test_seven_single_user_and_unique_ids(self):
        for kind in ("six", "eight", "owner", "duplicate", "empty"):
            with self.subTest(kind=kind):
                data = window().model_dump(mode="json")
                if kind == "six": data["reviews"].pop()
                if kind == "eight": data["reviews"].append(data["reviews"][0])
                if kind == "owner": data["reviews"][0]["user_id"] = "other"
                if kind == "duplicate": data["reviews"][1]["review_id"] = data["reviews"][0]["review_id"]
                if kind == "empty": data["reviews"][0]["review"] = " "
                with self.assertRaises(ValidationError): AnalysisInput.model_validate(data)

    def test_same_book_same_day_and_different_ranges_allowed(self):
        data = window().model_dump(mode="json")
        for r in data["reviews"]:
            r["book_id"] = "same-book"
            r.pop("user_id", None)
        parsed = AnalysisInput.model_validate(data)
        self.assertEqual(len(parsed.reviews), 7)
        self.assertNotEqual(parsed.reviews[0].page_range, parsed.reviews[1].page_range)

    def test_page_range(self):
        data = window().model_dump(mode="json")
        data["reviews"][0]["page_range"] = {"start": 80, "end": 70}
        with self.assertRaises(ValidationError): AnalysisInput.model_validate(data)

    def test_empty_emotions_and_reader_responses_allowed(self):
        result = ReviewResult(sentiment="neutral", emotions=[], aspects=[], reader_responses=[])
        self.assertEqual(result.emotions, [])
        with self.assertRaises(ValidationError):
            ReviewResult(sentiment="positive", emotions=[], aspects=[], reader_responses=[], invented=1)

    def test_reused_record_rejected(self):
        first = window().model_dump(mode="json")
        second = {**first, "window_id": "second"}
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "input.jsonl"
            path.write_text(json.dumps(first) + "\n" + json.dumps(second), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "reused"): load_windows(path)


class PipelineTests(unittest.TestCase):
    def test_provider_independent_payload_and_ids(self):
        a, b = FakeClient(config("a").llm), FakeClient(config("b", "chat_completions").llm)
        one = AnalysisPipeline(a).analyze(window())
        two = AnalysisPipeline(b).analyze(window())
        self.assertEqual(a.calls, b.calls)
        self.assertEqual(len(a.calls), 8)
        self.assertEqual(one["output"], two["output"])
        self.assertEqual(set(a.calls[0][1]), {"review"})
        self.assertEqual(one["output"]["review_analyses"][0]["sentiment"], "positive")
        self.assertEqual(one["output"]["review_analyses"][0]["emotions"], ["Sadness"])
        self.assertEqual(a.traces[0]["review_id"], window().reviews[0].review_id)

    def test_profile_failure_keeps_review_results(self):
        class BrokenProfile(FakeClient):
            def generate(self, system, payload, schema):
                if schema is PreferenceProfile: raise ValueError("profile failed")
                return super().generate(system, payload, schema)
        row = record(BrokenProfile())
        self.assertEqual(row["profile_status"], "error")
        self.assertEqual(len(row["review_results"]), 7)
        report = evaluate([gold(row)], [row])
        self.assertEqual(report["successful_reviews"], 7)
        self.assertEqual(report["review_failure_rate"], 0)
        self.assertEqual(report["record_failure_rate"], 1)

    def test_review_failure_continues_remaining_reviews(self):
        class BrokenReview(FakeClient):
            def generate(self, system, payload, schema):
                if payload.get("review") == window().reviews[0].review: raise ValueError("bad review")
                return super().generate(system, payload, schema)
        row = record(BrokenReview())
        self.assertEqual(sum(r["status"] == "ok" for r in row["review_results"]), 6)
        self.assertEqual(row["profile_status"], "skipped")

    def test_no_profile_mode(self):
        client = FakeClient()
        row = AnalysisPipeline(client, aggregate_profile=False).analyze(window())
        self.assertEqual(len(client.calls), 7)
        self.assertEqual(row["profile_status"], "skipped")
        self.assertEqual(row["status"], "ok")

    def test_progress_callback_reports_reviews_and_profile(self):
        progress = []
        source = window()
        AnalysisPipeline(FakeClient(), progress_callback=progress.append).analyze(source)
        self.assertEqual(progress, [f"review {review.review_id}" for review in source.reviews]
                         + [f"profile {source.window_id}: ok"])

    def test_evidence_validation_updates_call_status(self):
        for field, item in (("aspects", {"category": "STYLE_EXPRESSION", "target": "style", "sentiment": "positive", "evidence": "invented"}),
                            ("reader_responses", {"category": "INSIGHT_LEARNING", "evidence": "invented"})):
            class Hallucination(FakeClient):
                def generate(self, system, payload, schema):
                    result = super().generate(system, payload, schema).model_dump()
                    result[field] = [item]
                    return schema(**result)
            client = Hallucination()
            with self.assertRaisesRegex(ValueError, "substring"): LLMAnalyzer(client).analyze("actual")
            self.assertEqual(client.traces[-1]["status"], "error")


class ClientTests(unittest.TestCase):
    def test_wire_formats_and_usage(self):
        content = {"sentiment": "positive", "emotions": [], "aspects": [], "reader_responses": []}
        for provider in ("ollama", "chat_completions"):
            wire = ({"done": True, "done_reason": "stop", "message": {"content": json.dumps(content)}, "prompt_eval_count": 10, "eval_count": 5}
                    if provider == "ollama" else {"choices": [{"finish_reason": "stop", "message": {"content": json.dumps(content)}}], "usage": {"prompt_tokens": 10, "completion_tokens": 5}})
            client = JSONClient(config(provider=provider).llm)
            with patch("ai.analysis.clients.json_client.urlopen", return_value=io.BytesIO(json.dumps(wire).encode())):
                self.assertEqual(client.generate("system", {"review": "text"}, ReviewResult).sentiment, "positive")
            self.assertEqual(client.traces[0]["usage"]["prompt_tokens"], 10)

    def test_generation_options_and_same_messages(self):
        local = JSONClient(config().llm)
        api_config = config(provider="chat_completions").llm
        api_config.temperature = None
        api_config.token_limit_field = "max_completion_tokens"
        api = JSONClient(api_config)
        a, b = local.build_body("system", {}, ReviewResult), api.build_body("system", {}, ReviewResult)
        self.assertEqual(a["messages"], b["messages"])
        self.assertNotIn("format", a)
        self.assertNotIn("response_format", b)
        self.assertNotIn("temperature", b)
        self.assertIn("max_completion_tokens", b)
        local.config.response_format = "json_schema"
        api.config.response_format = "json_schema"
        self.assertIn("format", local.build_body("s", {}, ReviewResult))
        self.assertIn("response_format", api.build_body("s", {}, ReviewResult))

    def test_invalid_and_truncated_responses_fail(self):
        for finish, content in (("stop", "not JSON"), ("length", "{}")):
            wire = {"choices": [{"finish_reason": finish, "message": {"content": content}}]}
            client = JSONClient(config(provider="chat_completions").llm)
            with patch("ai.analysis.clients.json_client.urlopen", return_value=io.BytesIO(json.dumps(wire).encode())):
                with self.assertRaises(ValueError): client.generate("system", {}, ReviewResult)
            self.assertEqual(client.traces[0]["raw_content"], content)
            self.assertEqual(client.traces[0]["status"], "error")


class ComparisonTests(unittest.TestCase):
    def test_common_successful_review_metrics(self):
        a, b = record(), record()
        labels = gold(a)
        a["review_results"][0] = {"review_id": a["review_results"][0]["review_id"], "status": "error"}
        b["review_results"][1] = {"review_id": b["review_results"][1]["review_id"], "status": "error"}
        a["status"] = b["status"] = "error"
        report = compare([labels], {"a": [a], "b": [b]})
        self.assertEqual(report["common_successful_reviews"], 5)
        self.assertEqual(report["runs"]["a"]["paired_review_metrics"]["reviews"], 5)
        self.assertAlmostEqual(report["runs"]["a"]["review_failure_rate"], 1/7)

    def test_no_common_success_not_perfect_score(self):
        a, b = record(), record()
        labels = gold(a)
        for r in b["review_results"]: r.update(status="error")
        b["status"] = "error"
        report = compare([labels], {"a": [a], "b": [b]})
        self.assertEqual(report["common_successful_reviews"], 0)
        self.assertIsNone(report["runs"]["a"]["paired_review_metrics"])

    def test_input_hash_and_condition_differences(self):
        a, b = record(), record()
        b["metadata"]["config"]["prompt_language"] = "en"
        self.assertIn("prompt_language", compare([gold(a)], {"a": [a], "b": [b]})["condition_differences"])
        b["metadata"]["input_sha256"] = "different"
        with self.assertRaisesRegex(ValueError, "different input"): compare([gold(a)], {"a": [a], "b": [b]})

    def test_review_id_alignment_and_reader_response_metric(self):
        row = record()
        labels = gold(row)
        row["review_results"] = copy.deepcopy(row["review_results"])
        row["review_results"][0]["analysis"]["sentiment"] = "negative"
        row["review_results"][0]["analysis"]["reader_responses"] = [{"category": "INSIGHT_LEARNING", "evidence": "example"}]
        row["review_results"].reverse()
        report = evaluate([labels], [row])
        self.assertAlmostEqual(report["successful_review_metrics"]["sentiment"]["accuracy"], 6/7)
        self.assertEqual(report["successful_review_metrics"]["reader_response_evidence"]["precision"], 0)

    def test_unknown_and_missing_ids_rejected(self):
        row = record()
        labels = gold(row)
        row["review_results"].pop()
        with self.assertRaises(ValueError): evaluate([labels], [row])
        with self.assertRaises(ValueError): evaluate([labels], [])

    def test_missing_usage_not_reported_as_known_zero(self):
        row = record()
        row["llm_calls"] = [{"usage": {}}, {"usage": {"prompt_tokens": 12}}]
        report = evaluate([gold(row)], [row])
        usage = report["operational"]["usage"]["prompt_tokens"]
        self.assertEqual(usage["known_total"], 12)
        self.assertEqual(usage["calls_missing_usage"], 1)


class RunnerTests(unittest.TestCase):
    def test_format_elapsed(self):
        self.assertEqual(format_elapsed(0), "00h 00m 00s")
        self.assertEqual(format_elapsed(3661.9), "01h 01m 01s")

    def test_run_files_to_comparison_report(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            configs = []
            for name in ("model-a", "model-b"):
                path = root / f"{name}.json"
                path.write_text(config(name).model_dump_json(), encoding="utf-8")
                configs.append(str(path))
            console_output = io.StringIO()
            with patch("ai.analysis.run.JSONClient", FakeClient), redirect_stdout(console_output):
                self.assertEqual(main(["--input", str(INPUT), "--config", *configs, "--output-dir", str(root / "runs")]), 0)
            self.assertIn("model-a 총 소요 시간:", console_output.getvalue())
            self.assertIn("model-b 총 소요 시간:", console_output.getvalue())
            paths = [root / f"runs/{name}.jsonl" for name in ("model-a", "model-b")]
            labels = root / "gold.jsonl"
            labels.write_text(json.dumps(gold(json.loads(paths[0].read_text()))), encoding="utf-8")
            output = root / "report.json"
            with redirect_stdout(io.StringIO()):
                self.assertEqual(evaluation_main(["--gold", str(labels), "--predictions", *(str(p) for p in paths), "--output", str(output)]), 0)
            report = json.loads(output.read_text())
            self.assertEqual(report["common_successful_reviews"], 7)
            self.assertEqual(report["condition_differences"], [])

    def test_multiple_models_and_setup_failure_continuation(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            paths = []
            for name in ("bad", "good"):
                path = root / f"{name}.json"
                path.write_text(config(name).model_dump_json(), encoding="utf-8")
                paths.append(str(path))
            def factory(cfg):
                if cfg.model == "bad": raise ValueError("missing setup")
                return FakeClient(cfg)
            args = ["--input", str(INPUT), "--config", *paths, "--output-dir", str(root / "runs")]
            with patch("ai.analysis.run.JSONClient", side_effect=factory), redirect_stdout(io.StringIO()):
                self.assertEqual(main(args), 1)
            bad = json.loads((root / "runs/bad.jsonl").read_text())
            good = json.loads((root / "runs/good.jsonl").read_text())
            self.assertEqual(bad["status"], "error")
            self.assertEqual(good["status"], "ok")
            with patch("ai.analysis.run.JSONClient") as client, redirect_stderr(io.StringIO()):
                with self.assertRaises(SystemExit): main(args)
                client.assert_not_called()

    def test_validation_does_not_call_api(self):
        with patch("ai.analysis.run.JSONClient") as client, redirect_stdout(io.StringIO()):
            result = main(["--input", str(INPUT), "--config", str(BASE / "configs/api.json"), str(BASE / "configs/ollama.json"), "--validate-only"])
        self.assertEqual(result, 0)
        client.assert_not_called()

    def test_names_cannot_escape_output_directory(self):
        for name in ("../other", "a/b", "a\\b", ""):
            with self.assertRaises(ValidationError): config(name)


class SampleReviewTests(unittest.TestCase):
    def test_added_amazon_datasets_are_standalone_reviews(self):
        for filename in ("amazon_books_50words_500.jsonl", "amazon_books_100words_500.jsonl"):
            items = load_reviews(BASE / "data/samples" / filename)
            self.assertEqual(len(items), 500)
            self.assertEqual(items[0].review_id, "row-000001")
            self.assertFalse(hasattr(items[0], "user_id"))

    def test_review_inference_and_comparison_without_user_grouping(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            data = root / "reviews.jsonl"
            data.write_text(json.dumps({"rating": 1, "title": "not model input", "text": "A sad but excellent book."}), encoding="utf-8")
            model_config = root / "model.json"
            model_config.write_text(config().model_dump_json(), encoding="utf-8")
            output = root / "run.jsonl"
            with patch("ai.analysis.run.JSONClient", FakeClient), redirect_stdout(io.StringIO()):
                self.assertEqual(main(["--config", str(model_config), "--input", str(data), "--input-format", "reviews", "--output", str(output)]), 0)
            row = json.loads(output.read_text())
            self.assertNotIn("user_id", row)
            self.assertNotIn("window_id", row)
            self.assertEqual(row["profile_status"], "skipped")
            self.assertEqual(len(row["llm_calls"]), 1)
            self.assertFalse(row["metadata"]["config"]["aggregate_profile"])
            labels = {"unit": "review", **row["review_results"][0]["analysis"]}
            report = compare([labels], {"model": [row]})
            self.assertEqual(report["common_successful_reviews"], 1)
            self.assertEqual(report["runs"]["model"]["unit"], "review")

    def test_raw_review_errors_do_not_stop_next_rows(self):
        from ai.analysis.schemas.input_schema import DatasetReview
        class Broken(FakeClient):
            def generate(self, system, payload, schema):
                if payload.get("review") == "bad": raise ValueError("bad")
                return super().generate(system, payload, schema)
        pipeline = AnalysisPipeline(Broken())
        self.assertEqual(pipeline.analyze_single(DatasetReview(review_id="a", review="bad"))["status"], "error")
        self.assertEqual(pipeline.analyze_single(DatasetReview(review_id="b", review="good"))["status"], "ok")

    def test_book_metadata_csv_is_not_review_input(self):
        with self.assertRaises(ValueError): load_reviews(BASE / "data/samples/book_sample_10.csv")

    def test_duplicate_ids_rejected_but_equal_text_allowed(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "rows.jsonl"
            path.write_text('{"text":"same"}\n{"text":"same"}', encoding="utf-8")
            self.assertEqual(len(load_reviews(path)), 2)
            path.write_text('{"review_id":"a","text":"same"}\n{"review_id":"a","text":"same"}', encoding="utf-8")
            with self.assertRaises(ValueError): load_reviews(path)


if __name__ == "__main__":
    unittest.main()
