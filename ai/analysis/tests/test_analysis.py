import copy
import io
import json
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest.mock import patch
from pydantic import ValidationError

from ai.analysis.core.analyzer import LLMAnalyzer
from ai.analysis.clients.json_client import JSONClient
from ai.analysis.schemas.config import ExperimentConfig, LLMConfig
from ai.analysis.scripts.evaluate import compare, evaluate, main as evaluation_main
from ai.analysis.data.io import load_windows, load_reviews
from ai.analysis.core.pipeline import AnalysisPipeline
from ai.analysis.scripts.run import format_elapsed, main, metadata
from ai.analysis.schemas.input_schema import AnalysisInput
from ai.analysis.schemas.output_schema import PreferenceProfile, ReviewResult

BASE = Path(__file__).resolve().parents[1]
INPUT = BASE / "data/samples/llm_windows.jsonl"


def window():
    return load_windows(INPUT)[0]


def config(name="test", provider="ollama"):
    return ExperimentConfig(version=1, name=name, llm=LLMConfig(provider=provider, endpoint="http://localhost/test", model=name))


class FakeClient:
    def __init__(self, config=None):
        self.calls = []
        self.traces = []
        self.config = config

    def generate(self, system, payload, schema):
        self.calls.append((system, payload, schema))
        self.traces.append({"status": "ok", "usage": {"prompt_tokens": 10, "completion_tokens": 5}})
        if "review_analyses" in schema.model_fields:
            analysis = dict(sentiment="positive", emotions=["Sadness"], aspects=[], reader_responses=[],
                            preferred_elements=[], disliked_elements=[], preferred_themes=[], summary="Review summary.")
            return schema(review_analyses=[{"review_id": r["review_id"], "analysis": analysis} for r in payload["reviews"]],
                          batch_summary=dict(preferred_aspects=[], disliked_aspects=[], preferred_topics=[],
                                             preferred_emotions=[], summary="This batch shows interest in identity."),
                          profile=dict(summary="Updated preferences, preserving previous patterns."))
        if schema is PreferenceProfile:
            return schema(preferred_aspects=[], disliked_aspects=[], preferred_topics=[], preferred_emotions=[], summary="Limited evidence.")
        return schema(sentiment="positive", emotions=["Sadness"], aspects=[], reader_responses=[], preferred_elements=[], disliked_elements=[], preferred_themes=[])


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
        self.assertEqual(len(a.calls), 1)
        self.assertEqual(one["output"], two["output"])
        self.assertEqual(set(a.calls[0][1]), {"reviews", "existing_profile"})
        self.assertEqual(len(a.calls[0][1]["reviews"]), 7)
        self.assertEqual(one["output"]["review_analyses"][0]["sentiment"], "positive")
        self.assertEqual(one["output"]["review_analyses"][0]["emotions"], ["Sadness"])
        self.assertEqual(a.traces[0]["stage"], "window")

    def test_profile_failure_fails_entire_window(self):
        class BrokenProfile(FakeClient):
            def generate(self, system, payload, schema):
                result = super().generate(system, payload, schema).model_dump()
                result.pop("profile")
                return schema.model_validate(result)
        row = record(BrokenProfile())
        self.assertEqual(row["profile_status"], "error")
        self.assertEqual(len(row["review_results"]), 7)
        report = evaluate([gold(record())], [row])
        self.assertEqual(report["successful_reviews"], 0)
        self.assertEqual(report["review_failure_rate"], 1)
        self.assertEqual(report["record_failure_rate"], 1)

    def test_review_failure_fails_entire_window(self):
        class BrokenReview(FakeClient):
            def generate(self, system, payload, schema):
                result = super().generate(system, payload, schema).model_dump()
                result["review_analyses"][0]["analysis"]["sentiment"] = "invalid"
                return schema.model_validate(result)
        row = record(BrokenReview())
        self.assertEqual(sum(r["status"] == "ok" for r in row["review_results"]), 0)
        self.assertEqual(row["profile_status"], "error")

    def test_window_always_generates_profile(self):
        client = FakeClient()
        row = AnalysisPipeline(client, aggregate_profile=False).analyze(window())
        self.assertEqual(len(client.calls), 1)
        self.assertEqual(row["profile_status"], "ok")
        self.assertEqual(row["status"], "ok")

    def test_progress_callback_reports_reviews_and_profile(self):
        progress = []
        source = window()
        AnalysisPipeline(FakeClient(), progress_callback=progress.append).analyze(source)
        self.assertEqual(progress, [f"window {source.window_id}: ok"])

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
        labels = copy.deepcopy(gold(row))
        row["review_results"] = copy.deepcopy(row["review_results"])
        row["review_results"][0]["analysis"]["sentiment"] = "negative"
        row["review_results"][0]["analysis"]["reader_responses"] = [{"category": "INSIGHT_LEARNING", "evidence": "example"}]
        row["review_results"].reverse()
        report = evaluate([labels], [row])
        self.assertAlmostEqual(report["successful_review_metrics"]["sentiment"]["accuracy"], 6/7)
        self.assertEqual(report["successful_review_metrics"]["reader_response_evidence"]["precision"], 0)

    def test_unknown_and_missing_ids_rejected(self):
        row = record()
        labels = copy.deepcopy(gold(row))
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
            with patch("ai.analysis.scripts.run.JSONClient", FakeClient), redirect_stdout(console_output):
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
            with patch("ai.analysis.scripts.run.JSONClient", side_effect=factory), redirect_stdout(io.StringIO()):
                self.assertEqual(main(args), 1)
            bad = json.loads((root / "runs/bad.jsonl").read_text())
            good = json.loads((root / "runs/good.jsonl").read_text())
            self.assertEqual(bad["status"], "error")
            self.assertEqual(good["status"], "ok")
            with patch("ai.analysis.scripts.run.JSONClient") as client, redirect_stderr(io.StringIO()):
                with self.assertRaises(SystemExit): main(args)
                client.assert_not_called()

    def test_validation_does_not_call_api(self):
        with patch("ai.analysis.scripts.run.JSONClient") as client, redirect_stdout(io.StringIO()):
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
            with patch("ai.analysis.scripts.run.JSONClient", FakeClient), redirect_stdout(io.StringIO()):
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


