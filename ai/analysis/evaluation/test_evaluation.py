import copy
import json
import tempfile
import unittest
from itertools import permutations
from pathlib import Path

from ai.analysis.evaluation.evaluate import evaluate, main, match_targets


class EvaluationTests(unittest.TestCase):
    identity = dict(user_id="U", window_id="W", review_id="R001")

    def setUp(self):
        self.analysis = dict(review_id="R001", sentiment="positive", emotions=["Joy"],
            aspects=[dict(category="AUTHOR_STYLE", target="문장", sentiment="positive", evidence="좋다")],
            reader_responses=[])
        self.input = [dict(user_id="U", window_id="W", reviews=[dict(review_id="R001", review="문장이 좋다", rating=5)])]
        self.gold = [dict(user_id="U", window_id="W", review_analyses=[self.analysis])]
        self.pred = [dict(user_id="U", window_id="W", status="error", review_results=[
            dict(review_id="R001", status="ok", analysis=copy.deepcopy(self.analysis))])]

    def score_aspects(self, gold, predicted, rules=()):
        self.analysis["aspects"] = gold
        self.pred[0]["review_results"][0]["analysis"]["aspects"] = predicted
        return evaluate(self.input, self.gold, self.pred, "test", rules=rules)

    def target_rule(self, gold, prediction, kind="synonym"):
        return dict(**self.identity, gold=gold, prediction=prediction, kind=kind, reviewer="reviewer")

    def test_aspect_target_normalization_in_diagnostics(self):
        gold = self.analysis["aspects"][0]
        for predicted in (gold, dict(gold, target=" \t\u1106\u116e\u11ab\u110c\u1161\u11bc\u00a0")):
            result = self.score_aspects([gold], [predicted])
            self.assertEqual(result["aspect_category_only"],
                             dict(tp=1, fp=0, fn=0, support=1, precision=1, recall=1, f1=1))
            self.assertEqual(result["aspect_category_set"]["micro_f1"], 1)
            pair = result["diagnostics"][0]["aspect_matching"]["matches"][0]
            self.assertEqual(pair, dict(gold_target=gold["target"], prediction_target=predicted["target"],
                                        kind="exact", category_match=True, sentiment_match=True))
        gold = dict(gold, target="문장 스타일")
        predicted = dict(gold, target="문장\t  스타일")
        matching = self.score_aspects([gold], [predicted])["diagnostics"][0]["aspect_matching"]
        self.assertEqual(matching["matches"][0]["kind"], "exact")

    def test_approved_synonym_and_semantic_match_only_in_scope(self):
        gold = dict(self.analysis["aspects"][0], target="등장인물의 성장")
        predicted = dict(gold, target="주인공의 변화")
        unapproved = self.score_aspects([gold], [predicted])
        self.assertEqual(unapproved["aspect_category_only"]["f1"], 1)
        self.assertEqual(unapproved["aspect_category_set"]["micro_f1"], 1)
        self.assertEqual(unapproved["diagnostics"][0]["aspect_matching"], dict(
            matches=[], unmatched_gold_targets=[gold["target"]], unmatched_prediction_targets=[predicted["target"]]))
        for kind in ("synonym", "semantic"):
            rule = self.target_rule(" " + gold["target"], predicted["target"], kind)
            report = self.score_aspects([gold], [predicted], [rule])
            for metric in ("aspect_category_only", "aspect_category_set"):
                self.assertEqual(report[metric], unapproved[metric])
            self.assertEqual(report["diagnostics"][0]["aspect_matching"]["matches"][0]["kind"], kind)
            for key in self.identity:
                with self.subTest(kind=kind, scope=key):
                    report = self.score_aspects([gold], [predicted], [dict(rule, **{key: "different"})])
                    self.assertEqual(report["diagnostics"][0]["aspect_matching"]["matches"], [])

    def test_aspect_category_and_sentiment_errors_are_distinguished(self):
        gold = self.analysis["aspects"][0]
        wrong_category = self.score_aspects([gold], [dict(gold, category="TOPIC_IDEA")])
        self.assertEqual(wrong_category["aspect_category_set"]["micro_f1"], 0)
        self.assertEqual(wrong_category["aspect_category_only"]["f1"], 0)
        pair = wrong_category["diagnostics"][0]["aspect_matching"]["matches"][0]
        self.assertFalse(pair["category_match"])
        self.assertTrue(pair["sentiment_match"])
        wrong_sentiment = self.score_aspects([gold], [dict(gold, sentiment="negative")])
        self.assertEqual(wrong_sentiment["aspect_category_set"]["micro_f1"], 1)
        self.assertEqual(wrong_sentiment["aspect_category_only"]["f1"], 1)
        pair = wrong_sentiment["diagnostics"][0]["aspect_matching"]["matches"][0]
        self.assertTrue(pair["category_match"])
        self.assertFalse(pair["sentiment_match"])

    def test_global_target_diagnostics_are_order_independent(self):
        first = self.analysis["aspects"][0]
        second = dict(first, category="TOPIC_IDEA", sentiment="negative")
        # With reverse prediction order the old exact-first greedy loop paired by index.
        self.assertTrue(all(g["category"] != p["category"]
                            for g, p in zip((first, second), (second, first))))
        expected = None
        for gold in permutations((first, second)):
            for predicted in permutations((second, first)):
                result = self.score_aspects(list(gold), list(predicted))
                matching = result["diagnostics"][0]["aspect_matching"]
                self.assertEqual(len(matching["matches"]), 2)
                self.assertTrue(all(p["category_match"] and p["sentiment_match"] for p in matching["matches"]))
                if expected is None:
                    expected = matching
                self.assertEqual(matching, expected)

    def test_maximizes_target_cardinality_before_joint_or_exact(self):
        first = dict(self.analysis["aspects"][0], target="A")
        second = dict(first, target="B", category="TOPIC_IDEA")
        other = dict(second, target="C")
        rules = [self.target_rule("A", "C"), self.target_rule("B", "A", "semantic")]
        # The exact A-A match would consume the only approved prediction for B.
        result = self.score_aspects([first, second], [first, other], rules)
        self.assertEqual(result["aspect_category_only"]["f1"], 1)
        matches = result["diagnostics"][0]["aspect_matching"]["matches"]
        self.assertEqual([p["kind"] for p in matches], ["synonym", "semantic"])
        self.assertTrue(all(not p["category_match"] for p in matches))

    def test_joint_priority_can_choose_fewer_category_matches(self):
        first = dict(self.analysis["aspects"][0], target="A")
        second = dict(first, target="B", sentiment="negative")
        third = dict(second, target="C", category="TOPIC_IDEA")
        gold = [first, second, third]
        predicted = [dict(a, sentiment=s) for a, s in zip(gold, ("negative", "positive", "positive"))]
        rules = [self.target_rule(g, p) for g, p in (("A", "B"), ("B", "C"), ("C", "A"))]
        # Exact matches yield three correct categories and zero joint matches.
        result = self.score_aspects(gold, predicted, rules)
        matches = result["diagnostics"][0]["aspect_matching"]["matches"]
        self.assertEqual(len(matches), 3)
        self.assertEqual(sum(p["category_match"] and p["sentiment_match"] for p in matches), 1)
        self.assertEqual(sum(p["category_match"] for p in matches), 1)

    def test_category_priority_can_override_exact(self):
        first = dict(self.analysis["aspects"][0], target="A")
        second = dict(first, target="B", category="TOPIC_IDEA")
        predicted = [dict(second, target="A", sentiment="negative"),
                     dict(first, target="B", sentiment="negative")]
        rules = [self.target_rule("A", "B"), self.target_rule("B", "A")]
        result = self.score_aspects([first, second], predicted, rules)
        matches = result["diagnostics"][0]["aspect_matching"]["matches"]
        self.assertEqual(len(matches), 2)
        self.assertTrue(all(p["category_match"] and not p["sentiment_match"] for p in matches))

    def test_aspect_counts_duplicate_categories_and_never_reuses_predictions(self):
        gold = self.analysis["aspects"][0]
        report = self.score_aspects([gold, gold, gold], [gold, dict(gold, target="별개")])
        self.assertEqual(report["aspect_category_only"]["tp"], 2)
        self.assertEqual(report["aspect_category_only"]["fn"], 1)
        self.assertEqual(report["aspect_category_set"]["tp"], 1)
        self.assertEqual(report["aspect_category_set"]["fp"], 0)
        self.assertEqual(report["aspect_category_set"]["fn"], 0)
        matching = report["diagnostics"][0]["aspect_matching"]
        self.assertEqual(len(matching["matches"]), 1)
        self.assertEqual(matching["unmatched_gold_targets"], [gold["target"]] * 2)
        self.assertEqual(matching["unmatched_prediction_targets"], ["별개"])

    def test_aspect_empty_arrays(self):
        one = self.analysis["aspects"][:]
        for gold, predicted in (([], []), (one, []), ([], one)):
            with self.subTest(gold=gold, predicted=predicted):
                result = self.score_aspects(gold, predicted)
                for metric in ("aspect_category_set", "aspect_category_only"):
                    self.assertEqual(result[metric]["fp"], len(predicted))
                    self.assertEqual(result[metric]["fn"], len(gold))
                    self.assertEqual(result[metric]["f1"], 0 if gold or predicted else None)
                self.assertIsNone(result["aspect_category_set"]["macro_f1"])

    def test_aspect_micro_counts_across_reviews_with_taxonomy_v1(self):
        gold = dict(self.analysis["aspects"][0], category="STYLE_EXPRESSION")
        self.analysis["aspects"] = [gold]
        prediction = self.pred[0]["review_results"][0]["analysis"]
        prediction["aspects"] = [gold]
        self.input[0]["reviews"].append(dict(self.input[0]["reviews"][0], review_id="R002"))
        self.gold[0]["review_analyses"].append(dict(self.analysis, review_id="R002", aspects=[gold] * 3))
        self.pred[0]["review_results"].append(
            dict(review_id="R002", status="ok", analysis=dict(prediction, review_id="R002", aspects=[])))
        result = evaluate(self.input, self.gold, self.pred, "test", version=1)
        self.assertEqual(result["valid_count"], 2)
        self.assertEqual(result["aspect_category_only"]["f1"], 2 / 5)
        self.assertEqual(result["aspect_category_only"]["fn"], 3)
        self.assertEqual(result["aspect_category_set"]["micro_f1"], 2 / 3)
        self.assertEqual(result["aspect_category_set"]["per_class"]["STYLE_EXPRESSION"]["fn"], 1)

    def test_aspect_category_set_macro_counts_each_category_once_per_review(self):
        from ai.analysis.schemas.taxonomy_v2 import AspectCategory
        gold = [dict(self.analysis["aspects"][0], category=c.value, target=c.value) for c in AspectCategory]
        predicted = gold[:-1] + [dict(gold[0], target="별개", sentiment="negative")]
        result = self.score_aspects(gold, predicted)
        category_set = result["aspect_category_set"]
        self.assertEqual(category_set["micro_f1"], 10 / 11)
        self.assertEqual(category_set["macro_f1"], 5 / 6)
        self.assertEqual(category_set["per_class"][gold[0]["category"]]["fp"], 0)
        self.assertEqual(category_set["per_class"][gold[-1]["category"]]["fn"], 1)
        self.assertEqual(result["aspect_category_only"]["f1"], 10 / 12)

    def test_partial_batch_and_duplicate_labels(self):
        self.pred[0]["review_results"][0]["analysis"]["emotions"] *= 2
        result = evaluate(self.input, self.gold, self.pred, "test")
        self.assertEqual(result["json_valid_rate"], 1)
        self.assertEqual(result["emotion"]["tp"], 1)
        self.assertEqual(result["aspect_category_set"]["micro_f1"], 1)

    def test_missing_and_invalid_are_false_negatives(self):
        for predictions in ([], self.pred):
            self.pred[0]["review_results"][0]["analysis"]["sentiment"] = "bad"
            result = evaluate(self.input, self.gold, predictions, "test")
            self.assertEqual(result["failure_count"], 1)
            self.assertEqual(result["emotion"]["fn"], 1)
            self.assertEqual(result["aspect_category_set"]["fn"], 1)
            self.assertEqual(result["aspect_category_only"]["fn"], 1)

    def test_category_independent_sentiment_and_evidence(self):
        p = self.pred[0]["review_results"][0]["analysis"]
        p["aspects"][0].update(category="TOPIC_IDEA", evidence="없는 문구")
        result = evaluate(self.input, self.gold, self.pred, "test")
        self.assertEqual(result["aspect_category_only"]["f1"], 0)
        self.assertTrue(result["diagnostics"][0]["aspect_matching"]["matches"][0]["sentiment_match"])
        self.assertNotIn("evidence_errors", result["diagnostics"][0])

    def test_exact_reserved_before_reviewed_matches(self):
        identity = dict(user_id="U", window_id="W", review_id="R")
        rules = [dict(**identity, kind="synonym", gold="A", prediction="B")]
        pairs = match_targets([dict(target="A"), dict(target="B")], [dict(target="B")], rules, identity)
        self.assertEqual(pairs, [(1, 0, "exact")])

    def test_multilabel_macro_and_sentiment_accuracy(self):
        from ai.analysis.schemas.taxonomy_v2 import Emotion, ReaderResponse
        self.analysis["emotions"] = [e.value for e in Emotion]
        self.analysis["reader_responses"] = [dict(category=e.value, evidence="좋다") for e in ReaderResponse]
        self.pred[0]["review_results"][0]["analysis"] = copy.deepcopy(self.analysis)
        self.pred[0]["latency_seconds"] = 12.5
        result = evaluate(self.input, self.gold, self.pred, "test")
        self.assertEqual(result["sentiment_accuracy"], 1)
        for field in ("emotion", "reader_response"):
            self.assertEqual(result[field]["micro_f1"], 1)
            self.assertEqual(result[field]["macro_f1"], 1)
        self.assertEqual(result["time_seconds"]["total"], 12.5)
        missing = evaluate(self.input, self.gold, [], "test")
        self.assertEqual(missing["sentiment_accuracy"], 0)
        self.assertEqual(missing["emotion"]["macro_f1"], 0)
        self.assertNotIn("evidence", missing)

    def test_evidence_is_never_required_or_scored(self):
        for value in (None, [], [""], [1], "not in source", {"unknown": True}):
            with self.subTest(value=value):
                self.analysis["aspects"][0]["evidence"] = value
                self.pred[0]["review_results"][0]["analysis"]["aspects"][0]["evidence"] = value
                report = evaluate(self.input, self.gold, self.pred, "test")
                self.assertEqual(report["valid_output_rate"], 1)
                self.assertEqual(report["aspect_category_only"]["f1"], 1)
                self.assertNotIn("evidence", report)
                self.assertNotIn("evidence_enabled", report)
                self.assertNotIn("evidence_errors", report["diagnostics"][0])
        del self.analysis["aspects"][0]["evidence"]
        del self.pred[0]["review_results"][0]["analysis"]["aspects"][0]["evidence"]
        self.analysis["reader_responses"] = [{"category": "AGREEMENT"}]
        self.pred[0]["review_results"][0]["analysis"]["reader_responses"] = [{"category": "AGREEMENT"}]
        report = evaluate(self.input, self.gold, self.pred, "test")
        self.assertEqual(report["reader_response"]["micro_f1"], 1)
        self.assertEqual(report["valid_output_rate"], 1)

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
            summary = (root/"out/summary.md").read_text(encoding="utf-8")
            self.assertNotIn("Evidence Span-F1", summary)
            self.assertNotIn("Evidence Validity", summary)
            import csv
            with (root/"out/review_errors.csv").open(encoding="utf-8-sig", newline="") as stream:
                header = next(csv.reader(stream))
            self.assertEqual(header, ["model", "user_id", "window_id", "review_id", "errors"])
            with (root/"out/aspect_matches.csv").open(encoding="utf-8-sig", newline="") as stream:
                matches = list(csv.DictReader(stream))
            self.assertEqual(matches[0], dict(model="good", **self.identity, gold_target="문장",
                                              prediction_target="문장", kind="exact",
                                              category_match="True", sentiment_match="True"))
            self.assertEqual(matches[1], dict(model="bad", **self.identity, gold_target="문장",
                                              prediction_target="", kind="", category_match="", sentiment_match=""))
            score_rows = [line.split("|")[1].strip() for line in summary.split("## 실행 통계")[0].splitlines()
                          if line.startswith("| Lv.")]
            self.assertEqual(score_rows, [
                "Lv.1 Sentiment Accuracy", "Lv.1 Sentiment Macro-F1", "Lv.2 Emotion Micro-F1",
                "Lv.2 Emotion Macro-F1", "Lv.3 Aspect Category Set Micro-F1", "Lv.3 Aspect Category Set Macro-F1",
                "Lv.3 Aspect Category-only F1", "Lv.4 Reader Response Micro-F1", "Lv.4 Reader Response Macro-F1",
            ])
            self.assertNotIn("aspect_target", reports[0])
            self.assertNotIn("aspect_joint", reports[0])
            self.assertNotIn("evidence", reports[0])


if __name__ == "__main__":
    unittest.main()
