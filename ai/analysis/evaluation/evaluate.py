"""Evaluate saved runs without making LLM calls or changing gold labels."""
import argparse
import csv
import hashlib
import json
import math
import sys
from importlib import import_module
from pathlib import Path
from unicodedata import normalize

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[3]))

from ai.analysis.evaluation.metrics import counts, labels, macro_f1, multiset_labels, ratio


def load(path, tolerant=False):
    rows, errors = [], []
    for number, line in enumerate(Path(path).read_text(encoding="utf-8-sig").splitlines(), 1):
        if not line.strip():
            continue
        try:
            row = json.loads(line)
            if not isinstance(row, dict):
                raise ValueError("batch must be an object")
            rows.append(row)
        except ValueError as exc:
            message = f"{path}:{number}: {exc}"
            if not tolerant:
                raise ValueError(message) from exc
            errors.append(message)
    return rows, errors


def index(rows, field):
    result = {}
    for row in rows:
        batch = (row["user_id"], row["window_id"])
        if batch in result:
            raise ValueError(f"Duplicate batch: {batch}")
        items = {}
        for item in row[field]:
            key = item["review_id"]
            if not isinstance(key, str) or not key or key in items:
                raise ValueError(f"Invalid/duplicate review ID: {batch} {key}")
            items[key] = item
        result[batch] = items
    return result


def validate(item, review_id, taxonomy, no_evidence=True):
    """Validate scored fields only; legacy evidence is ignored."""
    if not isinstance(item, dict) or item.get("review_id") != review_id:
        raise ValueError("analysis review_id mismatch")
    taxonomy.Sentiment(item["sentiment"])
    for field in ("emotions", "aspects", "reader_responses"):
        if not isinstance(item[field], list):
            raise ValueError(f"{field} must be an array")
    for emotion in item["emotions"]:
        taxonomy.Emotion(emotion)
    for field, enum in (("aspects", taxonomy.AspectCategory),
                        ("reader_responses", taxonomy.ReaderResponse)):
        for entry in item[field]:
            enum(entry["category"])
            if field == "aspects":
                taxonomy.Sentiment(entry["sentiment"])
                if not isinstance(entry["target"], str) or not entry["target"].strip():
                    raise ValueError("target must be a nonempty string")


def normalized_target(target):
    return " ".join(normalize("NFC", target).split())


def maximum_weight_assignment(weights):
    """Assign rows to columns of a square matrix via the Hungarian algorithm."""
    size = len(weights)
    # Use negated weights as costs. Column 0 is a sentinel for the current row.
    row_potential = [0] * (size + 1)
    column_potential = [0] * (size + 1)
    row_for_column = [0] * (size + 1)
    for row in range(1, size + 1):
        row_for_column[0] = row
        previous = [0] * (size + 1)
        min_cost = [math.inf] * (size + 1)
        used = [False] * (size + 1)
        column = 0
        while True:
            used[column] = True
            current_row = row_for_column[column]
            delta, next_column = math.inf, 0
            for candidate in range(1, size + 1):
                if used[candidate]:
                    continue
                reduced_cost = (-weights[current_row - 1][candidate - 1]
                                - row_potential[current_row] - column_potential[candidate])
                if reduced_cost < min_cost[candidate]:
                    min_cost[candidate] = reduced_cost
                    previous[candidate] = column
                if min_cost[candidate] < delta:
                    delta, next_column = min_cost[candidate], candidate
            for candidate in range(size + 1):
                if used[candidate]:
                    row_potential[row_for_column[candidate]] += delta
                    column_potential[candidate] -= delta
                else:
                    min_cost[candidate] -= delta
            column = next_column
            if row_for_column[column] == 0:
                break
        while column:
            prior = previous[column]
            row_for_column[column] = row_for_column[prior]
            column = prior
    return sorted((row - 1, column - 1)
                  for column, row in enumerate(row_for_column[1:], start=1))


def aspect_order(aspect):
    return (normalized_target(aspect["target"]), aspect["target"],
            aspect.get("category", ""), aspect.get("sentiment", ""))