class TaxonomyVersionTests(unittest.TestCase):
    def test_version_specific_schema_and_prompt(self):
        from ai.analysis.schemas.output_schema import get_schemas
        for version, accepted, rejected in ((1, "STYLE_EXPRESSION", "AUTHOR_STYLE"), (2, "AUTHOR_STYLE", "STYLE_EXPRESSION")):
            schema = get_schemas(version).ReviewResult
            data = dict(sentiment="positive", emotions=[], aspects=[dict(category=accepted, target="style", sentiment="positive", evidence="style")], reader_responses=[])
            schema.model_validate(data)
            data["aspects"][0]["category"] = rejected
            with self.assertRaises(ValidationError):
                schema.model_validate(data)
            for language in ("ko", "en"):
                analyzer = LLMAnalyzer(FakeClient(), language, version)
                self.assertIn("- " + accepted, analyzer.system)
                self.assertFalse(any(line == "- " + rejected or line.startswith("- " + rejected + " :") for line in analyzer.system.splitlines()))
                body = JSONClient(config().llm).build_body(analyzer.system, {"review": "style"}, schema)
                self.assertIn(accepted, body["messages"][0]["content"])

    def test_v2_pipeline_profile_and_evaluation(self):
        from ai.analysis.schemas.output_schema import get_schemas
        schemas = get_schemas(2)
        class V2Client(FakeClient):
            def generate(self, system, payload, schema):
                if "review_analyses" in schema.model_fields:
                    result = super().generate(system, payload, schema).model_dump()
                    for row, source in zip(result["review_analyses"], payload["reviews"]):
                        row["analysis"]["aspects"] = [dict(category="AUTHOR_STYLE", target="style", sentiment="positive", evidence=source["review"])]
                    return schema.model_validate(result)
                if schema is schemas.PreferenceProfile:
                    return schema(preferred_aspects=[], disliked_aspects=[], preferred_topics=[], preferred_emotions=[], summary="Limited evidence.")
                text = payload["review"]
                return schema(sentiment="positive", emotions=[], aspects=[dict(category="AUTHOR_STYLE", target="style", sentiment="positive", evidence=text)], reader_responses=[], preferred_elements=[], disliked_elements=[], preferred_themes=[])
        cfg = config().model_copy(update={"version": 2})
        row = {"user_id": window().user_id, "window_id": window().window_id,
               "metadata": metadata(cfg, INPUT), "latency_seconds": 1.0,
               **AnalysisPipeline(V2Client(), version=2).analyze(window())}
        self.assertEqual(row["profile_status"], "ok")
        self.assertEqual(compare([gold(row)], {"v2": [row]})["runs"]["v2"]["paired_review_metrics"]["aspect_target"]["f1"], 1.0)
        old = record()
        with self.assertRaisesRegex(ValueError, "different taxonomy"):
            compare([gold(row)], {"v2": [row], "v1": [old]})
        with self.assertRaises(ValidationError):
            ExperimentConfig.model_validate({**cfg.model_dump(), "version": 3})


