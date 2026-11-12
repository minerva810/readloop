/** Present the model's known score-only fallback without implying a generated explanation. */
export function recommendationReason(reason: string): string {
  return reason === '임베딩 검색 점수에 따른 후보입니다. (LLM 추천 이유 없음)'
    ? '독서 기록에서 발견한 취향과의 유사도를 바탕으로 골랐어요. 상세 추천 이유는 아직 제공되지 않습니다.'
    : reason;
}