def match_targets(gold, predicted, rules, identity):
    """Maximize matched targets, then joint, category, and exact matches."""
    if not gold or not predicted:
        return []
    gold_keys = [aspect_order(aspect) for aspect in gold]
    prediction_keys = [aspect_order(aspect) for aspect in predicted]
    gold_order = sorted(range(len(gold)), key=gold_keys.__getitem__)
    prediction_order = sorted(range(len(predicted)), key=prediction_keys.__getitem__)
    approved = {}
    for rule in rules:
        if all(rule[key] == identity[key] for key in ("user_id", "window_id", "review_id")):
            key = normalized_target(rule["gold"]), normalized_target(rule["prediction"])
            if rule["kind"] == "synonym":
                approved[key] = "synonym"
            elif rule["kind"] == "semantic":
                approved.setdefault(key, "semantic")

    # Zero-weight cells complete the assignment and are discarded from the result.
    size = max(len(gold), len(predicted))
    weights = [[0] * size for _ in range(size)]
    kinds = {}
    # Each priority counts at most base - 1 pairs, so lower priorities cannot outweigh it.
    base = min(len(gold), len(predicted)) + 1
    for row, gi in enumerate(gold_order):
        g = gold[gi]
        for column, pi in enumerate(prediction_order):
            p = predicted[pi]
            key = gold_keys[gi][0], prediction_keys[pi][0]
            kind = "exact" if key[0] == key[1] else approved.get(key)
            if kind is None:
                continue
            category_match = g.get("category") == p.get("category")
            joint_match = category_match and g.get("sentiment") == p.get("sentiment")
            weights[row][column] = (base**3 + joint_match * base**2
                                    + category_match * base + (kind == "exact"))
            kinds[row, column] = kind
    return [(gold_order[row], prediction_order[column], kinds[row, column])
            for row, column in maximum_weight_assignment(weights) if (row, column) in kinds]


def aspect_diagnostics(gold, predicted, pairs):
    matches = []
    for gi, pi, kind in pairs:
        g, p = gold[gi], predicted[pi]
        matches.append(dict(gold_target=g["target"], prediction_target=p["target"], kind=kind,
                            category_match=g["category"] == p["category"],
                            sentiment_match=g["sentiment"] == p["sentiment"]))
    used_gold = {gi for gi, _, _ in pairs}
    used_predicted = {pi for _, pi, _ in pairs}
    return dict(matches=matches,
                unmatched_gold_targets=sorted(a["target"] for i, a in enumerate(gold) if i not in used_gold),
                unmatched_prediction_targets=sorted(a["target"] for i, a in enumerate(predicted)
                                                    if i not in used_predicted))