class RatingInputTests(unittest.TestCase):
    def test_rating_payload_both_providers(self):
        for provider in ("ollama", "chat_completions"):
            client = FakeClient(config(provider=provider).llm)
            pipeline = AnalysisPipeline(client, version=2, input_policy="review_rating", aggregate_profile=False)
            pipeline.analyze(window())
            self.assertEqual(len(client.calls), 1)
            _, payload, schema = client.calls[0]
            for source, review in zip(window().reviews, payload["reviews"]):
                self.assertEqual(review, {"review_id": source.review_id, "review": source.review, "rating": source.rating})
                self.assertIn("COGNITIVE_RESPONSE", schema.model_json_schema()["$defs"]["ReaderResponse"]["enum"])
                self.assertNotIn("INSIGHT_LEARNING", schema.model_json_schema()["$defs"]["ReaderResponse"]["enum"])

    def test_optional_dataset_rating_and_range(self):
        from ai.analysis.schemas.input_schema import DatasetReview
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "reviews.jsonl"
            path.write_text(json.dumps({"text": "great", "rating": 4.5}) + "\n" + json.dumps({"text": "plain"}), encoding="utf-8")
            items = load_reviews(path)
            client = FakeClient()
            pipeline = AnalysisPipeline(client, version=2, input_policy="review_rating", aggregate_profile=False)
            for item in items:
                pipeline.analyze_single(item)
            self.assertEqual(client.calls[0][1], {"review": "great", "rating": 4.5})
            self.assertEqual(client.calls[1][1], {"review": "plain"})
        for value in (0, 5.1):
            with self.assertRaises(ValidationError):
                DatasetReview(review_id="r", review="text", rating=value)

    def test_cognitive_response_validation_and_metric(self):
        from ai.analysis.schemas.output_schema import get_schemas
        from ai.analysis.scripts.evaluate import score_reviews
        schemas = get_schemas(2)
        result = schemas.ReviewResult(sentiment="neutral", emotions=[], aspects=[], reader_responses=[dict(category="COGNITIVE_RESPONSE", evidence="thought")])
        metric = score_reviews([result], [result], version=2)
        self.assertEqual(metric["reader_response"]["per_label"]["COGNITIVE_RESPONSE"]["f1"], 1.0)
        data = result.model_dump(mode="json")
        data["reader_responses"][0]["category"] = "INSIGHT_LEARNING"
        with self.assertRaises(ValidationError):
            schemas.ReviewResult.model_validate(data)


