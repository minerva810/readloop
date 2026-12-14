const aspectLabels: Record<string, string> = {
  TOPIC_IDEA: '주제와 아이디어',
  PERSON_CHARACTER: '인물과 캐릭터',
  EVENT_EXAMPLE: '사건과 사례',
  ARGUMENT_INFORMATION: '논점과 정보',
  SETTING_CONTEXT: '배경과 맥락',
  AUTHOR_STYLE: '작가의 문체',
  STYLE_EXPRESSION: '문체와 표현',
  AUTHOR_INTENT: '작가의 의도',
  STRUCTURE_PACING: '구성과 전개 속도',
  DIFFICULTY: '난이도',
};

const aspectCode = new RegExp(`\\b(${Object.keys(aspectLabels).join('|')})\\b`, 'g');

export function formatAspectLabels(text: string): string {
  return text.replace(aspectCode, (code) => aspectLabels[code]);
}
