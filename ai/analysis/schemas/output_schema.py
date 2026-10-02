from pydantic import Field, field_validator, model_validator
from .common import StrictModel
from .taxonomy_v1 import Sentiment, Emotion, AspectCategory, ReaderResponse


class AspectResult(StrictModel):
    category: AspectCategory
    target: str = Field(min_length=1)
    sentiment: Sentiment
    evidence: str = Field(min_length=1)


class ReaderResponseResult(StrictModel):
    category: ReaderResponse
    evidence: str = Field(min_length=1)


class ReviewResult(StrictModel):
    sentiment: Sentiment
    emotions: list[Emotion]
    aspects: list[AspectResult]
    reader_responses: list[ReaderResponseResult]

    @field_validator("emotions")
    @classmethod
    def unique_emotions(cls, values):
        if len(values) != len(set(values)):
            raise ValueError("Duplicate emotion label")
        return values


class ReviewAnalysis(ReviewResult):
    review_id: str = Field(min_length=1)


class PreferenceProfile(StrictModel):
    preferred_aspects: list[str]
    disliked_aspects: list[str]
    preferred_topics: list[str]
    preferred_emotions: list[Emotion]
    summary: str = Field(min_length=1)


class ReviewWindow(StrictModel):
    """Gold labels can omit the profile; classification evaluation does not use it."""
    user_id: str = Field(min_length=1)
    window_id: str = Field(min_length=1)
    review_analyses: list[ReviewAnalysis] = Field(min_length=7, max_length=7)
    preference_profile: PreferenceProfile | None = None

    @model_validator(mode="after")
    def unique_reviews(self):
        ids = [r.review_id for r in self.review_analyses]
        if len(ids) != len(set(ids)):
            raise ValueError("Duplicate review_id")
        return self


class AnalysisOutput(ReviewWindow):
    preference_profile: PreferenceProfile