class BatchFlowTests(unittest.TestCase):
    class BatchClient(FakeClient):
        def generate(self, system, payload, schema):
            if "review_analyses" in schema.model_fields:
                return super().generate(system, payload, schema)
            self.calls.append((system, payload, schema))
            self.traces.append({"status": "ok", "usage": {"prompt_tokens": 10, "completion_tokens": 5}})
            if schema.__name__ == "BatchSummary":
                return schema(preferred_aspects=[], disliked_aspects=[], preferred_topics=[], preferred_emotions=[], summary="This batch shows interest in identity.")
            if schema.__name__ == "ProfileSummary":
                return schema(summary="Updated preferences, preserving previous patterns.")
            return schema(sentiment="positive", emotions=[], aspects=[], reader_responses=[], summary="The reader found the review subject interesting.", preferred_elements=[], disliked_elements=[], preferred_themes=[])

    def test_batch_reviews_summaries_and_classification_evaluation(self):
        client = self.BatchClient()
        cfg = config().model_copy(update={"version": 2, "batch_analysis": True, "aggregate_profile": False})
        row = {"user_id": window().user_id, "window_id": window().window_id,
               "metadata": metadata(cfg, INPUT), "latency_seconds": 1.0,
               **AnalysisPipeline(client, version=2, batch_analysis=True).analyze(window())}
        self.assertEqual(row["batch_status"], "ok")
        self.assertEqual(row["profile_status"], "ok")
        self.assertEqual(len(client.calls), 1)
        self.assertEqual(client.traces[-1]["stage"], "window")
        self.assertTrue(all(r["analysis"]["summary"] for r in row["review_results"]))
        labels = copy.deepcopy(gold(row))
        for r in labels["review_analyses"]:
            r.pop("summary")
        self.assertEqual(compare([labels], {"batch": [row]})["runs"]["batch"]["successful_reviews"], 7)

    def test_failed_window_has_no_partial_results(self):
        class BrokenReview(self.BatchClient):
            def generate(self, system, payload, schema):
                if payload["reviews"][0]["review"] == window().reviews[0].review:
                    raise ValueError("review failure")
                return super().generate(system, payload, schema)
        row = AnalysisPipeline(BrokenReview(), version=2, batch_analysis=True).analyze(window())
        self.assertEqual(row["batch_status"], "error")
        self.assertEqual(sum(r["status"] == "ok" for r in row["review_results"]), 0)
        self.assertNotIn("batch_summary", row)

    def test_failed_batch_fails_entire_window(self):
        class BrokenBatch(self.BatchClient):
            def generate(self, system, payload, schema):
                result = super().generate(system, payload, schema).model_dump()
                result["batch_summary"]["preferred_emotions"] = ["invalid"]
                return schema.model_validate(result)
        row = AnalysisPipeline(BrokenBatch(), version=2, batch_analysis=True).analyze(window())
        self.assertEqual(row["batch_status"], "error")
        self.assertEqual(sum(r["status"] == "ok" for r in row["review_results"]), 0)

    def test_profile_update_and_user_isolation(self):
        from ai.analysis.scripts.profile_summary import update_profile
        batch = AnalysisPipeline(self.BatchClient(), version=2, batch_analysis=True).analyze(window())["batch_summary"]
        source = dict(user_id="U0001", existing_profile=dict(user_id="U0001", summary="Previous preference."), batch_summary=batch)
        client = self.BatchClient()
        profile = update_profile(source, client)
        self.assertEqual(profile.user_id, "U0001")
        self.assertEqual(len(client.calls), 1)
        self.assertEqual(client.calls[0][1]["existing_profile"], "Previous preference.")
        self.assertEqual(set(client.calls[0][1]), {"existing_profile", "batch_summary"})
        source["existing_profile"]["user_id"] = "OTHER"
        with self.assertRaises(ValidationError):
            update_profile(source, client)
        self.assertEqual(len(client.calls), 1)
        source["existing_profile"] = None
        update_profile(source, client)
        self.assertIsNone(client.calls[-1][1]["existing_profile"])

    def test_batch_runner_and_profile_cli(self):
        from ai.analysis.scripts.profile_summary import main as profile_main
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            cfg = root / "config.json"
            cfg.write_text(config().model_copy(update={"version": 2, "batch_analysis": True, "aggregate_profile": False}).model_dump_json(), encoding="utf-8")
            out = root / "batch.jsonl"
            with patch("ai.analysis.scripts.run.JSONClient", self.BatchClient), redirect_stdout(io.StringIO()):
                self.assertEqual(main(["--config", str(cfg), "--input", str(INPUT), "--output", str(out)]), 0)
            row = json.loads(out.read_text(encoding="utf-8"))
            self.assertEqual(len(row["llm_calls"]), 1)
            request = root / "profile_input.json"
            request.write_text(json.dumps(dict(user_id=row["user_id"], existing_profile=None, batch_summary=row["batch_summary"])), encoding="utf-8")
            output = root / "profile.json"
            with patch("ai.analysis.scripts.profile_summary.JSONClient", self.BatchClient):
                self.assertEqual(profile_main(["--config", str(cfg), "--input", str(request), "--output", str(output)]), 0)
            self.assertEqual(json.loads(output.read_text(encoding="utf-8"))["profile"]["user_id"], row["user_id"])


