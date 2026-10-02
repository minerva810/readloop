from time import perf_counter
from ..analyzer import LLMAnalyzer
from ..schemas.output_schema import AnalysisOutput, ReviewAnalysis
from . import aggregate


def error_detail(exc):
    return {"type": type(exc).__name__, "message": str(exc)}


class AnalysisPipeline:
    def __init__(self, client, language="ko", aggregate_profile=True, progress_callback=None):
        self.client = client
        self.language = language
        self.aggregate_profile = aggregate_profile
        self.progress_callback = progress_callback
        self.analyzer = LLMAnalyzer(client, language)

    def analyze_review(self, source):
        started = perf_counter()
        trace_start = len(self.client.traces)
        record = {"review_id": source.review_id}
        try:
            result = self.analyzer.analyze(source.review)
            review = ReviewAnalysis(review_id=source.review_id, **result.model_dump())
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

    def analyze(self, window):
        records = [self.analyze_review(source) for source in window.reviews]
        reviews = [ReviewAnalysis.model_validate(r["analysis"]) for r in records if r["status"] == "ok"]
        result = {"status": "ok" if len(reviews) == 7 else "error", "review_results": records,
                  "profile_status": "skipped"}
        if self.aggregate_profile and len(reviews) == 7:
            trace_start = len(self.client.traces)
            try:
                profile = aggregate(window, reviews, self.client, self.language)
                output = AnalysisOutput(user_id=window.user_id, window_id=window.window_id,
                                        review_analyses=reviews, preference_profile=profile)
                result.update(profile_status="ok", output=output.model_dump(mode="json"))
            except Exception as exc:
                result.update(status="error", profile_status="error", profile_error=error_detail(exc))
            for trace in self.client.traces[trace_start:]:
                trace["stage"] = "profile"
        if self.aggregate_profile and self.progress_callback is not None:
            self.progress_callback(f"profile {window.window_id}: {result['profile_status']}")
        return result
