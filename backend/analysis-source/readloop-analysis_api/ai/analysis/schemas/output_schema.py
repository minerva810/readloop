from functools import lru_cache
from importlib import import_module
from types import SimpleNamespace
from pydantic import Field, create_model, field_validator, model_validator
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


class ElementPreference(StrictModel):
    element: str = Field(min_length=1, description="Concrete Korean preference phrase, e.g. '담백한 문장' or '인물의 점진적인 성장'. Never a taxonomy label such as AUTHOR_STYLE or PERSON_CHARACTER.")
    evidence: str = Field(min_length=1)

    @field_validator("element")
    @classmethod
    def concrete_element(cls, value):
        from . import taxonomy_v1, taxonomy_v2
        labels = {x.value for module in (taxonomy_v1, taxonomy_v2)
                  for enum in (module.AspectCategory, module.Emotion, module.ReaderResponse)
                  for x in enum}
        if value in labels:
            raise ValueError("element must describe a concrete preference, not a taxonomy label")
        return value


class ThemePreference(StrictModel):
    theme: str = Field(min_length=1)
    evidence: str = Field(min_length=1)


class ReviewResult(StrictModel):
    sentiment: Sentiment
    emotions: list[Emotion]
    aspects: list[AspectResult]
    reader_responses: list[ReaderResponseResult]
    # Defaults keep historical results and classification gold readable.
    preferred_elements: list[ElementPreference] = Field(default_factory=list)
    disliked_elements: list[ElementPreference] = Field(default_factory=list)
    preferred_themes: list[ThemePreference] = Field(default_factory=list)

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


@lru_cache(maxsize=None)
def get_schemas(version=1):
    """Return isolated output models for the selected taxonomy."""
    if type(version) is not int or version not in (1, 2):
        raise ValueError("Unsupported taxonomy version; expected 1 or 2")
    taxonomy = import_module(f".taxonomy_v{version}", __package__)
    if version == 1:
        return SimpleNamespace(ReviewResult=ReviewResult, ReviewAnalysis=ReviewAnalysis,
                               PreferenceProfile=PreferenceProfile, ReviewWindow=ReviewWindow,
                               AnalysisOutput=AnalysisOutput, taxonomy=taxonomy)
    aspect = create_model("AspectResult", __base__=AspectResult,
                          category=(taxonomy.AspectCategory, ...), sentiment=(taxonomy.Sentiment, ...))
    response = create_model("ReaderResponseResult", __base__=ReaderResponseResult,
                            category=(taxonomy.ReaderResponse, ...))
    review = create_model("ReviewResult", __base__=ReviewResult,
                          sentiment=(taxonomy.Sentiment, ...), emotions=(list[taxonomy.Emotion], ...),
                          aspects=(list[aspect], ...), reader_responses=(list[response], ...))
    analysis = create_model("ReviewAnalysis", __base__=review, review_id=(str, Field(min_length=1)))
    profile = create_model("PreferenceProfile", __base__=PreferenceProfile,
                           preferred_emotions=(list[taxonomy.Emotion], ...))
    window = create_model("ReviewWindow", __base__=ReviewWindow,
                          review_analyses=(list[analysis], Field(min_length=7, max_length=7)),
                          preference_profile=(profile | None, None))
    output = create_model("AnalysisOutput", __base__=window, preference_profile=(profile, ...))
    return SimpleNamespace(ReviewResult=review, ReviewAnalysis=analysis, PreferenceProfile=profile,
                           ReviewWindow=window, AnalysisOutput=output, taxonomy=taxonomy)


class BatchSummary(PreferenceProfile):
    """Preferences observed only in the current batch, not a cumulative profile."""


class NaturalLanguageProfile(StrictModel):
    user_id: str = Field(min_length=1)
    summary: str = Field(min_length=1)


class ProfileSummary(StrictModel):
    summary: str = Field(min_length=1)


class ProfileUpdateInput(StrictModel):
    user_id: str = Field(min_length=1)
    existing_profile: NaturalLanguageProfile | None = None
    batch_summary: BatchSummary

    @model_validator(mode="after")
    def same_user(self):
        if self.existing_profile and self.existing_profile.user_id != self.user_id:
            raise ValueError("Existing profile belongs to another user")
        return self


@lru_cache(maxsize=None)
def get_batch_schemas(version=2):
    schemas = get_schemas(version)
    review = create_model("SummarizedReviewResult", __base__=schemas.ReviewResult,
                          summary=(str, Field(min_length=1)))
    analysis = create_model("SummarizedReviewAnalysis", __base__=review,
                            review_id=(str, Field(min_length=1)))
    batch = create_model("BatchSummary", __base__=BatchSummary,
                         preferred_emotions=(list[schemas.taxonomy.Emotion], ...))
    return SimpleNamespace(ReviewResult=review, ReviewAnalysis=analysis, BatchSummary=batch)


@lru_cache(maxsize=None)
def get_generation_schema(version=1, batch_analysis=False):
    """Require preference decisions on new calls while accepting historical records."""
    base = (get_batch_schemas(version) if batch_analysis else get_schemas(version)).ReviewResult
    return create_model(base.__name__, __base__=base,
                        preferred_elements=(list[ElementPreference], ...),
                        disliked_elements=(list[ElementPreference], ...),
                        preferred_themes=(list[ThemePreference], ...))


@lru_cache(maxsize=None)
def get_window_schema(version=2):
    """All seven analyses, batch preferences and cumulative profile in one response."""
    review = create_model("WindowReviewAnalysis", __base__=StrictModel,
                          review_id=(str, Field(min_length=1)),
                          analysis=(get_generation_schema(version, True), ...))
    return create_model("WindowInference", __base__=StrictModel,
                        review_analyses=(list[review], Field(min_length=7, max_length=7)),
                        batch_summary=(get_batch_schemas(version).BatchSummary, ...),
                        profile=(ProfileSummary, ...))