class ReviewPreferenceTests(unittest.TestCase):
    def test_generation_requires_preferences_but_old_records_load(self):
        from ai.analysis.schemas.output_schema import get_schemas, get_generation_schema
        data = dict(sentiment="neutral", emotions=[], aspects=[], reader_responses=[])
        for version in (1, 2):
            self.assertEqual(get_schemas(version).ReviewResult.model_validate(data).preferred_elements, [])
            with self.assertRaises(ValidationError):
                get_generation_schema(version).model_validate(data)
            generated = get_generation_schema(version).model_validate({**data, "preferred_elements": [], "disliked_elements": [], "preferred_themes": []})
            self.assertEqual(generated.preferred_themes, [])

    def test_all_preference_evidence_is_checked(self):
        for field, key in (("preferred_elements", "element"), ("disliked_elements", "element"), ("preferred_themes", "theme")):
            class PreferenceClient(FakeClient):
                def generate(self, system, payload, schema):
                    data = super().generate(system, payload, schema).model_dump()
                    data[field] = [{key: "specific preference", "evidence": "invented"}]
                    return schema.model_validate(data)
            client = PreferenceClient()
            with self.assertRaisesRegex(ValueError, "substring"):
                LLMAnalyzer(client, version=2).analyze("original review")
            self.assertEqual(client.traces[-1]["status"], "error")

    def test_preferences_survive_batch_and_evaluation(self):
        class PreferenceClient(BatchFlowTests.BatchClient):
            def generate(self, system, payload, schema):
                result = super().generate(system, payload, schema)
                if "reviews" in payload:
                    data = result.model_dump()
                    for row, source in zip(data["review_analyses"], payload["reviews"]):
                        row["analysis"]["preferred_elements"] = [{"element": "character portrayal", "evidence": source["review"]}]
                        row["analysis"]["preferred_themes"] = [{"theme": "identity", "evidence": source["review"]}]
                    return schema.model_validate(data)
                if "review" in payload:
                    data = result.model_dump()
                    data["preferred_elements"] = [{"element": "character portrayal", "evidence": payload["review"]}]
                    data["preferred_themes"] = [{"theme": "identity", "evidence": payload["review"]}]
                    return schema.model_validate(data)
                return result
        client = PreferenceClient()
        cfg = config().model_copy(update={"version": 2, "batch_analysis": True})
        row = {"user_id": window().user_id, "window_id": window().window_id,
               "metadata": metadata(cfg, INPUT), "latency_seconds": 1.0,
               **AnalysisPipeline(client, version=2, batch_analysis=True).analyze(window())}
        self.assertEqual(row["status"], "ok")
        self.assertEqual(len(client.calls), 1)
        self.assertEqual(row["output"]["review_analyses"][0]["preferred_themes"][0]["theme"], "identity")
        self.assertEqual(row["output"]["review_analyses"][0]["preferred_elements"][0]["element"], "character portrayal")
        labels = copy.deepcopy(gold(row))
        for review in labels["review_analyses"]:
            for field in ("preferred_elements", "disliked_elements", "preferred_themes"):
                review.pop(field)
        self.assertEqual(compare([labels], {"preferences": [row]})["runs"]["preferences"]["successful_reviews"], 7)

    def test_preference_items_reject_empty_and_unknown_fields(self):
        from ai.analysis.schemas.output_schema import ElementPreference, ThemePreference
        for schema, key in ((ElementPreference, "element"), (ThemePreference, "theme")):
            for data in ({key: "", "evidence": "quote"}, {key: "target", "evidence": ""},
                         {key: "target", "evidence": "quote", "invented": True}):
                with self.assertRaises(ValidationError):
                    schema.model_validate(data)


