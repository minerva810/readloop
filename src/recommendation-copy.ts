import { formatAspectLabels } from './aspect-labels.ts';

export function recommendationReason(reason: string): string {
  if (reason === '임베딩 검색 점수에 따른 후보입니다. (LLM 추천 이유 없음)') {
    return '독서 기록에서 발견한 취향과의 유사도를 바탕으로 골랐어요. 상세 추천 이유는 아직 제공되지 않습니다.';
  }

  return formatAspectLabels(reason);
}
