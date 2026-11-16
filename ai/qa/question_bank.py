"""Editable question templates and analysis-purpose labels; no generation logic."""

QUESTION_TYPES = ("emotion", "aspect", "evaluation", "reflection")

USER_GENRES = ('소설', '에세이·수필', '시·희곡', '경제·경영', '인문·철학', '심리', '사회·정치', '역사·문화', '과학', '건강·의학', '육아·생활', '예술·취미')

RULE_QUESTIONS = {
    "소설": {
        "short": [
            {
                "question": "가장 인상 깊었던 등장인물은 누구인가요?",
                "question_type": "aspect"
            },
            {
                "question": "이 작품에서 기억에 남는 갈등은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "이야기의 분위기를 한 단어로 표현한다면 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "가장 몰입했던 장면은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "가장 마음에 들었던 서사 요소는 무엇인가요?",
                "question_type": "aspect"
            }
        ],
        "descriptive": [
            {
                "question": "이야기의 전개 속도가 독서 경험에 어떤 영향을 주었나요?",
                "question_type": "aspect"
            },
            {
                "question": "등장인물의 선택 중 특히 인상 깊었던 부분을 어떤 이유로 기억하나요?",
                "question_type": "reflection"
            },
            {
                "question": "작품에서 묘사한 관계나 갈등에 대해 어떤 생각이 들었나요?",
                "question_type": "reflection"
            },
            {
                "question": "서술 방식이나 분위기가 몰입에 어떤 영향을 주었나요?",
                "question_type": "aspect"
            },
            {
                "question": "작품에서 마음에 들거나 아쉬웠던 부분을 이유와 함께 설명해 주실 수 있나요?",
                "question_type": "evaluation"
            }
        ]
    },
    "에세이·수필": {
        "short": [
            {
                "question": "가장 공감했던 경험이나 생각은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "마음에 남은 문장이나 표현은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "작가의 시선에서 인상 깊었던 부분은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "이 책을 읽고 떠오른 감정은 무엇인가요?",
                "question_type": "emotion"
            },
            {
                "question": "기억에 남는 일상적 소재는 무엇인가요?",
                "question_type": "aspect"
            }
        ],
        "descriptive": [
            {
                "question": "작가가 전하는 경험이나 생각 중 무엇에 가장 공감했나요?",
                "question_type": "aspect"
            },
            {
                "question": "이 책의 문체와 표현 방식은 읽는 경험에 어떤 영향을 주었나요?",
                "question_type": "aspect"
            },
            {
                "question": "자신의 일상과 연결하여 새롭게 생각한 부분은 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "공감하기 어려웠던 생각이 있다면 어떤 이유 때문인가요?",
                "question_type": "evaluation"
            },
            {
                "question": "마음에 남은 대목이 자신의 생각을 어떻게 변화시켰나요?",
                "question_type": "reflection"
            }
        ]
    },
    "시·희곡": {
        "short": [
            {
                "question": "가장 기억에 남는 시어 또는 대사는 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "작품을 읽고 떠오른 감정은 무엇인가요?",
                "question_type": "emotion"
            },
            {
                "question": "가장 인상 깊었던 표현 방식은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "작품의 분위기를 한 단어로 나타내면 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "반복해서 읽고 싶은 구절은 무엇인가요?",
                "question_type": "aspect"
            }
        ],
        "descriptive": [
            {
                "question": "이 작품의 언어나 대사가 어떤 감정을 불러일으켰나요?",
                "question_type": "emotion"
            },
            {
                "question": "작품의 리듬이나 표현 방식에서 어떤 점이 인상 깊었나요?",
                "question_type": "aspect"
            },
            {
                "question": "기억에 남는 구절을 선택한 이유는 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "작품을 읽으며 상상하게 된 장면이나 분위기를 어떻게 설명할 수 있나요?",
                "question_type": "aspect"
            },
            {
                "question": "이 작품의 표현 중 이해하기 어렵거나 아쉬웠던 부분은 무엇인가요?",
                "question_type": "evaluation"
            }
        ]
    },
    "경제·경영": {
        "short": [
            {
                "question": "가장 흥미로웠던 경제·경영 개념은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "가장 기억에 남는 실제 사례는 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "더 알아보고 싶은 경제 주제는 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "실생활에 적용해 보고 싶은 아이디어는 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "설명이 어려웠던 개념은 무엇인가요?",
                "question_type": "evaluation"
            }
        ],
        "descriptive": [
            {
                "question": "책에서 제시한 경제·경영 관점 중 특히 설득력 있었던 부분은 무엇인가요?",
                "question_type": "evaluation"
            },
            {
                "question": "책의 사례를 자신의 소비나 일상 경험에 어떻게 연결할 수 있나요?",
                "question_type": "reflection"
            },
            {
                "question": "새롭게 배운 개념이 기존 생각을 어떻게 바꾸었나요?",
                "question_type": "reflection"
            },
            {
                "question": "책에서 소개한 전략의 현실적인 한계는 무엇이라고 생각하나요?",
                "question_type": "evaluation"
            },
            {
                "question": "책의 정보 전달 방식에서 도움이 되거나 아쉬웠던 점은 무엇인가요?",
                "question_type": "evaluation"
            }
        ]
    },
    "인문·철학": {
        "short": [
            {
                "question": "가장 오래 생각하게 된 질문은 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "기억에 남는 철학적 개념은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "가장 공감한 관점은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "더 깊이 탐구하고 싶은 주제는 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "이해하기 어려웠던 주장은 무엇인가요?",
                "question_type": "evaluation"
            }
        ],
        "descriptive": [
            {
                "question": "책의 관점 중 자신의 생각과 가장 많이 달랐던 부분은 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "이 책이 기존 가치관에 어떤 질문을 던졌나요?",
                "question_type": "reflection"
            },
            {
                "question": "인상 깊었던 주장에 동의하거나 동의하지 않는 이유는 무엇인가요?",
                "question_type": "evaluation"
            },
            {
                "question": "책의 개념을 일상에서 경험한 일과 어떻게 연결할 수 있나요?",
                "question_type": "reflection"
            },
            {
                "question": "책의 논의 방식에서 설득력 있거나 아쉬운 점은 무엇인가요?",
                "question_type": "evaluation"
            }
        ]
    },
    "심리": {
        "short": [
            {
                "question": "가장 흥미로웠던 심리 개념은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "더 알아보고 싶은 심리 주제는 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "가장 기억에 남는 행동 사례는 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "이해하기 어려웠던 개념은 무엇인가요?",
                "question_type": "evaluation"
            },
            {
                "question": "가장 공감했던 설명은 무엇인가요?",
                "question_type": "aspect"
            }
        ],
        "descriptive": [
            {
                "question": "책에서 소개한 심리 개념을 일상의 경험과 어떻게 연결해 보았나요?",
                "question_type": "reflection"
            },
            {
                "question": "인간의 행동을 설명하는 관점 중 인상 깊었던 것은 무엇이며 그 이유는 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "심리학적 설명에 공감하거나 의문을 가진 부분은 무엇인가요?",
                "question_type": "evaluation"
            },
            {
                "question": "책의 사례나 설명 방식이 이해에 어떤 영향을 주었나요?",
                "question_type": "aspect"
            },
            {
                "question": "더 탐구하고 싶은 심리 주제가 생겼다면 그 이유는 무엇인가요?",
                "question_type": "reflection"
            }
        ]
    },
    "사회·정치": {
        "short": [
            {
                "question": "가장 주목하게 된 사회적 쟁점은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "인상 깊었던 주장이나 사례는 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "더 알아보고 싶은 사회 문제는 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "가장 설득력 있었던 근거는 무엇인가요?",
                "question_type": "evaluation"
            },
            {
                "question": "새롭게 알게 된 제도나 현상은 무엇인가요?",
                "question_type": "aspect"
            }
        ],
        "descriptive": [
            {
                "question": "책에서 제시한 사회적 관점에 동의하거나 이견이 있는 부분은 무엇인가요?",
                "question_type": "evaluation"
            },
            {
                "question": "이 책이 사회 문제를 바라보는 자신의 시각에 어떤 영향을 주었나요?",
                "question_type": "reflection"
            },
            {
                "question": "인상 깊었던 주장의 근거를 어떻게 평가하나요?",
                "question_type": "evaluation"
            },
            {
                "question": "책에서 다룬 문제를 현재 사회와 어떤 점에서 연결해 생각했나요?",
                "question_type": "reflection"
            },
            {
                "question": "다른 관점에서 더 살펴보고 싶은 쟁점은 무엇인가요?",
                "question_type": "reflection"
            }
        ]
    },
    "역사·문화": {
        "short": [
            {
                "question": "가장 인상 깊었던 시대나 문화는 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "기억에 남는 역사적 사건이나 사례는 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "더 알아보고 싶은 지역이나 시대는 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "새롭게 알게 된 문화적 특징은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "가장 궁금했던 역사적 쟁점은 무엇인가요?",
                "question_type": "reflection"
            }
        ],
        "descriptive": [
            {
                "question": "책의 역사적 해석 중 새롭게 생각하게 된 부분은 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "다른 시대의 문화와 오늘날의 생활을 어떻게 비교해 보았나요?",
                "question_type": "reflection"
            },
            {
                "question": "기억에 남는 역사적 사례가 인상 깊었던 이유는 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "책에 소개된 사건이나 문화에 대해 더 탐구하고 싶은 점은 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "저자의 역사 서술 방식에서 도움이 되거나 아쉬웠던 점은 무엇인가요?",
                "question_type": "evaluation"
            }
        ]
    },
    "과학": {
        "short": [
            {
                "question": "가장 흥미로웠던 과학 개념은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "더 알아보고 싶은 과학 주제는 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "기억에 남는 실험이나 사례는 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "어렵게 느껴졌던 개념은 무엇인가요?",
                "question_type": "evaluation"
            },
            {
                "question": "새롭게 알게 된 과학적 사실은 무엇인가요?",
                "question_type": "reflection"
            }
        ],
        "descriptive": [
            {
                "question": "책에서 다룬 과학 개념을 일상 경험과 어떻게 연결할 수 있나요?",
                "question_type": "reflection"
            },
            {
                "question": "과학적 설명 중 설득력 있거나 의문이 들었던 부분은 무엇인가요?",
                "question_type": "evaluation"
            },
            {
                "question": "새롭게 알게 된 내용이 기존 생각에 어떤 변화를 주었나요?",
                "question_type": "reflection"
            },
            {
                "question": "책의 사례나 설명 방식에서 이해에 도움이 된 점은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "이 책을 통해 더 탐구하고 싶어진 주제와 그 이유는 무엇인가요?",
                "question_type": "reflection"
            }
        ]
    },
    "건강·의학": {
        "short": [
            {
                "question": "가장 기억에 남는 건강 관련 개념은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "추가로 확인해 보고 싶은 의학 정보는 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "가장 이해하기 쉬웠던 설명은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "어렵게 느껴진 용어는 무엇인가요?",
                "question_type": "evaluation"
            },
            {
                "question": "책에서 중요하게 다룬 주제는 무엇인가요?",
                "question_type": "aspect"
            }
        ],
        "descriptive": [
            {
                "question": "책에서 제시한 건강 정보를 신뢰할 만하다고 느낀 근거는 무엇인가요?",
                "question_type": "evaluation"
            },
            {
                "question": "의학적 설명 중 더 확인해 보고 싶은 내용은 무엇이며 그 이유는 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "책의 정보 전달 방식에서 이해하기 쉬웠거나 어려웠던 점은 무엇인가요?",
                "question_type": "evaluation"
            },
            {
                "question": "책을 읽으며 새롭게 생각하게 된 건강 관련 주제는 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "건강 정보의 적용 범위나 한계에 대해 어떤 의문이 생겼나요?",
                "question_type": "evaluation"
            }
        ]
    },
    "육아·생활": {
        "short": [
            {
                "question": "일상에 적용해 보고 싶은 아이디어는 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "가장 유용하다고 느낀 생활 정보는 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "기억에 남는 사례는 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "추가로 알아보고 싶은 생활 주제는 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "현실적으로 어려워 보였던 방법은 무엇인가요?",
                "question_type": "evaluation"
            }
        ],
        "descriptive": [
            {
                "question": "책에서 제안한 생활 방식이 현실적으로 도움이 될 만하다고 느낀 이유는 무엇인가요?",
                "question_type": "evaluation"
            },
            {
                "question": "책의 사례를 자신의 일상과 비교해 어떤 생각이 들었나요?",
                "question_type": "reflection"
            },
            {
                "question": "실천하기 어려울 것 같은 조언과 그 이유는 무엇인가요?",
                "question_type": "evaluation"
            },
            {
                "question": "책을 읽고 새롭게 관심을 가지게 된 생활 주제는 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "정보의 설명 방식에서 이해하기 좋거나 아쉬웠던 점은 무엇인가요?",
                "question_type": "evaluation"
            }
        ]
    },
    "예술·취미": {
        "short": [
            {
                "question": "가장 흥미로웠던 예술 작품이나 활동은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "기억에 남는 표현 기법은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "시도해 보고 싶은 취미 활동은 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "가장 마음에 들었던 시각적 요소는 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "더 알아보고 싶은 예술 분야는 무엇인가요?",
                "question_type": "reflection"
            }
        ],
        "descriptive": [
            {
                "question": "책에서 소개한 예술적 표현 방식에서 인상 깊었던 점은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "이 책을 읽으며 자신의 취향이나 감상 방식에 어떤 변화가 있었나요?",
                "question_type": "reflection"
            },
            {
                "question": "직접 시도해 보고 싶은 활동이 있다면 그 이유는 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "책에서 소개한 사례나 기법 중 이해하기 어려웠던 점은 무엇인가요?",
                "question_type": "evaluation"
            },
            {
                "question": "가장 마음에 든 작품이나 활동을 다른 사람에게 어떻게 소개하고 싶나요?",
                "question_type": "aspect"
            }
        ]
    },
    "기타": {
        "short": [
            {
                "question": "『{title}』에서 가장 기억에 남는 내용은 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "가장 흥미로웠던 주제는 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "가장 먼저 떠오른 감정은 무엇인가요?",
                "question_type": "emotion"
            },
            {
                "question": "가장 어렵게 느껴졌던 부분은 무엇인가요?",
                "question_type": "evaluation"
            },
            {
                "question": "다음에 더 읽고 싶은 주제는 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "이 책의 분위기를 한 단어로 표현하면 무엇인가요?",
                "question_type": "emotion"
            },
            {
                "question": "가장 마음에 든 표현이나 사례는 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "기억에 남는 단어나 개념은 무엇인가요?",
                "question_type": "aspect"
            }
        ],
        "descriptive": [
            {
                "question": "이 책에서 가장 인상 깊었던 부분과 그 이유는 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "책을 읽기 전과 후에 달라진 생각은 무엇인가요?",
                "question_type": "reflection"
            },
            {
                "question": "특히 마음에 들었던 요소는 무엇이며 그 이유는 무엇인가요?",
                "question_type": "aspect"
            },
            {
                "question": "아쉬웠던 부분이 있다면 어떤 점이 아쉬웠나요?",
                "question_type": "evaluation"
            },
            {
                "question": "이 책을 자신의 경험과 연결하여 어떤 생각을 했나요?",
                "question_type": "reflection"
            },
            {
                "question": "책을 읽는 동안 느낀 감정의 변화를 어떻게 설명할 수 있나요?",
                "question_type": "emotion"
            },
            {
                "question": "이 책을 다른 사람에게 소개한다면 어떤 점을 강조하고 싶나요?",
                "question_type": "aspect"
            },
            {
                "question": "다음에 읽고 싶은 책의 특징은 무엇이며 그 이유는 무엇인가요?",
                "question_type": "reflection"
            }
        ]
    }
}