class RetryResumeTests(unittest.TestCase):
    def test_evidence_retry_feedback_and_attempt_history(self):
        class CorrectOnRetry(FakeClient):
            def generate(self, system, payload, schema):
                result = super().generate(system, payload, schema)
                data = result.model_dump()
                evidence = "human memory" if len(self.calls) == 1 else payload["review"]
                data["aspects"] = [dict(category="TOPIC_IDEA", target="memory", sentiment="neutral", evidence=evidence)]
                return schema.model_validate(data)
        client = CorrectOnRetry()
        result = LLMAnalyzer(client, version=2, max_retries=1).analyze("original review")
        self.assertEqual(result.aspects[0].evidence, "original review")
        self.assertIn("aspects.0.evidence", client.calls[1][0])
        self.assertEqual([t["status"] for t in client.traces], ["error", "ok"])
        self.assertEqual([t["attempt"] for t in client.traces], [1, 2])

    def test_retry_exhaustion_is_bounded(self):
        class AlwaysInvalid(FakeClient):
            def generate(self, system, payload, schema):
                result = super().generate(system, payload, schema)
                data = result.model_dump()
                data["preferred_elements"] = [dict(element="style", evidence="invented")]
                return schema.model_validate(data)
        client = AlwaysInvalid()
        with self.assertRaisesRegex(ValueError, "preferred_elements.0"):
            LLMAnalyzer(client, version=2, max_retries=2).analyze("original")
        self.assertEqual(len(client.calls), 3)
        self.assertTrue(all(t["status"] == "error" for t in client.traces))

    def test_resume_incomplete_window_regenerates_all_seven_once(self):
        client = BatchFlowTests.BatchClient()
        pipeline = AnalysisPipeline(client, version=2, batch_analysis=True)
        previous = pipeline.analyze(window())
        previous["review_results"][5] = {"review_id": window().reviews[5].review_id, "status": "error"}
        client.calls.clear()
        client.traces.clear()
        result = pipeline.analyze(window(), previous=previous)
        self.assertEqual(result["status"], "ok")
        self.assertEqual(sum(r.get("reused", False) for r in result["review_results"]), 0)
        self.assertEqual(len(client.calls), 1)
        self.assertEqual(len(client.calls[0][1]["reviews"]), 7)
        self.assertEqual(client.calls[0][2].__name__, "WindowInference")

    def test_saved_failures_and_schema_regression(self):
        # Minimal regression cases extracted from taxonomy2_preferences_01 runs.
        from ai.analysis.schemas.output_schema import get_generation_schema, get_batch_schemas
        schema = get_generation_schema(2, True)
        data = dict(sentiment="positive", emotions=[], aspects=[], reader_responses=[],
                    preferred_elements=[], disliked_elements=[], preferred_themes=[], summary="review summary")
        data["aspects"] = [dict(category="TOPIC_IDEA", target="memory", sentiment="positive", evidence="human memory")]
        with self.assertRaisesRegex(ValueError, "aspects.0.evidence"):
            LLMAnalyzer.validate_result(schema.model_validate(data), "original memory")
        data["aspects"] = []
        data["disliked_elements"] = [dict(element="PERSON_CHARACTER", evidence="pity")]
        with self.assertRaisesRegex(ValidationError, "concrete preference"):
            schema.model_validate(data)
        with self.assertRaises(ValidationError):
            get_batch_schemas(2).BatchSummary.model_validate(dict(preferred_aspects=[], disliked_aspects=[],
                preferred_topics=[], emotions=["empathy"], summary="batch summary"))

    def test_window_does_not_retry_and_resume_checks_input(self):
        from ai.analysis.scripts.resume import validate_resume
        class InvalidWindow(BatchFlowTests.BatchClient):
            def generate(self, system, payload, schema):
                if schema.__name__ == "WindowInference":
                    self.calls.append((system, payload, schema))
                    self.traces.append({"status": "error"})
                    return schema.model_validate(dict(emotions=["??"], summary="wrong"))
                return super().generate(system, payload, schema)
        client = InvalidWindow()
        result = AnalysisPipeline(client, version=2, batch_analysis=True, max_retries=1).analyze(window())
        self.assertEqual(result["batch_status"], "error")
        self.assertEqual(len(client.calls), 1)
        self.assertEqual(client.traces[0]["attempt"], 1)
        row = record()
        cfg = config()
        validate_resume(cfg, [window()], INPUT, [row])
        row["metadata"]["input_sha256"] = "wrong"
        with self.assertRaisesRegex(ValueError, "input differs"):
            validate_resume(cfg, [window()], INPUT, [row])


