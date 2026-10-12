from time import perf_counter
from ..analyzer import LLMAnalyzer
from ..schemas.output_schema import get_schemas, get_batch_schemas
from . import aggregate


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

    def analyze_review(self, source):
        started = perf_counter()
        trace_start = len(self.client.traces)
        record = {"review_id": source.review_id}
        try:
            result = self.analyzer.analyze(source.review, source.rating)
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
        records = []
        saved = {r["review_id"]: r for r in (previous or {}).get("review_results", [])}
        for source in window.reviews:
            old = saved.get(source.review_id)
            if old and old.get("status") == "ok":
                try:
                    # Revalidate the exact same source under today's output schema.
                    data = {k: v for k, v in old["analysis"].items() if k != "review_id"}
                    review = self.analyzer.output_schema.model_validate(data)
                    if old["analysis"]["review_id"] != source.review_id:
                        raise ValueError("Review ID differs")
                    self.analyzer.validate_result(review, source.review)
                    records.append({**old, "reused": True})
                    if self.progress_callback:
                        self.progress_callback(f"review {source.review_id}: reused")
                    continue
                except ValueError:
                    pass
            records.append(self.analyze_review(source))
        reviews = [self.review_schema.model_validate(r["analysis"]) for r in records if r["status"] == "ok"]
        result = {"status": "ok" if len(reviews) == 7 else "error", "review_results": records,
                  "profile_status": "skipped"}
        if self.batch_analysis:
            result["batch_status"] = "skipped"
            if len(reviews) == 7 and previous and previous.get("batch_status") == "ok" and all(r.get("reused") for r in records):
                try:
                    batch = self.batch_schemas.BatchSummary.model_validate(previous["batch_summary"])
                    result.update(batch_status="ok", batch_reused=True, batch_summary=batch.model_dump(mode="json"),
                                  output={"user_id": window.user_id, "window_id": window.window_id,
                                          "review_analyses": [r.model_dump(mode="json") for r in reviews],
                                          "batch_summary": batch.model_dump(mode="json")})
                    if self.progress_callback:
                        self.progress_callback(f"batch {window.window_id}: reused")
                    return result
                except ValueError:
                    pass
            if len(reviews) == 7:
                trace_start = len(self.client.traces)
                try:
                    batch = aggregate(window, reviews, self.client, self.language, self.batch_schemas.BatchSummary,
                                      prompt_name="batch", max_retries=self.max_retries)
                    result.update(batch_status="ok", batch_summary=batch.model_dump(mode="json"),
                                  output={"user_id": window.user_id, "window_id": window.window_id,
                                          "review_analyses": [r.model_dump(mode="json") for r in reviews],
                                          "batch_summary": batch.model_dump(mode="json")})
                except Exception as exc:
                    result.update(status="error", batch_status="error", batch_error=error_detail(exc))
                for trace in self.client.traces[trace_start:]:
                    trace["stage"] = "batch"
            if self.progress_callback is not None:
                self.progress_callback(f"batch {window.window_id}: {result['batch_status']}")
            return result
        if self.aggregate_profile and len(reviews) == 7:
            trace_start = len(self.client.traces)
            try:
                profile = aggregate(window, reviews, self.client, self.language, self.schemas.PreferenceProfile, max_retries=self.max_retries)
                output = self.schemas.AnalysisOutput(user_id=window.user_id, window_id=window.window_id,
                                        review_analyses=reviews, preference_profile=profile)
                result.update(profile_status="ok", output=output.model_dump(mode="json"))
            except Exception as exc:
                result.update(status="error", profile_status="error", profile_error=error_detail(exc))
            for trace in self.client.traces[trace_start:]:
                trace["stage"] = "profile"
        if self.aggregate_profile and self.progress_callback is not None:
            self.progress_callback(f"profile {window.window_id}: {result['profile_status']}")
        return result
