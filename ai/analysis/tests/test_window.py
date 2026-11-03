import copy
import unittest

from pydantic import ValidationError

from ai.analysis.schemas.input_schema import AnalysisInput
from ai.analysis.schemas.output_schema import NaturalLanguageProfile
from ai.analysis.core.pipeline import AnalysisPipeline
from ai.analysis.tests.test_analysis import FakeClient, config, window
from ai.analysis.core.analyzer import WindowAnalyzer


class WindowTests(unittest.TestCase):
    def test_existing_profile_is_in_the_same_call(self):
        source = window()
        source.existing_profile = NaturalLanguageProfile(user_id=source.user_id, summary="Previous preferences")
        client = FakeClient()
        row = AnalysisPipeline(client, version=2, max_retries=3).analyze(source)
        self.assertEqual(row["status"], "ok")
        self.assertEqual(len(client.calls), 1)
        self.assertEqual(client.calls[0][1]["existing_profile"], "Previous preferences")
        self.assertEqual(len(client.calls[0][1]["reviews"]), 7)
        self.assertEqual(row["profile"]["user_id"], source.user_id)
        self.assertTrue(row["batch_summary"]["summary"])
        self.assertTrue(row["profile"]["summary"])
        invalid = source.model_dump()
        invalid["existing_profile"]["user_id"] = "other"
        with self.assertRaises(ValidationError):
            AnalysisInput.model_validate(invalid)

    def test_every_output_is_bound_to_its_own_review(self):
        for problem in ("order", "duplicate", "cross_evidence", "missing_review", "missing_preferences"):
            class InvalidClient(FakeClient):
                def generate(self, system, payload, schema):
                    data = super().generate(system, payload, schema).model_dump()
                    rows = data["review_analyses"]
                    if problem == "order":
                        rows.reverse()
                    elif problem == "duplicate":
                        rows[1]["review_id"] = rows[0]["review_id"]
                    elif problem == "cross_evidence":
                        rows[0]["analysis"]["preferred_elements"] = [
                            {"element": "style", "evidence": payload["reviews"][1]["review"]}]
                    elif problem == "missing_review":
                        rows.pop()
                    else:
                        rows[0]["analysis"].pop("preferred_elements")
                    return schema.model_validate(data)

            client = InvalidClient()
            row = AnalysisPipeline(client, version=2, max_retries=3).analyze(window())
            self.assertEqual(row["status"], "error", problem)
            self.assertNotIn("output", row)
            self.assertNotIn("profile", row)
            self.assertTrue(all(r["status"] == "error" for r in row["review_results"]))
            self.assertEqual(len(client.calls), 1)
            self.assertEqual(client.traces[0]["status"], "error")

    def test_changed_inputs_or_profile_are_not_reused(self):
        client = FakeClient()
        pipeline = AnalysisPipeline(client, version=2)
        original = window()
        previous = pipeline.analyze(original)
        for change in ("review", "profile", "window_id"):
            source = copy.deepcopy(original)
            if change == "review":
                source.reviews[0].review += " New observation."
            elif change == "profile":
                source.existing_profile = NaturalLanguageProfile(user_id=source.user_id, summary="New profile")
            else:
                source.window_id = "another-window"
            client.calls.clear()
            row = pipeline.analyze(source, previous=previous)
            self.assertEqual(row["status"], "ok")
            self.assertEqual(len(client.calls), 1)
            self.assertFalse(row.get("window_reused", False))

    def test_corrupted_profile_or_review_is_not_reused(self):
        client = FakeClient()
        pipeline = AnalysisPipeline(client, version=2)
        previous = pipeline.analyze(window())
        for change in ("owner", "nested_id", "profile_missing", "legacy"):
            saved = copy.deepcopy(previous)
            if change == "owner":
                saved["profile"]["user_id"] = "other"
            elif change == "nested_id":
                saved["review_results"][0]["analysis"]["review_id"] = "other"
            elif change == "profile_missing":
                saved.pop("profile")
            else:
                saved.pop("execution_mode")
            client.calls.clear()
            row = pipeline.analyze(window(), previous=saved)
            self.assertEqual(row["status"], "ok")
            self.assertEqual(len(client.calls), 1)

    def test_different_models_cannot_reuse_windows(self):
        one = AnalysisPipeline(FakeClient(config("one").llm), version=2).analyze(window())
        client = FakeClient(config("two").llm)
        row = AnalysisPipeline(client, version=2).analyze(window(), previous=one)
        self.assertEqual(row["status"], "ok")
        self.assertEqual(len(client.calls), 1)

    def test_review_only_omits_ratings_for_whole_window(self):
        source = window()
        payload = WindowAnalyzer(FakeClient(), input_policy="review_only").payload(source.user_id, source.reviews)
        self.assertTrue(all("rating" not in r for r in payload["reviews"]))