class ResumeCliTests(unittest.TestCase):
    def test_complete_batch_is_reused_without_calls(self):
        client = BatchFlowTests.BatchClient()
        pipeline = AnalysisPipeline(client, version=2, batch_analysis=True)
        previous = pipeline.analyze(window())
        client.calls.clear()
        result = pipeline.analyze(window(), previous=previous)
        self.assertTrue(result["batch_reused"])
        self.assertEqual(client.calls, [])

    def test_resume_cli_preserves_provenance(self):
        from ai.analysis.scripts.resume import main as resume_main
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            cfg = config().model_copy(update={"version": 2, "batch_analysis": True, "aggregate_profile": False})
            cp = root / "config.json"
            cp.write_text(cfg.model_dump_json(), encoding="utf-8")
            saved = root / "previous.jsonl"
            with patch("ai.analysis.scripts.run.JSONClient", BatchFlowTests.BatchClient), redirect_stdout(io.StringIO()):
                main(["--config", str(cp), "--input", str(INPUT), "--output", str(saved)])
            row = json.loads(saved.read_text(encoding="utf-8"))
            row["batch_status"] = "error"
            saved.write_text(json.dumps(row), encoding="utf-8")
            output = root / "resumed.jsonl"
            with patch("ai.analysis.scripts.run.JSONClient", BatchFlowTests.BatchClient), redirect_stdout(io.StringIO()):
                self.assertEqual(resume_main(["--config", str(cp), "--input", str(INPUT), "--previous", str(saved), "--output", str(output)]), 0)
            result = json.loads(output.read_text(encoding="utf-8"))
            self.assertEqual(sum(r.get("reused", False) for r in result["review_results"]), 0)
            self.assertEqual(len(result["llm_calls"]), 1)
            self.assertEqual(len(result["previous_llm_calls"]), 1)
            self.assertIn("resumed_from_sha256", result["metadata"])


