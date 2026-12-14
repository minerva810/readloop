"""Validated contracts for question generation and answers submitted for analysis."""
from typing import Literal

from pydantic import Field, model_validator

from ai.analysis.schemas.common import StrictModel

QuestionType = Literal["emotion", "aspect", "evaluation", "reflection"]
AnswerType = Literal["short", "descriptive"]
QUESTION_COUNT = 3


class QuestionText(StrictModel):
    question: str = Field(min_length=8, max_length=160, pattern=r"[?？]$")
    question_type: QuestionType


class PreviousQuestion(QuestionText):
    question_id: str | None = Field(default=None, min_length=1, max_length=128)
    answer_type: AnswerType | None = None


class Question(QuestionText):
    question_id: str = Field(min_length=1, max_length=128)
    answer_type: AnswerType


class BookContext(StrictModel):
    title: str = Field(min_length=1, max_length=200)
    author: str = Field(default="", max_length=150)
    category: str = Field(default="", max_length=150)
    description: str = Field(default="", max_length=1500)
    user_genre: str | None = None


class PreferenceProfile(StrictModel):
    preferred_topics: list[str] = Field(default_factory=list)
    preferred_elements: list[str] = Field(default_factory=list)
    disliked_elements: list[str] = Field(default_factory=list)
    preferred_categories: list[str] = Field(default_factory=list)


class QuestionGenerationInput(StrictModel):
    book: BookContext
    preference_profile: PreferenceProfile | None = None
    previous_questions: list[PreviousQuestion | str] = Field(default_factory=list)
    answer_type: AnswerType = "descriptive"
    has_cumulative_profile: bool = Field(default=False, strict=True)


class QuestionGenerationOutput(StrictModel):
    answer_type: AnswerType
    questions: list[Question] = Field(min_length=QUESTION_COUNT, max_length=QUESTION_COUNT)
    source: Literal["rule_based", "openai", "rule_based_fallback"]
    model: str | None = None

    @model_validator(mode="after")
    def consistent_questions(self):
        if len({q.question_id for q in self.questions}) != QUESTION_COUNT:
            raise ValueError("Duplicate question_id")
        if any(q.answer_type != self.answer_type for q in self.questions):
            raise ValueError("Question answer_type differs from requested answer_type")
        return self


class Answer(StrictModel):
    question_id: str = Field(min_length=1, max_length=128)
    answer: str = Field(min_length=1, max_length=3000)


class QAAnswersInput(StrictModel):
    """Questions must come from the backend's saved question set, not user edits."""
    question_set_id: str | None = Field(default=None, min_length=1, max_length=128)
    questions: list[Question] = Field(min_length=QUESTION_COUNT, max_length=QUESTION_COUNT)
    answers: list[Answer] = Field(min_length=QUESTION_COUNT, max_length=QUESTION_COUNT)

    @model_validator(mode="after")
    def matching_ids(self):
        questions = [q.question_id for q in self.questions]
        answers = [a.question_id for a in self.answers]
        if len(set(questions)) != QUESTION_COUNT or len(set(answers)) != QUESTION_COUNT:
            raise ValueError("Duplicate question_id in questions or answers")
        if set(questions) != set(answers):
            raise ValueError("Question IDs and answer IDs must match exactly")
        if len({q.answer_type for q in self.questions}) != 1:
            raise ValueError("Question set must use one answer_type")
        return self

    def analysis_answers(self):
        answers = {a.question_id: a.answer for a in self.answers}
        return [{**q.model_dump(), "answer": answers[q.question_id]} for q in self.questions]
