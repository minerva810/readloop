from pathlib import Path
from .schemas.output_schema import ReviewResult

PROMPTS = Path(__file__).resolve().parent / "prompts"


class LLMAnalyzer:
    def __init__(self, client, language="ko"):
        self.client = client
        self.system = (PROMPTS / f"simple_{language}.txt").read_text(encoding="utf-8")

    def analyze(self, text):
        start = len(self.client.traces)
        try:
            result = self.client.generate(self.system, {"review": text}, ReviewResult)
            for item in [*result.aspects, *result.reader_responses]:
                if item.evidence not in text:
                    raise ValueError("Evidence is not an exact substring of the review")
            return result
        except Exception as exc:
            for trace in self.client.traces[start:]:
                trace.update(status="error", error_type=type(exc).__name__)
            raise
