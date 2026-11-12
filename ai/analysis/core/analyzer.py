"""Review and window inference with schema validation and bounded retries."""
import hashlib
import json
from pathlib import Path
from urllib.error import URLError
from pydantic import ValidationError
from ai.analysis.schemas.output_schema import NaturalLanguageProfile, get_window_schema
from ai.analysis.schemas.output_schema import get_schemas, get_generation_schema

PROMPTS = Path(__file__).resolve().parents[1] / "prompts"


class LLMAnalyzer:
    def __init__(self, client, language="ko", version=1, input_policy="review_only", batch_analysis=False, max_retries=0):
        self.schemas = get_schemas(version)
        if input_policy not in ("review_only", "review_rating"):
            raise ValueError("Unknown input_policy")
        self.output_schema = get_generation_schema(version, batch_analysis)
        self.input_policy = input_policy
        self.client = client
        self.max_retries = max_retries
        self.system = (PROMPTS / f"simple_{language}.txt").read_text(encoding="utf-8")

        # Restore both v1 label groups when using the v2 base prompts.
        if version == 1:
            for first, enum in (("TOPIC_IDEA", self.schemas.taxonomy.AspectCategory),
                                ("COGNITIVE_RESPONSE", self.schemas.taxonomy.ReaderResponse)):
                start = self.system.index("- " + first)
                end = self.system.index("\n\n", start)
                labels = "\n".join(f"- {label.value}" for label in enum)
                self.system = self.system[:start] + labels + self.system[end:]
        if input_policy == "review_only":
            self.system += "\nNo rating is provided in this experiment. Judge sentiment using only the review text."
        else:
            self.system += "\nIf rating is absent or null, judge sentiment using only the review text."

        if batch_analysis:
            self.system += "\nThe summary field must briefly summarize this review: the reader's evaluation, emotions, and reactions. Use only the supplied review; do not summarize the book using external knowledge. Write in the instruction language."

    def analyze(self, text, rating=None):
        start = len(self.client.traces)
        try:
            payload = {"review": text}
            if self.input_policy == "review_rating" and rating is not None:
                payload["rating"] = rating
            result = generate_validated(self.client, self.system, payload, self.output_schema,
                                        self.max_retries)
            return result
        except Exception as exc:
            for trace in self.client.traces[start:]:
                trace.update(status="error", error_type=type(exc).__name__)
            raise

def generate_validated(client, system, payload, schema, retries=0, validate=None):
    instruction = system
    for attempt in range(retries + 1):
        start = len(client.traces)
        try:
            result = client.generate(instruction, payload, schema)
            if validate:
                validate(result)
            return result
        except (ValueError, ValidationError, TimeoutError, URLError) as exc:
            for trace in client.traces[start:]:
                trace.update(status="error", error_type=type(exc).__name__, validation_error=str(exc))
            if attempt == retries:
                raise
            instruction = system + "\nYour previous response failed validation: " + str(exc)[:3000] + "\nRegenerate the complete JSON object using the original input. Use only the schema's field names and enum values. Do not output evidence fields. Do not repeat items or invent unsupported preferences."
        finally:
            for trace in client.traces[start:]:
                trace["attempt"] = attempt + 1


class WindowAnalyzer:
    def __init__(self, client, language="ko", version=2, input_policy="review_rating", max_retries=0):
        self.client = client
        self.input_policy = input_policy
        self.max_retries = max_retries
        self.schema = get_window_schema(version)
        base = LLMAnalyzer(client, language, version, input_policy, batch_analysis=True)
        self.system = base.system + "\n\n" + (
            "Analyze the complete window of seven reviews together in ONE response. "
            "The review-level instructions above apply separately to each review. "
            "Return review_analyses in input order, each with its exact review_id and analysis. "
            "Base each analysis only on its own review. Do not output evidence fields. "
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
        return result

    def analyze(self, user_id, reviews, existing_profile=None):
        payload = self.payload(user_id, reviews, existing_profile)
        trace_start = len(self.client.traces)
        try:
            return generate_validated(self.client, self.system, payload, self.schema,
                                      self.max_retries, lambda result: self.validate(result, reviews))
        except Exception as exc:
            for trace in self.client.traces[trace_start:]:
                trace.update(status="error", error_type=type(exc).__name__)
            raise
        finally:
            for trace in self.client.traces[trace_start:]:
                trace.update(stage="window")
