export const QA_QUESTIONS = [
  '오늘 읽은 내용 중 가장 기억에 남는 장면은 무엇인가요?',
  '그 장면에서 어떤 감정을 느꼈나요?',
  '공감하거나 이해하기 어려웠던 인물이 있나요?',
  '오늘 읽은 내용을 나의 경험이나 생각과 연결한다면?',
] as const;

const marker = '[ReadLoop Q&A]\n\n';

export function emptyQaAnswers(): string[] {
  return QA_QUESTIONS.map(() => '');
}

export function buildQaBody(answers: readonly string[]): string {
  const blocks = QA_QUESTIONS.flatMap((question, index) => {
    const answer = answers[index]?.trim();
    const number = index + 1;
    return answer ? [`Q${number}. ${question}\nA${number}. ${answer}`] : [];
  });
  return marker + blocks.join('\n\n');
}

export function parseQaBody(body: string): string[] | null {
  const normalized = body.replace(/\r\n/g, '\n');
  if (!normalized.startsWith(marker)) return null;

  const content = normalized.slice(marker.length);
  const blocks = [...content.matchAll(/(?:^|\n\n)Q([1-4])\. ([^\n]*)\nA\1\. /g)]
    .filter(([, number, question]) => QA_QUESTIONS[Number(number) - 1] === question);
  if (blocks[0]?.index !== 0) return null;

  const answers = emptyQaAnswers();
  for (const [index, block] of blocks.entries()) {
    const start = block.index + block[0].length;
    answers[Number(block[1]) - 1] = content.slice(start, blocks[index + 1]?.index).trim();
  }
  return answers.some(Boolean) ? answers : null;
}

export function validateQaAnswers(answers: readonly string[]): void {
  if (answers.reduce((length, answer) => length + answer.trim().length, 0) < 10) {
    throw new Error('Q&A 답변을 합쳐 10자 이상 작성해 주세요.');
  }
  if (buildQaBody(answers).length > 5000) {
    throw new Error('질문을 포함한 독서 기록은 5,000자 이하여야 해요.');
  }
}
