from pathlib import Path
from .schemas.output_schema import get_schemas, get_generation_schema
from .retry import generate_validated

PROMPTS = Path(__file__).resolve().parent / "prompts"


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
                                        self.max_retries, lambda result: self.validate_result(result, text))
            return result
        except Exception as exc:
            for trace in self.client.traces[start:]:
                trace.update(status="error", error_type=type(exc).__name__)
            raise

    @staticmethod
    def validate_result(result, text):
        errors = []
        for field in ("aspects", "reader_responses", "preferred_elements", "disliked_elements", "preferred_themes"):
            for index, item in enumerate(getattr(result, field)):
                if item.evidence not in text:
                    errors.append(f"{field}.{index}.evidence={item.evidence!r}")
        if errors:
            raise ValueError("Evidence is not an exact substring of the review: " + "; ".join(errors))
