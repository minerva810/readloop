# taxonomy_v1.0

from enum import Enum

class Sentiment(str, Enum):  # lv1
    POSITIVE = "positive"
    NEUTRAL = "neutral"
    NEGATIVE = "negative"
    MIXED = "mixed"


class Emotion(str, Enum): # lv2
    JOY = "Joy"
    INTEREST = "Interest"
    SURPRISE = "Surprise"
    SADNESS = "Sadness"
    ANGER_DISGUST = "Anger_Disgust"
    FEAR_ANXIETY = "Fear_Anxiety"
    EMPATHY = "Empathy"
    DISAPPOINTMENT_BOREDOM = "Disappointment_Boredom"


class AspectCategory(str, Enum): # lv3
    TOPIC_IDEA = "TOPIC_IDEA"
    PERSON_CHARACTER = "PERSON_CHARACTER"
    EVENT_EXAMPLE = "EVENT_EXAMPLE"
    ARGUMENT_INFORMATION = "ARGUMENT_INFORMATION"
    SETTING_CONTEXT = "SETTING_CONTEXT"
    STYLE_EXPRESSION = "STYLE_EXPRESSION"
    AUTHOR_INTENT = "AUTHOR_INTENT"
    STRUCTURE_PACING = "STRUCTURE_PACING"
    DIFFICULTY = "DIFFICULTY"


class ReaderResponse(str, Enum): # lv4
    INSIGHT_LEARNING = "INSIGHT_LEARNING"
    AGREEMENT = "AGREEMENT"
    DISAGREEMENT = "DISAGREEMENT"
    QUESTION_CONFUSION = "QUESTION_CONFUSION"
    SELF_REFLECTION = "SELF_REFLECTION"
    APPLICATION_INTENTION = "APPLICATION_INTENTION"