def evaluate(inputs, gold_rows, prediction_rows, model, version=2, rules=(), no_evidence=True):
    """Score classifications only. no_evidence is a legacy, ignored argument."""
    taxonomy = import_module(f"ai.analysis.schemas.taxonomy_v{version}")
    source, gold = index(inputs, "reviews"), index(gold_rows, "review_analyses")
    if not source or not any(source.values()):
        raise ValueError("Input must contain evaluation reviews")
    seen = set()
    for (user, window), reviews in source.items():
        for rid, review in reviews.items():
            if (user, rid) in seen:
                raise ValueError(f"Review reused across windows: {user}/{rid}")
            seen.add((user, rid))
            if not isinstance(review.get("review"), str) or not review["review"].strip():
                raise ValueError(f"Input review text required: {rid}")
            if type(review.get("rating")) not in (int, float) or not math.isfinite(review["rating"]):
                raise ValueError(f"Input numeric rating required: {rid}")
    if source.keys() != gold.keys() or any(source[k].keys() != gold[k].keys() for k in source):
        raise ValueError("Input and Gold batch/review IDs must match exactly")
    prediction_batches = {}
    diagnostics, metadata, batch_times = [], [], []
    for row in prediction_rows:
        key = (row.get("user_id"), row.get("window_id"))
        if key not in source or key in prediction_batches:
            raise ValueError(f"Unknown/duplicate prediction batch: {key}")
        prediction_batches[key] = row
        metadata.append(row.get("metadata", {}))
    sentiments = {s.value: [0, 0, 0] for s in taxonomy.Sentiment}
    multilabel_classes = {
        "emotion": {e.value: [0, 0, 0] for e in taxonomy.Emotion},
        "aspect_category_set": {c.value: [0, 0, 0] for c in taxonomy.AspectCategory},
        "reader_response": {e.value: [0, 0, 0] for e in taxonomy.ReaderResponse}}
    totals = {name: [0, 0, 0] for name in (*multilabel_classes, "aspect_category_only")}
    sentiment_correct = 0
    valid = total = 0
    batches, qualitative = [], []
    for batch, reviews in source.items():
        row = prediction_batches.get(batch, {})
        records = row.get("review_results", [])
        if not isinstance(records, list):
            records = []
            diagnostics.append(f"{batch}: review_results must be an array")
        predictions, duplicates = {}, set()
        for record in records:
            rid = record.get("review_id") if isinstance(record, dict) else None
            if rid not in reviews:
                diagnostics.append(f"{batch}: unknown prediction review_id {rid}")
                continue
            if rid in predictions:
                duplicates.add(rid)
            predictions[rid] = record
        duration = row.get("latency_seconds")
        if type(duration) in (int, float) and math.isfinite(duration) and duration >= 0:
            batch_times.append((len(reviews), duration))
        batch_valid = 0
        for rid, review in reviews.items():
            total += 1
            g = gold[batch][rid]
            try:
                validate(g, rid, taxonomy, no_evidence)
            except (ValueError, KeyError, TypeError) as exc:
                raise ValueError(f"Invalid Gold {batch}/{rid}: {exc}") from exc
            errors = []
            p = None
            record = predictions.get(rid, {})
            try:
                if rid in duplicates:
                    raise ValueError("duplicate prediction review ID")
                if record.get("status") != "ok":
                    raise ValueError("missing or failed prediction")
                candidate = record["analysis"]
                validate(candidate, rid, taxonomy, no_evidence)
                p = candidate
                valid += 1
                batch_valid += 1
            except (ValueError, KeyError, TypeError) as exc:
                errors.append(str(exc))
            predicted_sentiment = p["sentiment"] if p else None
            sentiment_correct += predicted_sentiment == g["sentiment"]
            for sentiment, acc in sentiments.items():
                values = labels([g["sentiment"]] if g["sentiment"] == sentiment else [],
                                [predicted_sentiment] if predicted_sentiment == sentiment else [])
                for i, value in enumerate(values):
                    acc[i] += value
            if predicted_sentiment != g["sentiment"]:
                errors.append(f"sentiment: {g['sentiment']} -> {predicted_sentiment}")
            ga, pa = g["aspects"], p["aspects"] if p else []
            gold_categories = [a["category"] for a in ga]
            predicted_categories = [a["category"] for a in pa]
            for name, gold_labels, predicted_labels in (
                    ("emotion", g["emotions"], p["emotions"] if p else []),
                    ("aspect_category_set", gold_categories, predicted_categories),
                    ("reader_response", [x["category"] for x in g["reader_responses"]],
                     [x["category"] for x in p["reader_responses"]] if p else [])):
                a, b = set(gold_labels), set(predicted_labels)
                values = labels(a, b)
                for label, acc in multilabel_classes[name].items():
                    for i, value in enumerate(labels(a & {label}, b & {label})):
                        acc[i] += value
                for i, value in enumerate(values):
                    totals[name][i] += value
                if values[1] or values[2]:
                    errors.append(f"{name}: missing={sorted(a - b)}, extra={sorted(b - a)}")
            for i, value in enumerate(multiset_labels(gold_categories, predicted_categories)):
                totals["aspect_category_only"][i] += value

            identity = dict(user_id=batch[0], window_id=batch[1], review_id=rid)
            pairs = match_targets(ga, pa, rules, identity)
            matching = aspect_diagnostics(ga, pa, pairs)
            target_matches = len(pairs)
            category_matches = sum(pair["category_match"] for pair in matching["matches"])
            hits = sum(pair["sentiment_match"] for pair in matching["matches"])
            if category_matches != len(ga) or category_matches != len(pa) or hits != target_matches:
                errors.append(f"aspect_target_diagnostic: gold={len(ga)}, predicted={len(pa)}, "
                              f"correct_category={category_matches}, target_pairs={target_matches}, "
                              f"correct_sentiment={hits}")
            diagnostics.append(dict(**identity, errors=errors,
                                    target_matches=pairs, aspect_matching=matching,
                                    latency_seconds=record.get("latency_seconds")))
            qualitative.append(dict(**identity, review=review["review"], gold=g,
                                    prediction=p, raw_analysis=record.get("analysis")))
        batches.append(dict(user_id=batch[0], window_id=batch[1], valid_count=batch_valid,
                            review_count=len(reviews), all_valid=batch_valid == len(reviews)))
    per_class = {s: counts(*v) for s, v in sentiments.items()}
    multilabel_metrics = {}
    for name, classes in multilabel_classes.items():
        detail = {label: counts(*v) for label, v in classes.items()}
        aggregate = counts(*totals[name])
        multilabel_metrics[name] = dict(**aggregate, micro_f1=aggregate["f1"],
                                       macro_f1=macro_f1(detail), per_class=detail)
    return dict(model=model, taxonomy_version=version, review_count=total, valid_count=valid,
                failure_count=total-valid, preliminary=total != 42,
                sentiment_accuracy=ratio(sentiment_correct, total),
                sentiment_accuracy_counts=dict(correct=sentiment_correct, total=total),
                sentiment_macro_f1=macro_f1(per_class),
                sentiment_per_class=per_class,
                **multilabel_metrics, aspect_category_only=counts(*totals["aspect_category_only"]),
                aspect_matching_version=2,
                json_valid_rate=ratio(valid, total), batch_results=batches,
                valid_output_rate=ratio(valid, total),
                time_seconds=dict(total=sum(t for _, t in batch_times) if batch_times else None,
                                  mean_batch=ratio(sum(t for _, t in batch_times), len(batch_times)),
                                  measured_batches=len(batch_times), expected_batches=len(source)),
                mean_batch_seconds_7=ratio(sum(t for n, t in batch_times if n == 7),
                                           sum(n == 7 for n, t in batch_times)),
                metadata=metadata, diagnostics=diagnostics, qualitative_cases=qualitative)


