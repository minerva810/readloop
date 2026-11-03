from datetime import date as Date
from pydantic import Field, model_validator
from .common import StrictModel
from .output_schema import NaturalLanguageProfile

WINDOW_SIZE = 7


class PageRange(StrictModel):
    start: int = Field(ge=1)
    end: int = Field(ge=1)

    @model_validator(mode="after")
    def ordered(self):
        if self.end < self.start:
            raise ValueError("page_range.end must be >= start")
        return self


class ReviewInput(StrictModel):
    review_id: str = Field(min_length=1)
    title: str
    author: str
    # Optional metadata; inference uses only review text and rating.
    page_range: PageRange | None = None
    date: Date | None = None
    rating: float = Field(ge=1, le=5)
    review: str = Field(min_length=1)
    user_id: str | None = None
    book_id: str | None = None


class AnalysisInput(StrictModel):
    user_id: str = Field(min_length=1)
    window_id: str = Field(min_length=1)
    reviews: list[ReviewInput] = Field(min_length=WINDOW_SIZE, max_length=WINDOW_SIZE)
    existing_profile: NaturalLanguageProfile | None = None

    @model_validator(mode="after")
    def valid_records(self):
        ids = [r.review_id for r in self.reviews]
        if len(ids) != len(set(ids)):
            raise ValueError("Duplicate review_id within window")
        if any(r.user_id is not None and r.user_id != self.user_id for r in self.reviews):
            raise ValueError("Review user_id differs from window owner")
        if self.existing_profile and self.existing_profile.user_id != self.user_id:
            raise ValueError("Existing profile belongs to another user")
        return self


class DatasetReview(StrictModel):
    """An independent benchmark review, with no asserted user ownership."""
    review_id: str = Field(min_length=1)
    review: str = Field(min_length=1)

    rating: float | None = Field(default=None, ge=1, le=5)
