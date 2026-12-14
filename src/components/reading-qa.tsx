import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { parseQaBody, QA_QUESTIONS } from '../reading-qa';
import ExpandableReflection from './ExpandableReflection';

export type RecordMode = 'free' | 'qa';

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
export function ReadingRecordBody({ body, compact = false }: { body: string; compact?: boolean }) {
  const answers = parseQaBody(body);
  if (!answers) return <ExpandableReflection text={body} />;
  if (compact) return <ExpandableReflection text={answers.filter(Boolean).join('\n\n')} />;
  return (
    <View style={styles.savedQA}>
      {QA_QUESTIONS.map((question, i) => !answers[i] ? null : (
        <View key={i} style={styles.savedRow}>
          <Text style={styles.question}>Q{i + 1}. {question}</Text>
          <ExpandableReflection text={answers[i]} />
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
});
