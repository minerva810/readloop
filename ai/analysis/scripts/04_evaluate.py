"""Compare quality on common successful reviews and report all failures separately."""
import argparse
import json
from pathlib import Path
from statistics import mean
from ..io import read_jsonl
from ..schemas.output_schema import get_schemas
from pydantic import Field, create_model
from . import score_reviews


def index(rows):
    indexed = {}
    for row in rows:
        key = ("review", row["review_id"]) if row.get("unit") == "review" else (row["user_id"], row["window_id"])
        if key in indexed:
            raise ValueError(f"Duplicate window: {key}")
        indexed[key] = row
    if not indexed:
        raise ValueError("No windows")
    return indexed


def prediction_version(rows):
    versions = {row.get("metadata", {}).get("config", {}).get("version", 1) for row in rows}
    if len(versions) != 1:
        raise ValueError("Taxonomy versions change within one prediction file")
    version = versions.pop()
    get_schemas(version)
    return version


def prepare(gold_rows, prediction_rows):
    schemas = get_schemas(prediction_version(prediction_rows))
    if (prediction_rows[0].get("execution_mode") == "window_once"
            or prediction_rows[0].get("metadata", {}).get("config", {}).get("batch_analysis", False)):
        # Classification gold may omit summaries; predicted summary is retained but not scored.
        ReviewAnalysis = create_model("EvaluationReviewAnalysis", __base__=schemas.ReviewAnalysis,
                                      summary=(str | None, None))
    else:
        ReviewAnalysis = schemas.ReviewAnalysis
    ReviewWindow = create_model("EvaluationReviewWindow", __base__=schemas.ReviewWindow,
                                review_analyses=(list[ReviewAnalysis], Field(min_length=7, max_length=7)))
    gold = index([
        {"unit": "review", **ReviewAnalysis.model_validate({k: v for k, v in row.items() if k != "unit"}).model_dump(mode="json")}
        if row.get("unit") == "review" else ReviewWindow.model_validate(row).model_dump(mode="json")
        for row in gold_rows
    ])
    predictions = index(prediction_rows)
    if set(gold) != set(predictions):
        raise ValueError("Gold and prediction window IDs must match exactly")
    expected, actual = {}, {}
    for key, row in gold.items():
        analyses = [{k: v for k, v in row.items() if k != "unit"}] if row.get("unit") == "review" else row["review_analyses"]
        labels = {r["review_id"]: ReviewAnalysis.model_validate(r) for r in analyses}
        predicted = predictions[key]
        if predicted["status"] not in ("ok", "error"):
            raise ValueError("Unknown window status")
        seen = set()
        for item in predicted["review_results"]:
            review_id = item["review_id"]
            if review_id in seen or review_id not in labels:
                raise ValueError("Duplicate or unknown predicted review ID")
            seen.add(review_id)
            review_key = (*key, review_id)
            expected[review_key] = labels[review_id]
            if item["status"] == "ok":
                analysis = ReviewAnalysis.model_validate(item["analysis"])
                if analysis.review_id != review_id:
                    raise ValueError("Review envelope and analysis IDs differ")
                actual[review_key] = analysis
            elif item["status"] != "error":
                raise ValueError("Unknown review status")
        if seen != set(labels):
            raise ValueError("Prediction must include a success or failure for every review")
    return expected, actual


def quality(expected, actual, keys, version=1):
    ordered = sorted(keys)
    return score_reviews([expected[k] for k in ordered], [actual[k] for k in ordered], version) if ordered else None


def operational_metrics(rows):
    calls = [call for row in rows for call in row.get("llm_calls", [])]
    usage = {}
    for field in ("prompt_tokens", "completion_tokens"):
        counts = [call.get("usage", {}).get(field) for call in calls]
        known = [n for n in counts if isinstance(n, (int, float)) and not isinstance(n, bool)]
        usage[field] = {"known_total": sum(known), "calls_with_usage": len(known), "calls_missing_usage": len(calls) - len(known)}
    times = [row["latency_seconds"] for row in rows if "latency_seconds" in row]
    return {"llm_calls": len(calls), "retry_calls": sum(c.get("attempt", 1) > 1 for c in calls),
            "reused_reviews": sum(r.get("reused", False) for row in rows for r in row.get("review_results", [])), "usage": usage,
            "mean_record_seconds": mean(times) if times else None,
            "total_record_seconds": sum(times) if times else None}


