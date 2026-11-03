import copy
import unittest

from pydantic import ValidationError

from ai.analysis.core.analyzer import LLMAnalyzer, WindowAnalyzer
from ai.analysis.core.pipeline import AnalysisPipeline
from ai.analysis.data.io import load_windows
from ai.analysis.schemas.output_schema import get_generation_schema, get_window_schema


def analysis(summary=False):
    result = dict(sentiment="positive", emotions=["Interest"],
                  aspects=[dict(category="AUTHOR_STYLE", target="문장", sentiment="positive")],
                  reader_responses=[dict(category="COGNITIVE_RESPONSE")],
                  preferred_elements=[dict(element="문체")], disliked_elements=[],
                  preferred_themes=[dict(theme="성장")])
    if summary:
        result["summary"] = "독자는 문장을 좋아했다."
    return result


class Client:
    def __init__(self):
        self.traces = []

    def generate(self, system, payload, schema):
        if "reviews" not in payload:
            return schema.model_validate(analysis("summary" in schema.model_fields))
        return schema.model_validate(dict(
            review_analyses=[dict(review_id=r["review_id"], analysis=analysis(True)) for r in payload["reviews"]],
            batch_summary=dict(preferred_aspects=[], disliked_aspects=[], preferred_topics=[],
                               preferred_emotions=[], summary="현재 독서 취향"),
            profile=dict(summary="독서 취향")))


class OutputWithoutEvidenceTests(unittest.TestCase):
    def test_generated_schemas_never_offer_evidence(self):
        def check(value):
            if isinstance(value, dict):
                self.assertNotIn("evidence", value.get("properties", {}))
                for child in value.values():
                    check(child)
            elif isinstance(value, list):
                for child in value:
                    check(child)
        for version in (1, 2):
            for batch in (False, True):
                check(get_generation_schema(version, batch).model_json_schema())
            check(get_window_schema(version).model_json_schema())

    def test_single_and_window_outputs_and_resume(self):
        single = LLMAnalyzer(Client(), version=2).analyze("문장이 좋았다.")
        self.assertEqual(single.aspects[0].target, "문장")
        from pathlib import Path
        path = Path(__file__).resolve().parents[1] / "data/test/input.jsonl"
        window = load_windows(path)[0]
        pipeline = AnalysisPipeline(Client(), version=2)
        row = pipeline.analyze(window)
        self.assertEqual(row["status"], "ok")
        self.assertEqual(len(row["review_results"]), 7)
        reused = pipeline.analyze(window, previous=row)
        self.assertTrue(reused["window_reused"])
        invalid = copy.deepcopy(row)
        invalid["window_input_sha256"] = "old-schema"
        regenerated = pipeline.analyze(window, previous=invalid)
        self.assertNotIn("window_reused", regenerated)

    def test_evidence_and_invalid_enums_are_rejected(self):
        for field in ("aspects", "reader_responses", "preferred_elements", "preferred_themes"):
            data = analysis()
            data[field][0]["evidence"] = "quote"
            with self.assertRaises(ValidationError):
                get_generation_schema(2).model_validate(data)
        data = analysis()
        data["aspects"][0]["category"] = "invented"
        with self.assertRaises(ValidationError):
            get_generation_schema(2).model_validate(data)


if __name__ == "__main__":
    unittest.main()
