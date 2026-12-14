"""Analysis orchestration and result envelopes."""
from time import perf_counter
from ai.analysis.core.analyzer import LLMAnalyzer
from ai.analysis.schemas.output_schema import get_schemas, get_batch_schemas, NaturalLanguageProfile
from ai.analysis.core.analyzer import WindowAnalyzer


def error_detail(exc):
    return {"type": type(exc).__name__, "message": str(exc)}


class AnalysisPipeline:
    def __init__(self, client, language="ko", aggregate_profile=True, progress_callback=None, version=1, input_policy="review_only", batch_analysis=False, max_retries=0):
        self.max_retries = max_retries
        self.schemas = get_schemas(version)
        self.batch_analysis = batch_analysis
        self.batch_schemas = get_batch_schemas(version) if batch_analysis else None
        self.review_schema = self.batch_schemas.ReviewAnalysis if batch_analysis else self.schemas.ReviewAnalysis
        self.client = client
        self.language = language
        self.aggregate_profile = aggregate_profile
        self.progress_callback = progress_callback
        self.analyzer = LLMAnalyzer(client, language, version, input_policy, batch_analysis, max_retries)
        self.window_analyzer = WindowAnalyzer(client, language, version, input_policy, max_retries)
        self.window_review_schema = get_batch_schemas(version).ReviewAnalysis

    def analyze_review(self, source):
        started = perf_counter()
        trace_start = len(self.client.traces)
        record = {"review_id": source.review_id, "input_type": source.input_type}
        try:
            result = self.analyzer.analyze(source.review, source.rating,
                                           input_type=source.input_type, qna=source.qna)
            review = self.review_schema(review_id=source.review_id, **result.model_dump())
            record.update(status="ok", analysis=review.model_dump(mode="json"))
        except Exception as exc:
            record.update(status="error", error=error_detail(exc))
        for trace in self.client.traces[trace_start:]:
            trace.update(stage="review", review_id=source.review_id)
        record["latency_seconds"] = perf_counter() - started
        if self.progress_callback is not None:
            self.progress_callback(f"review {source.review_id}")
        return record

    def analyze_single(self, source):
        record = self.analyze_review(source)
        return {"status": record["status"], "review_results": [record], "profile_status": "skipped"}

    def analyze(self, window, previous=None):
        started = perf_counter()
        fingerprint = self.window_analyzer.fingerprint(window.user_id, window.reviews, window.existing_profile)
        generated, reused = None, False
        if (previous and previous.get("status") == "ok"
                and previous.get("batch_status") == "ok" and previous.get("profile_status") == "ok"
                and previous.get("execution_mode") == "window_once"
                and previous.get("window_input_sha256") == fingerprint):
            try:
                output = previous["output"]
                if (output["user_id"], output["window_id"]) != (window.user_id, window.window_id):
                    raise ValueError("Saved output belongs to another window")
                if previous["profile"]["user_id"] != window.user_id:
                    raise ValueError("Saved profile belongs to another user")
                if any(record["analysis"]["review_id"] != record["review_id"]
                       for record in previous["review_results"] if record["status"] == "ok"):
                    raise ValueError("Saved analysis ID differs from envelope")
                generated = self.window_analyzer.validate({
                    "review_analyses": [
                        {"review_id": record["review_id"],
                         "analysis": {k: v for k, v in record["analysis"].items() if k != "review_id"}}
                        for record in previous["review_results"] if record["status"] == "ok"],
                    "batch_summary": previous["batch_summary"],
                    "profile": {"summary": previous["profile"]["summary"]},
                }, window.reviews)
                reused = True
            except (ValueError, KeyError, TypeError):
                generated = None
        result = {"execution_mode": "window_once", "window_input_sha256": fingerprint}
        try:
            if generated is None:
                generated = self.window_analyzer.analyze(window.user_id, window.reviews, window.existing_profile)
            records = []
            for row in generated.review_analyses:
                review = self.window_review_schema(review_id=row.review_id, **row.analysis.model_dump())
                source = next(r for r in window.reviews if r.review_id == row.review_id)
                record = {"review_id": row.review_id, "input_type": source.input_type,
                          "status": "ok", "analysis": review.model_dump(mode="json")}
                if reused:
                    record["reused"] = True
                records.append(record)
            batch = generated.batch_summary.model_dump(mode="json")
            profile = NaturalLanguageProfile(user_id=window.user_id, summary=generated.profile.summary).model_dump(mode="json")
            output = {"user_id": window.user_id, "window_id": window.window_id,
                      "review_analyses": [r["analysis"] for r in records],
                      "batch_summary": batch, "profile": profile}
            # Historical structured-profile consumers still receive the same preference fields.
            if self.aggregate_profile and not self.batch_analysis:
                output["preference_profile"] = batch
            result.update(status="ok", review_results=records, batch_status="ok",
                          profile_status="ok", batch_summary=batch, profile=profile, output=output)
            if reused:
                result.update(window_reused=True, batch_reused=True)
        except Exception as exc:
            error = error_detail(exc)
            result.update(status="error", window_error=error, batch_status="error", profile_status="error",
                          batch_error=error, profile_error=error,
                          review_results=[{"review_id": source.review_id, "status": "error", "error": error}
                                          for source in window.reviews])
        result["window_latency_seconds"] = perf_counter() - started
        if self.progress_callback is not None:
            self.progress_callback(f"window {window.window_id}: {'reused' if reused else result['status']}")
        return result
