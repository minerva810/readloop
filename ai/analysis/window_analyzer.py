"""One model invocation per seven-review window, shared by CLI and REST API."""
import hashlib
import json

from .analyzer import LLMAnalyzer, PROMPTS
from .schemas.output_schema import NaturalLanguageProfile, get_window_schema


class WindowAnalyzer:
    def __init__(self, client, language="ko", version=2, input_policy="review_rating"):
        self.client = client
        self.input_policy = input_policy
        self.schema = get_window_schema(version)
        base = LLMAnalyzer(client, language, version, input_policy, batch_analysis=True)
        self.system = base.system + "\n\n" + (
            "Analyze the complete window of seven reviews together in ONE response. "
            "The review-level instructions above apply separately to each review. "
            "Return review_analyses in input order, each with its exact review_id and analysis. "
            "Copy evidence only from that review, never from another review in the window. "
            "Also return batch_summary using all seven reviews and profile using that summary "
            "and existing_profile. These are fields of the same response, not separate responses.\n"
            "Rules for batch_summary:\n"
        ) + (PROMPTS / f"batch_{language}.txt").read_text(encoding="utf-8")
        self.system += "\nRules for profile:\n" + (PROMPTS / f"profile_{language}.txt").read_text(encoding="utf-8")
        self.system += "\nThe final output MUST match the complete window JSON Schema."

    def payload(self, user_id, reviews, existing_profile=None):
        if len(reviews) != 7 or len({r.review_id for r in reviews}) != 7:
            raise ValueError("A window requires exactly seven unique reviews")
        if any(getattr(r, "user_id", None) not in (None, user_id) for r in reviews):
            raise ValueError("Review belongs to another user")
        if existing_profile is not None:
            existing_profile = NaturalLanguageProfile.model_validate(existing_profile)
            if existing_profile.user_id != user_id:
                raise ValueError("Existing profile belongs to another user")
        records = []
        for source in reviews:
            row = {"review_id": source.review_id, "review": source.review}
            if self.input_policy == "review_rating" and source.rating is not None:
                row["rating"] = source.rating
            records.append(row)
        return {"reviews": records,
                "existing_profile": existing_profile.summary if existing_profile else None}

    def fingerprint(self, user_id, reviews, existing_profile=None):
        config = getattr(self.client, "config", None)
        data = {"user_id": user_id, "payload": self.payload(user_id, reviews, existing_profile),
                "system": self.system, "schema": self.schema.model_json_schema(),
                "llm": config.model_dump(mode="json") if config is not None else None}
        return hashlib.sha256(json.dumps(data, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()

    def validate(self, result, reviews):
        result = self.schema.model_validate(result)
        if [row.review_id for row in result.review_analyses] != [r.review_id for r in reviews]:
            raise ValueError("Window output review IDs must match input order exactly")
        for source, row in zip(reviews, result.review_analyses):
            LLMAnalyzer.validate_result(row.analysis, source.review)
        return result

    def analyze(self, user_id, reviews, existing_profile=None):
        payload = self.payload(user_id, reviews, existing_profile)
        trace_start = len(self.client.traces)
        try:
            # No retries: a window is exactly one inference request, even on invalid output.
            return self.validate(self.client.generate(self.system, payload, self.schema), reviews)
        except Exception as exc:
            for trace in self.client.traces[trace_start:]:
                trace.update(status="error", error_type=type(exc).__name__)
            raise
        finally:
            for trace in self.client.traces[trace_start:]:
                trace.update(stage="window", attempt=1)