def display(value):
    return "N/A" if value is None else f"{value:.4f}"


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True)
    parser.add_argument("--gold", required=True)
    parser.add_argument("--predictions", nargs="+", required=True)
    parser.add_argument("--model", nargs="+", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--taxonomy-version", type=int, choices=(1, 2), default=2)
    parser.add_argument("--no-evidence", action="store_true", help=argparse.SUPPRESS)
    parser.add_argument("--target-matches", help="JSON array of human-reviewed target pairs")
    args = parser.parse_args(argv)
    try:
        if len(args.model) != len(args.predictions) or len(set(args.model)) != len(args.model):
            raise ValueError("Provide a unique --model for each prediction file")
        inputs, _ = load(args.input)
        gold, _ = load(args.gold)
        rules = json.loads(Path(args.target_matches).read_text(encoding="utf-8")) if args.target_matches else []
        for rule in rules:
            if rule.get("kind") not in ("synonym", "semantic") or not all(
                    isinstance(rule.get(k), str) and rule[k] for k in
                    ("user_id", "window_id", "review_id", "gold", "prediction", "reviewer")):
                raise ValueError("Target rules require identity, targets, kind and reviewer")
        reports = []
        for model, path in zip(args.model, args.predictions):
            rows, errors = load(path, tolerant=True)
            report = evaluate(inputs, gold, rows, model, args.taxonomy_version, rules, no_evidence=args.no_evidence)
            report["prediction_parse_errors"] = errors
            report["provenance"] = {str(p): hashlib.sha256(Path(p).read_bytes()).hexdigest()
                                    for p in (args.input, args.gold, path, *([args.target_matches] if args.target_matches else []))}
            reports.append(report)
        output = Path(args.output)
        output.mkdir(parents=True, exist_ok=True)
        (output / "metrics.json").write_text(json.dumps(reports, ensure_ascii=False, indent=2), encoding="utf-8")
        with (output / "review_errors.csv").open("w", encoding="utf-8-sig", newline="") as stream:
            writer = csv.writer(stream)
            writer.writerow(["model", "user_id", "window_id", "review_id", "errors"])
            for report in reports:
                for item in report["diagnostics"]:
                    if isinstance(item, dict):
                        writer.writerow([report["model"], item["user_id"], item["window_id"], item["review_id"],
                                         json.dumps(item["errors"], ensure_ascii=False)])
                    else:
                        writer.writerow([report["model"], "", "", "", item])
                for error in report["prediction_parse_errors"]:
                    writer.writerow([report["model"], "", "", "", error])
        with (output / "aspect_matches.csv").open("w", encoding="utf-8-sig", newline="") as stream:
            writer = csv.writer(stream)
            match_fields = ("gold_target", "prediction_target", "kind", "category_match", "sentiment_match")
            writer.writerow(["model", "user_id", "window_id", "review_id", *match_fields])
            for report in reports:
                for item in report["diagnostics"]:
                    if not isinstance(item, dict):
                        continue
                    review_key = (report["model"], item["user_id"], item["window_id"], item["review_id"])
                    matching = item["aspect_matching"]
                    for pair in matching["matches"]:
                        writer.writerow([*review_key, *(pair[field] for field in match_fields)])
                    for target in matching["unmatched_gold_targets"]:
                        writer.writerow([*review_key, target, "", "", "", ""])
                    for target in matching["unmatched_prediction_targets"]:
                        writer.writerow([*review_key, "", target, "", "", ""])
        table_header = ["| 지표 | " + " | ".join(r["model"] for r in reports) + " |",
                        "|---|" + "---:|" * len(reports)]
        lines = ["# ReadLoop 정량 평가", "", *table_header]
        for label, key, nested in (
                ("Lv.1 Sentiment Accuracy", "sentiment_accuracy", None),
                ("Lv.1 Sentiment Macro-F1", "sentiment_macro_f1", None),
                ("Lv.2 Emotion Micro-F1", "emotion", "micro_f1"),
                ("Lv.2 Emotion Macro-F1", "emotion", "macro_f1"),
                ("Lv.3 Aspect Category Set Micro-F1", "aspect_category_set", "micro_f1"),
                ("Lv.3 Aspect Category Set Macro-F1", "aspect_category_set", "macro_f1"),
                ("Lv.3 Aspect Category-only F1", "aspect_category_only", "f1"),
                ("Lv.4 Reader Response Micro-F1", "reader_response", "micro_f1"),
                ("Lv.4 Reader Response Macro-F1", "reader_response", "macro_f1")):
            lines.append("| " + label + " | " + " | ".join(display(r[key][nested] if nested else r[key]) for r in reports) + " |")
        lines += ["", "## 실행 통계", "", *table_header]
        for label, key, nested in (
                ("리뷰 수", "review_count", None),
                ("Schema Valid Output Rate", "valid_output_rate", None),
                ("측정된 배치 총 소요 시간 (초)", "time_seconds", "total"),
                ("평균 배치 시간 (초/7개)", "mean_batch_seconds_7", None)):
            lines.append("| " + label + " | " + " | ".join(display(r[key][nested] if nested else r[key]) for r in reports) + " |")
        lines += ["", "리뷰 수가 42개와 다른 결과는 예비 평가입니다. N/A는 정의되지 않은 지표입니다.", "",
                  "## 선호 추출 정성 검토", "", "아래 원문과 추출을 사람이 검토합니다. 주제 단순 언급의 선호 오인, 작품 내 부정적 사건의 비선호 오인을 확인하세요."]
        for report in reports:
            for case in report["qualitative_cases"]:
                p = case["prediction"] or {}
                preferences = {k: p.get(k) for k in ("preferred_elements", "disliked_elements", "preferred_themes", "summary")}
                lines += ["", f"### {report['model']} / {case['review_id']}", "", case["review"], "",
                          "```json", json.dumps(preferences, ensure_ascii=False, indent=2), "```", "", "검토 결과: 미검수"]
        (output / "summary.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
        return 0
    except (ValueError, KeyError, TypeError, OSError) as exc:
        parser.exit(2, f"Evaluation error: {exc}\n")


if __name__ == "__main__":
    raise SystemExit(main())