def evaluate(gold_rows, prediction_rows):
    expected, actual = prepare(gold_rows, prediction_rows)
    return {
        "records": len(prediction_rows),
        "unit": prediction_rows[0].get("unit", "window"),
        "record_failure_rate": sum(r["status"] == "error" for r in prediction_rows) / len(prediction_rows),
        "batch_failures": sum(r.get("batch_status") == "error" for r in prediction_rows),
        "profile_failures": sum(r.get("profile_status") == "error" for r in prediction_rows),
        "reviews": len(expected), "successful_reviews": len(actual),
        "review_failure_rate": 1 - len(actual) / len(expected),
        "successful_review_metrics": quality(expected, actual, set(actual), prediction_version(prediction_rows)),
        "operational": operational_metrics(prediction_rows),
    }


def comparison_conditions(rows):
    signatures = []
    for row in rows:
        meta = row.get("metadata", {})
        config = meta.get("config", {})
        llm = config.get("llm", {})
        required = ("input_sha256", "source_sha256", "prompt_sha256")
        if not all(key in meta for key in required) or not config or not llm:
            raise ValueError("Comparison requires run metadata from the current runner")
        signature = {key: meta[key] for key in required}
        signature["version"] = config.get("version", 1)
        signature["input_format"] = meta.get("input_format", "windows")
        signature["execution_mode"] = meta.get("execution_mode", row.get("execution_mode", "legacy"))
        signature.update({key: config.get(key) for key in ("input_policy", "prompt_language", "aggregate_profile", "batch_analysis", "max_retries")})
        signature.update({key: llm.get(key) for key in ("temperature", "max_tokens", "token_limit_field", "response_format", "context_length", "timeout_seconds")})
        signatures.append(signature)
    if any(value != signatures[0] for value in signatures):
        raise ValueError("Experiment conditions change within one prediction file")
    identities = {(r["metadata"].get("experiment"), r["metadata"]["config"]["llm"].get("provider"),
                   r["metadata"]["config"]["llm"].get("model")) for r in rows}
    if len(identities) != 1:
        raise ValueError("Multiple models mixed in one prediction file")
    return signatures[0]


def compare(gold_rows, runs):
    if not runs:
        raise ValueError("No prediction files")
    if len({prediction_version(rows) for rows in runs.values()}) != 1:
        raise ValueError("Cannot compare runs with different taxonomy versions")
    prepared = {name: prepare(gold_rows, rows) for name, rows in runs.items()}
    common = set.intersection(*(set(actual) for _, actual in prepared.values()))
    conditions = {name: comparison_conditions(rows) for name, rows in runs.items()}
    first = next(iter(conditions.values()))
    if any(c["input_sha256"] != first["input_sha256"] for c in conditions.values()):
        raise ValueError("Prediction runs used different input files")
    differences = [key for key in first if any(c[key] != first[key] for c in conditions.values())]
    reports = {}
    for name, rows in runs.items():
        expected, actual = prepared[name]
        reports[name] = evaluate(gold_rows, rows)
        reports[name]["paired_review_metrics"] = quality(expected, actual, common, prediction_version(rows))
        reports[name]["model"] = rows[0]["metadata"]["config"]["llm"]["model"]
        reports[name]["provider"] = rows[0]["metadata"]["config"]["llm"]["provider"]
    return {"common_successful_reviews": len(common), "condition_differences": differences,
            "runs": reports,
            "notes": "Use paired_review_metrics for same-review quality comparisons and report review_failure_rate alongside them. Check condition_differences before attributing changes to model choice. Macro F1 includes all taxonomy labels; undefined F1=0. Profile quality is not scored."}


def main(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument("--gold", type=Path, required=True)
    parser.add_argument("--predictions", type=Path, nargs="+", required=True)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args(argv)
    if len(set(p.resolve() for p in args.predictions)) != len(args.predictions):
        parser.error("Prediction file paths must be unique")
    report = compare(read_jsonl(args.gold), {str(p): read_jsonl(p) for p in args.predictions})
    content = json.dumps(report, ensure_ascii=False, indent=2)
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        with args.output.open("x", encoding="utf-8") as stream:
            stream.write(content + "\n")
    print(content)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
