import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export type RecordMode = 'free' | 'qa';
export const QA_QUESTIONS = [
  '오늘 읽은 내용 중 가장 기억에 남는 장면은 무엇인가요?',
  '그 장면에서 어떤 감정을 느꼈나요?',
  '공감하거나 이해하기 어려웠던 인물이 있나요?',
  '오늘 읽은 내용을 나의 경험이나 생각과 연결한다면?',
] as const;

const MARKER = '[ReadLoop Q&A]';
const EMPTY = ['', '', '', ''];

export function emptyQaAnswers(): string[] {
  return [...EMPTY];
}

export function isQaBody(body: string): boolean {
  return body.startsWith(`${MARKER}\n`);
}

/**
 * 기존 save-reflection / AI 분석 API와의 호환성을 위해 질문과 답변을
 * 평문으로 보존합니다. 단독 JSON 컬럼이나 DB migration은 필요하지 않습니다.
 */
export function buildQaBody(answers: string[]): string {
  const blocks = QA_QUESTIONS.map((question, index) => {
    const answer = (answers[index] || '').trim();
    return answer ? `Q${index + 1}. ${question}\nA${index + 1}. ${answer}` : null;
  }).filter((block): block is string => block !== null);
  return `${MARKER}\n\n${blocks.join('\n\n')}`;
}

/** 기존에 저장한 Q&A 기록을 다시 열어 수정할 수 있도록 역변환합니다. */
export function parseQaBody(body: string): string[] {
  const answers = emptyQaAnswers();
  if (!isQaBody(body)) return answers;
  const segments = body.slice(MARKER.length).trim().split(/\n\n(?=Q[1-4]\. )/);
  for (const segment of segments) {
    const match = segment.match(/^Q([1-4])\. [^\n]*\nA\1\. ([\s\S]*)$/);
    if (match) answers[Number(match[1]) - 1] = match[2].trim();
  }
  return answers;
}

export function validateQaAnswers(answers: string[]): void {
  const content = answers.join('').trim();
  if (content.length < 10) {
    throw new Error('Q&A 답변을 합쳐 10자 이상 작성해 주세요.');
  }
  if (buildQaBody(answers).length > 5000) {
    throw new Error('질문을 포함한 독서 기록은 5,000자 이하여야 해요.');
  }
}

const C = {
  ink: '#493326', brown: '#89654C', sage: '#59634F',
  accent: '#D99560', line: '#E5D5C5', card: '#FFF9F0', paper: '#F5E9D8',
};

export function RecordModeSelector({ mode, onChange }: {
  mode: RecordMode;
  onChange: (mode: RecordMode) => void;
}) {
  return (
    <View style={styles.modeRow}>
      {([{ key: 'free', label: '자유 작성' }, { key: 'qa', label: 'Q&A 작성' }] as const)
        .map((option) => {
          const selected = mode === option.key;
          return (
            <Pressable
              key={option.key}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onChange(option.key)}
              style={[styles.modeButton, selected && styles.modeSelected]}
            >
              <Text style={[styles.modeText, selected && styles.modeTextSelected]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
    </View>
  );
}

export function ReadingQA({ answers, onChange }: {
  answers: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <View style={styles.questions}>
      <Text style={styles.help}>마음에 드는 질문만 골라 답해도 괜찮아요.</Text>
      {QA_QUESTIONS.map((question, index) => (
        <View key={index} style={styles.qaCard}>
          <Text style={styles.question}>Q{index + 1}. {question}</Text>
          <TextInput
            style={styles.answerInput}
            multiline
            textAlignVertical="top"
            value={answers[index] || ''}
            onChangeText={(value) => onChange(answers.map((answer, i) => i === index ? value : answer))}
            placeholder="나만의 생각을 적어 보세요."
            placeholderTextColor={C.brown}
            maxLength={1000}
            accessibilityLabel={`${index + 1}번 질문 답변`}
          />
        </View>
      ))}
      <Text style={styles.help}>답변 {answers.filter((value) => value.trim()).length} / 4개 · 답변 합계 10자 이상</Text>
    </View>
  );
}

/** 지난 기록 카드에서도 Q&A의 질문/답변을 구분해 보여줍니다. */
export function ReadingRecordBody({ body }: { body: string }) {
  if (!isQaBody(body)) return <Text style={styles.plainBody}>{body}</Text>;
  const answers = parseQaBody(body);
  return (
    <View style={styles.savedQA}>
      {QA_QUESTIONS.map((question, i) => !answers[i] ? null : (
        <View key={i} style={styles.savedRow}>
          <Text style={styles.question}>Q{i + 1}. {question}</Text>
          <Text style={styles.plainBody}>{answers[i]}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  modeRow: { flexDirection: 'row', gap: 8, marginTop: 5, marginBottom: 12 },
  modeButton: {
    flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center',
    borderWidth: 1, borderColor: C.line, backgroundColor: C.paper,
  },
  modeSelected: { backgroundColor: C.sage, borderColor: C.sage },
  modeText: { fontSize: 14, fontWeight: '600', color: C.brown },
  modeTextSelected: { color: C.card },
  questions: { gap: 12 },
  help: { color: C.brown, fontSize: 12, lineHeight: 18 },
  qaCard: { padding: 12, backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 12, gap: 10 },
  question: { fontSize: 14, fontWeight: '700', lineHeight: 21, color: C.sage },
  answerInput: {
  borderWidth: 1,
  borderColor: C.line,
  backgroundColor: C.paper, // #F5E9D8
  borderRadius: 10,
  padding: 12,
  minHeight: 82,
  fontSize: 14,
  lineHeight: 21,
  color: C.ink,
},
  savedQA: { gap: 12, marginVertical: 4 },
  savedRow: { gap: 5 },
  plainBody: { fontSize: 14, color: C.ink, lineHeight: 23 },
});
