from datetime import date as Date
from typing import Literal
from pydantic import Field, model_validator
from .common import StrictModel
from .output_schema import NaturalLanguageProfile
from ai.qa.schemas import QAAnswersInput

WINDOW_SIZE = 7


class PageRange(StrictModel):
    start: int = Field(ge=1)
    end: int = Field(ge=1)

    @model_validator(mode="after")
    def ordered(self):
        if self.end < self.start:
            raise ValueError("page_range.end must be >= start")
        return self


class AnalysisContent(StrictModel):
    """Exactly one user-authored source; review is the backward-compatible default."""
    input_type: Literal["review", "qna"] = "review"
    review: str | None = Field(default=None, min_length=1)
    qna: QAAnswersInput | None = None

    @model_validator(mode="after")
    def selected_source(self):
        if self.input_type == "review":
            if self.review is None or self.qna is not None:
                raise ValueError("review input requires review and must not include qna")
        elif self.qna is None or self.review is not None:
            raise ValueError("qna input requires qna and must not include review")
        return self

    def analysis_content(self):
        if self.input_type == "review":
            return {"review": self.review}
        return {"input_type": "qna", "qna_answers": self.qna.analysis_answers()}


class ReviewInput(AnalysisContent):
    review_id: str = Field(min_length=1)
    title: str
    author: str
    # Optional metadata; inference uses the selected user-authored content and rating.
    page_range: PageRange | None = None
    date: Date | None = None
    rating: float = Field(ge=1, le=5)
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


class DatasetReview(AnalysisContent):
    """An independent benchmark review, with no asserted user ownership."""
    review_id: str = Field(min_length=1)

    rating: float | None = Field(default=None, ge=1, le=5)
