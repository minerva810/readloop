"""Evaluate saved runs without making LLM calls or changing gold labels."""
import argparse
import csv
import hashlib
import json
import math
import sys
from importlib import import_module
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[3]))

from ai.analysis.evaluation.metrics import counts, labels, ratio, macro_f1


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


def match_targets(gold, predicted, rules, identity):
    """Reserve exact matches before approved synonym and semantic pairs."""
    pairs, used_g, used_p = [], set(), set()
    for stage in ("exact", "synonym", "semantic"):
        for gi, g in enumerate(gold):
            if gi in used_g:
                continue
            for pi, p in enumerate(predicted):
                if pi in used_p:
                    continue
                approved = g["target"] == p["target"] if stage == "exact" else any(
                    r["kind"] == stage and r["gold"] == g["target"] and
                    r["prediction"] == p["target"] and
                    all(r[k] == identity[k] for k in identity) for r in rules)
                if approved:
                    pairs.append((gi, pi, stage))
                    used_g.add(gi)
                    used_p.add(pi)
                    break
    return pairs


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
    totals = {name: [0, 0, 0] for name in ("emotion", "reader_response", "aspect")}
    sentiments = {s.value: [0, 0, 0] for s in taxonomy.Sentiment}
    multilabel_classes = {
        "emotion": {e.value: [0, 0, 0] for e in taxonomy.Emotion},
        "reader_response": {e.value: [0, 0, 0] for e in taxonomy.ReaderResponse}}
    sentiment_correct = 0
    valid = matched = correct = total = 0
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
            for name, field in (("emotion", "emotions"), ("reader_response", "reader_responses")):
                a = g[field] if field == "emotions" else [x["category"] for x in g[field]]
                b = (p[field] if field == "emotions" else [x["category"] for x in p[field]]) if p else []
                values = labels(a, b)
                for label, acc in multilabel_classes[name].items():
                    for i, value in enumerate(labels(set(a) & {label}, set(b) & {label})):
                        acc[i] += value
                for i, value in enumerate(values):
                    totals[name][i] += value
                if values[1] or values[2]:
                    errors.append(f"{name}: missing={sorted(set(a)-set(b))}, extra={sorted(set(b)-set(a))}")
            ga, pa = g["aspects"], p["aspects"] if p else []
            identity = dict(user_id=batch[0], window_id=batch[1], review_id=rid)
            pairs = match_targets(ga, pa, rules, identity)
            tp = sum(ga[a]["category"] == pa[b]["category"] for a, b, _ in pairs)
            for i, value in enumerate((tp, len(pa)-tp, len(ga)-tp)):
                totals["aspect"][i] += value
            matched += len(pairs)
            hits = sum(ga[a]["sentiment"] == pa[b]["sentiment"] for a, b, _ in pairs)
            correct += hits
            if tp != len(ga) or tp != len(pa) or hits != len(pairs):
                errors.append(f"aspect: gold={len(ga)}, predicted={len(pa)}, correct_category={tp}, target_pairs={len(pairs)}, correct_sentiment={hits}")
            diagnostics.append(dict(**identity, errors=errors,
                                    target_matches=pairs, latency_seconds=record.get("latency_seconds")))
            qualitative.append(dict(**identity, review=review["review"], gold=g,
                                    prediction=p, raw_analysis=record.get("analysis")))
        batches.append(dict(user_id=batch[0], window_id=batch[1], valid_count=batch_valid,
                            review_count=len(reviews), all_valid=batch_valid == len(reviews)))
    per_class = {s: counts(*v) for s, v in sentiments.items()}
    multilabel_metrics = {}
    for name, classes in multilabel_classes.items():
        detail = {label: counts(*v) for label, v in classes.items()}
        multilabel_metrics[name] = dict(**counts(*totals[name]), micro_f1=counts(*totals[name])["f1"],
                                       macro_f1=macro_f1(detail), per_class=detail)
    return dict(model=model, taxonomy_version=version, review_count=total, valid_count=valid,
                failure_count=total-valid, preliminary=total != 42,
                sentiment_accuracy=ratio(sentiment_correct, total),
                sentiment_accuracy_counts=dict(correct=sentiment_correct, total=total),
                sentiment_macro_f1=macro_f1(per_class),
                sentiment_per_class=per_class,
                **multilabel_metrics, aspect=counts(*totals["aspect"]),
                aspect_sentiment_accuracy=ratio(correct, matched),
                aspect_sentiment_counts=dict(correct=correct, matched=matched),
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
        lines = ["# ReadLoop 정량 평가", "", "| 지표 | " + " | ".join(r["model"] for r in reports) + " |",
                 "|---|" + "---:|" * len(reports)]
        for label, key, nested in (("리뷰 수", "review_count", None),
                ("Lv.1 Sentiment Accuracy", "sentiment_accuracy", None),
                ("Lv.1 Sentiment Macro F1", "sentiment_macro_f1", None),
                ("Lv.2 Emotion Micro F1", "emotion", "micro_f1"),
                ("Lv.2 Emotion Macro F1", "emotion", "macro_f1"), ("Lv.3 Aspect Category F1", "aspect", "f1"),
                ("Aspect Sentiment Accuracy", "aspect_sentiment_accuracy", None),
                ("Lv.4 Reader Response Micro F1", "reader_response", "micro_f1"),
                ("Lv.4 Reader Response Macro F1", "reader_response", "macro_f1"),
                ("Schema Valid Output Rate", "valid_output_rate", None),
                ("측정된 배치 총 소요 시간 (초)", "time_seconds", "total"),
                ("평균 배치 시간 (초/7개)", "mean_batch_seconds_7", None)):
            lines.append("| " + label + " | " + " | ".join(display(r[key][nested] if nested else r[key]) for r in reports) + " |")
        lines += ["", "42개 미만의 결과는 예비 평가입니다. N/A는 분모가 0인 지표입니다.", "",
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
