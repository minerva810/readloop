from typing import Literal

from pydantic import Field, model_validator

from ai.analysis.schemas.common import StrictModel
from ai.analysis.schemas.output_schema import (NaturalLanguageProfile, ProfileSummary,
                                             get_batch_schemas, get_generation_schema)

schemas = get_batch_schemas(2)


class WindowReviewAnalysis(StrictModel):
    review_id: str = Field(min_length=1)
    analysis: get_generation_schema(2, True)


class WindowInference(StrictModel):
    review_analyses: list[WindowReviewAnalysis] = Field(min_length=7, max_length=7)
    batch_summary: schemas.BatchSummary
    profile: ProfileSummary


class Review(StrictModel):
    review_id: str = Field(min_length=1, max_length=128)
    book_id: str | None = Field(default=None, min_length=1, max_length=128)
    review: str = Field(min_length=1, max_length=12000)
    rating: float | None = Field(default=None, ge=1, le=5)


class AnalyzeRequest(Review):
    user_id: str = Field(min_length=1, max_length=128)


class ProfileRequest(StrictModel):
    user_id: str = Field(min_length=1, max_length=128)
    reviews: list[Review] = Field(min_length=7, max_length=7)
    existing_profile: NaturalLanguageProfile | None = None

    @model_validator(mode="after")
    def consistent_records(self):
        ids = [review.review_id for review in self.reviews]
        if len(set(ids)) != len(ids):
            raise ValueError("Duplicate review_id")
        if self.existing_profile and self.existing_profile.user_id != self.user_id:
            raise ValueError("Existing profile belongs to another user")
        return self


class ModelInfo(StrictModel):
    provider: Literal["ollama"] = "ollama"
    model: str
    taxonomy_version: Literal[2] = 2


class AnalyzedReview(StrictModel):
    review_id: str
    book_id: str | None
    analysis: schemas.ReviewResult


class AnalyzeResponse(AnalyzedReview):
    user_id: str
    metadata: ModelInfo


class ProfileResponse(StrictModel):
    user_id: str
    review_analyses: list[AnalyzedReview]
    batch_summary: schemas.BatchSummary
    profile: NaturalLanguageProfile
    metadata: ModelInfo
