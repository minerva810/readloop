import copy
import json
import tempfile
import unittest
from pathlib import Path

from ai.analysis.evaluation.evaluate import evaluate, main, match_targets


class EvaluationTests(unittest.TestCase):
    def setUp(self):
        self.analysis = dict(review_id="R001", sentiment="positive", emotions=["Joy"],
            aspects=[dict(category="AUTHOR_STYLE", target="문장", sentiment="positive", evidence="좋다")],
            reader_responses=[])
        self.input = [dict(user_id="U", window_id="W", reviews=[dict(review_id="R001", review="문장이 좋다", rating=5)])]
        self.gold = [dict(user_id="U", window_id="W", review_analyses=[self.analysis])]
        self.pred = [dict(user_id="U", window_id="W", status="error", review_results=[
            dict(review_id="R001", status="ok", analysis=copy.deepcopy(self.analysis))])]

    def test_partial_batch_and_duplicate_labels(self):
        self.pred[0]["review_results"][0]["analysis"]["emotions"] *= 2
        result = evaluate(self.input, self.gold, self.pred, "test")
        self.assertEqual(result["json_valid_rate"], 1)
        self.assertEqual(result["emotion"]["tp"], 1)
        self.assertEqual(result["aspect"]["f1"], 1)

    def test_missing_and_invalid_are_false_negatives(self):
        for predictions in ([], self.pred):
            self.pred[0]["review_results"][0]["analysis"]["sentiment"] = "bad"
            result = evaluate(self.input, self.gold, predictions, "test")
            self.assertEqual(result["failure_count"], 1)
            self.assertEqual(result["emotion"]["fn"], 1)
            self.assertEqual(result["aspect"]["fn"], 1)

    def test_category_independent_sentiment_and_evidence(self):
        p = self.pred[0]["review_results"][0]["analysis"]
        p["aspects"][0].update(category="TOPIC_IDEA", evidence="없는 문구")
        result = evaluate(self.input, self.gold, self.pred, "test")
        self.assertEqual(result["aspect"]["f1"], 0)
        self.assertEqual(result["aspect_sentiment_accuracy"], 1)
        self.assertTrue(result["diagnostics"][0]["evidence_errors"])

    def test_exact_reserved_before_reviewed_matches(self):
        identity = dict(user_id="U", window_id="W", review_id="R")
        rules = [dict(**identity, kind="synonym", gold="A", prediction="B")]
        pairs = match_targets([dict(target="A"), dict(target="B")], [dict(target="B")], rules, identity)
        self.assertEqual(pairs, [(1, 0, "exact")])

    def test_id_mismatch_and_duplicate(self):
        self.gold[0]["review_analyses"] = [dict(self.analysis, review_id="R0001")]
        with self.assertRaises(ValueError):
            evaluate(self.input, self.gold, self.pred, "test")
        self.gold[0]["review_analyses"] = [self.analysis]
        self.pred[0]["review_results"] *= 2
        self.assertEqual(evaluate(self.input, self.gold, self.pred, "test")["valid_count"], 0)

    def test_cli_multiple_models_and_malformed_predictions(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for name, rows in (("input", self.input), ("gold", self.gold), ("pred", self.pred)):
                (root / name).write_text("\n".join(json.dumps(r) for r in rows), encoding="utf-8")
            (root / "bad").write_text("{broken", encoding="utf-8")
            code = main(["--input", str(root/"input"), "--gold", str(root/"gold"),
                         "--predictions", str(root/"pred"), str(root/"bad"),
                         "--model", "good", "bad", "--output", str(root/"out")])
            self.assertEqual(code, 0)
            reports = json.loads((root/"out/metrics.json").read_text(encoding="utf-8"))
            self.assertEqual(reports[1]["failure_count"], 1)
            self.assertTrue((root/"out/review_errors.csv").exists())
            self.assertTrue((root/"out/summary.md").exists())


if __name__ == "__main__":
    unittest.main()
