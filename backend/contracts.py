"""REST contracts for taxonomy 2, including the 2.1 response without quotes."""
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

Sentiment = Literal['positive','neutral','negative','mixed']
Emotion = Literal['Joy','Interest','Surprise','Sadness','Anger_Disgust','Fear_Anxiety','Empathy','Disappointment_Boredom']
Aspect = Literal['TOPIC_IDEA','PERSON_CHARACTER','EVENT_EXAMPLE','ARGUMENT_INFORMATION','SETTING_CONTEXT','AUTHOR_STYLE']
Response = Literal['COGNITIVE_RESPONSE','AGREEMENT','DISAGREEMENT','QUESTION_CONFUSION','SELF_REFLECTION','APPLICATION_INTENTION']
class Strict(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)
class Element(Strict):
    element: str = Field(min_length=1)
    evidence: str = Field(min_length=1)
class Theme(Strict):
    theme: str = Field(min_length=1)
    evidence: str = Field(min_length=1)
class AspectResult(Strict):
    category: Aspect
    target: str = Field(min_length=1)
    sentiment: Sentiment
    evidence: str = Field(min_length=1)
class ReaderResult(Strict):
    category: Response
    evidence: str = Field(min_length=1)
class Analysis(Strict):
    sentiment: Sentiment
    emotions: list[Emotion]
    aspects: list[AspectResult]
    reader_responses: list[ReaderResult]
    preferred_elements: list[Element] = Field(default_factory=list)
    disliked_elements: list[Element] = Field(default_factory=list)
    preferred_themes: list[Theme] = Field(default_factory=list)
    summary: str = Field(min_length=1)
class LegacyReviewResult(Strict):
    review_id: str
    book_id: str | None
    analysis: Analysis
class ElementWithoutEvidence(Strict):
    element: str = Field(min_length=1)

class ThemeWithoutEvidence(Strict):
    theme: str = Field(min_length=1)

class AspectWithoutEvidence(Strict):
    category: Aspect
    target: str = Field(min_length=1)
    sentiment: Sentiment

class ReaderWithoutEvidence(Strict):
    category: Response

class AnalysisWithoutEvidence(Strict):
    sentiment: Sentiment
    emotions: list[Emotion]
    aspects: list[AspectWithoutEvidence]
    reader_responses: list[ReaderWithoutEvidence]
    preferred_elements: list[ElementWithoutEvidence]
    disliked_elements: list[ElementWithoutEvidence]
    preferred_themes: list[ThemeWithoutEvidence]
    summary: str = Field(min_length=1)

class ReviewResult(Strict):
    review_id: str
    book_id: str | None
    input_type: Literal['review','qna']
    analysis: AnalysisWithoutEvidence

class BatchSummary(Strict):
    preferred_aspects: list[str]
    disliked_aspects: list[str]
    preferred_topics: list[str]
    preferred_emotions: list[Emotion]
    summary: str = Field(min_length=1)
class Profile(Strict):
    user_id: str = Field(min_length=1)
    summary: str = Field(min_length=1)
class Metadata(Strict):
    provider: Literal['ollama','chat_completions']
    model: str = Field(min_length=1)
    taxonomy_version: Literal[2]
class ProfileResponse(Strict):
    user_id: str
    review_analyses: list[ReviewResult | LegacyReviewResult] = Field(min_length=7,max_length=7)
    batch_summary: BatchSummary
    profile: Profile
    metadata: Metadata

def validate_response(request, response):
    out = ProfileResponse.model_validate(response)
    if out.user_id != request['user_id'] or out.profile.user_id != request['user_id']:
        raise ValueError('Response owner mismatch')
    if len(request['reviews']) != 7 or len({r['review_id'] for r in request['reviews']}) != 7:
        raise ValueError('Exactly seven unique reviews required')
    labels = set(__import__('typing').get_args(Emotion)+__import__('typing').get_args(Aspect)+__import__('typing').get_args(Response))
    all_legacy = all(isinstance(row, LegacyReviewResult) for row in out.review_analyses)
    if not all_legacy and any(isinstance(row, LegacyReviewResult) for row in out.review_analyses):
        raise ValueError('Mixed analysis response formats')
    for src, result in zip(request['reviews'], out.review_analyses):
        if result.review_id != src['review_id'] or result.book_id != src.get('book_id'):
            raise ValueError('Response review order or book mismatch')
        expected_input_type = src.get('input_type', 'review')
        actual_input_type = result.input_type if isinstance(result, ReviewResult) else 'review'
        if actual_input_type != expected_input_type:
            raise ValueError('Response input type mismatch')
        a = result.analysis
        if len(set(a.emotions)) != len(a.emotions):
            raise ValueError('Duplicate emotion')
        if isinstance(result, LegacyReviewResult):
            for item in a.aspects+a.reader_responses+a.preferred_elements+a.disliked_elements+a.preferred_themes:
                if item.evidence not in src['review']:
                    raise ValueError('Evidence does not belong to this review')
        for item in a.preferred_elements+a.disliked_elements:
            if item.element in labels:
                raise ValueError('Preference must be concrete')
    # Preserve the exact accepted response, including API metadata.
    return response