class UnifiedRunResumeTests(unittest.TestCase):
    def test_run_resume_regenerates_incomplete_window_once(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            cfg = config().model_copy(update={"version": 2, "batch_analysis": True, "aggregate_profile": False})
            cp = root / "config.json"
            cp.write_text(cfg.model_dump_json(), encoding="utf-8")
            saved = root / "saved.jsonl"
            with patch("ai.analysis.scripts.run.JSONClient", BatchFlowTests.BatchClient), redirect_stdout(io.StringIO()):
                main(["--config", str(cp), "--input", str(INPUT), "--output", str(saved)])
            row = json.loads(saved.read_text(encoding="utf-8"))
            row["batch_status"] = "error"
            saved.write_text(json.dumps(row), encoding="utf-8")
            out = root / "out.jsonl"
            with patch("ai.analysis.scripts.run.JSONClient", BatchFlowTests.BatchClient), redirect_stdout(io.StringIO()):
                self.assertEqual(main(["--config", str(cp), "--input", str(INPUT), "--resume", str(saved), "--output", str(out)]), 0)
            result = json.loads(out.read_text(encoding="utf-8"))
            self.assertEqual(sum(r.get("reused", False) for r in result["review_results"]), 0)
            self.assertEqual(len(result["llm_calls"]), 1)
            self.assertIn("previous_metadata", result)
            with patch("ai.analysis.scripts.run.JSONClient") as client, redirect_stdout(io.StringIO()):
                self.assertEqual(main(["--config", str(cp), "--input", str(INPUT), "--resume", str(saved), "--validate-only"]), 0)
                client.assert_not_called()
            with patch("ai.analysis.scripts.run.JSONClient") as client, redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
                with self.assertRaises(SystemExit):
                    main(["--config", str(cp), "--input", str(INPUT), "--resume", str(saved), "--output", str(saved)])
                client.assert_not_called()

    def test_resume_rejects_multiple_models_and_standalone_mode(self):
        for extra in (["--config", str(BASE / "configs/ollama.json"), str(BASE / "configs/api.json")],
                      ["--config", str(BASE / "configs/ollama.json"), "--input-format", "reviews"]):
            with patch("ai.analysis.scripts.run.JSONClient") as client, redirect_stderr(io.StringIO()):
                with self.assertRaises(SystemExit):
                    main(["--input", str(BASE / "data/samples/amazon_books_50words_500.jsonl") if "reviews" in extra else str(INPUT), "--resume", "unused.jsonl", "--validate-only", *extra])
                client.assert_not_called()


class FourModelExperimentTests(unittest.TestCase):
    def test_all_four_models_have_identical_requests_and_comparison_conditions(self):
        from ai.analysis.schemas.output_schema import get_generation_schema
        configurations = [ExperimentConfig.model_validate_json((BASE / "configs" / filename).read_text(encoding="utf-8"))
                          for filename in ("llama3.1-8b.json", "qwen3-8b.json", "gemma4-e4b.json", "gemma3-12b.json")]
        self.assertEqual([c.llm.model for c in configurations], ["llama3.1:8b", "qwen3:8b", "gemma4:e4b", "gemma3:12b"])
        bodies, runs = [], {}
        for cfg in configurations:
            analyzer = LLMAnalyzer(FakeClient(), cfg.prompt_language, cfg.version, cfg.input_policy, cfg.batch_analysis)
            body = JSONClient(cfg.llm).build_body(analyzer.system, {"review": "text", "rating": 4.5}, get_generation_schema(cfg.version, cfg.batch_analysis))
            body.pop("model")
            bodies.append(body)
            result = AnalysisPipeline(BatchFlowTests.BatchClient(), cfg.prompt_language, cfg.aggregate_profile,
                                      version=cfg.version, input_policy=cfg.input_policy,
                                      batch_analysis=cfg.batch_analysis, max_retries=cfg.max_retries).analyze(window())
            runs[cfg.name] = [{"user_id": window().user_id, "window_id": window().window_id,
                               "metadata": metadata(cfg, INPUT), "latency_seconds": 1.0, **result}]
        self.assertTrue(all(body == bodies[0] for body in bodies))
        labels = gold(next(iter(runs.values()))[0])
        report = compare([labels], runs)
        self.assertEqual(report["condition_differences"], [])
        self.assertEqual(report["common_successful_reviews"], 7)
        self.assertEqual(len(report["runs"]), 4)


class PrepareProfileInputTests(unittest.TestCase):
    def test_initial_update_and_selection_guards(self):
        from ai.analysis.scripts.prepare_profile_input import prepare_input
        row = {"user_id": "U0001", "window_id": "W0001",
               **AnalysisPipeline(BatchFlowTests.BatchClient(), version=2, batch_analysis=True).analyze(window())}
        initial = prepare_input([row])
        self.assertIsNone(initial.existing_profile)
        updated = prepare_input([row], {"profile": {"user_id": "U0001", "summary": "Previous preferences"}})
        self.assertEqual(updated.existing_profile.summary, "Previous preferences")
        with self.assertRaises(ValidationError):
            prepare_input([row], {"user_id": "OTHER", "summary": "Other user"})
        second = {**row, "window_id": "W0002"}
        with self.assertRaisesRegex(ValueError, "exactly one"):
            prepare_input([row, second])
        self.assertEqual(prepare_input([row, second], window_id="W0002").user_id, "U0001")
        with self.assertRaisesRegex(ValueError, "did not succeed"):
            prepare_input([{**row, "batch_status": "error"}])

    def test_cli_generates_valid_input_and_protects_output(self):
        from ai.analysis.scripts.prepare_profile_input import main as prepare_main
        from ai.analysis.schemas.output_schema import ProfileUpdateInput
        row = {"user_id": "U0001", "window_id": "W0001",
               **AnalysisPipeline(BatchFlowTests.BatchClient(), version=2, batch_analysis=True).analyze(window())}
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            saved, out = root / "analysis.jsonl", root / "profile-input.json"
            saved.write_text(json.dumps(row), encoding="utf-8")
            with redirect_stdout(io.StringIO()):
                self.assertEqual(prepare_main(["--input", str(saved), "--output", str(out)]), 0)
            self.assertEqual(ProfileUpdateInput.model_validate_json(out.read_text(encoding="utf-8")).user_id, "U0001")
            before = out.read_bytes()
            with redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
                prepare_main(["--input", str(saved), "--output", str(out)])
            self.assertEqual(out.read_bytes(), before)
