import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useReadLoop } from '../../store';
import { genres, today, validateReflection, statusLabels, type Reflection } from '../../domain';
import { Button, C, Field, s } from '../../ui';
import { BookInfo } from '../../components/book-info';
import { Notice, Screen, useDialog } from '../../components/connected';
export default function BookRecordScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { snapshot, mutate, busy } = useReadLoop();
  const dialog = useDialog();
  const row = snapshot.library.find((b) => b.id === id);
  const [body, setBody] = useState(''),
    [day, setDay] = useState(today()),
    [rating, setRating] = useState(0);
  const [start, setStart] = useState(String(row?.current_page || 0)),
    [end, setEnd] = useState(''),
    [total, setTotal] = useState(row?.total_pages ? String(row.total_pages) : ''),
    [genre, setGenre] = useState(row?.book.genre || '미분류');
  const [editing, setEditing] = useState<string | undefined>(),
    [error, setError] = useState('');
  if (!row)
    return (
      <Screen title="책을 찾을 수 없어요">
        <Text style={s.body}>서재를 새로고침한 뒤 다시 열어 주세요.</Text>
      </Screen>
    );
  const records = snapshot.reflections
    .filter((r) => r.user_book_id === id)
    .sort((a, b) => b.day.localeCompare(a.day));
  function edit(record: Reflection) {
    setEditing(record.id);
    setBody(record.body);
    setDay(record.day);
    setRating(record.rating);
    setStart(String(record.start_page));
    setEnd(String(record.end_page));
    setError('');
  }
  async function save() {
    setError('');
    try {
      if (!/^\d+$/.test(start) || !/^\d+$/.test(end) || (total && !/^\d+$/.test(total)))
        throw new Error('페이지는 0 이상의 정수로 입력해 주세요.');
      const pages = total ? Number(total) : null;
      if (pages !== null && (pages < 1 || pages > 100000))
        throw new Error('전체 페이지 수를 확인해 주세요.');
      const record = {
        ...(editing ? { id: editing } : {}),
        user_book_id: id,
        day,
        body,
        rating,
        start_page: Number(start),
        end_page: Number(end),
        total_pages: pages,
        genre,
      };
      validateReflection(record, pages);
      await mutate('save-reflection', record);
      setBody('');
      setStart(end);
      setEnd('');
      setRating(0);
      setEditing(undefined);
      setDay(today());
      dialog({
        title: '기록을 저장했어요',
        message: '나의 서재에 기록을 남겼습니다. 새 기록 7개가 쌓이면 분석을 요청할 수 있어요.',
      });
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Screen title="책 정보" subtitle="책과 함께 쌓아 가는 나의 기록">
      <View style={styles.bookCard}>
        <BookInfo key={row.id} book={row.book} />
        <Text style={[s.small, { marginTop: 16 }]}>
          {statusLabels[row.status]} · {row.current_page} / {row.total_pages || '?'}쪽
        </Text>
        <Button secondary title="서재에서 책 삭제" disabled={busy} onPress={() => dialog({
          title: '서재에서 이 책을 삭제할까요?',
          message: `이 책과 연결된 독서 기록 ${records.length}개가 함께 삭제되며 복구할 수 없습니다. 누적 독서 취향과 추천도 초기화됩니다. 다른 책과 독후감은 남아 있으며 다시 분석할 수 있어요.`,
          confirm: '책과 기록 삭제',
          action: async () => {
            await mutate('delete-book', { id: row.id });
            router.replace('/(tabs)/library');
          },
        })} />
      </View>
      <Text style={s.eyebrow}>나의 독서 기록 · {records.length}개</Text>
      {!records.length && (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>아직 작성한 기록이 없어요</Text>
          <Text style={styles.emptyDescription}>아래에서 첫 번째 감상을 남겨 보세요.</Text>
        </View>
      )}
      {records.map((record) => (
        <View key={record.id} style={[styles.recordCard, { gap: 12 }]}>
          <View style={styles.recordHeader}>
            <Text style={styles.recordDate}>{record.day}</Text>
            <Text style={styles.recordPages}>
              {record.start_page}–{record.end_page}쪽 · {'★'.repeat(record.rating)}
            </Text>
          </View>
          <Text style={styles.recordContent}>{record.body}</Text>
          {!!record.analysis && (
            <View style={[s.card, { gap: 8 }]}>
              <Text style={s.eyebrow}>AI 독후감 요약{record.analysis.demo ? ' · 데모 예시' : ''}</Text>
              <Text style={s.body}>{record.analysis.summary}</Text>
            </View>
          )}
          <Text style={s.small}>
            {
              {
                pending: '분석 대기',
                processing: '분석 중',
                completed: '분석 완료',
                failed: '분석 실패 · 다시 요청할 수 있어요',
              }[record.status]
            }
          </Text>
          {['pending', 'failed'].includes(record.status) && (
            <Button secondary title="기록 수정" disabled={busy} onPress={() => edit(record)} />
          )}
          <Button
            secondary
            title="기록 삭제"
            disabled={busy}
            onPress={() =>
              dialog({
                title: '이 기록을 삭제할까요?',
                message:
                  '기록은 복구할 수 없습니다. 이 기록이 반영될 수 있는 누적 AI 취향과 추천도 초기화되며, 남은 기록은 다시 분석할 수 있습니다.',
                confirm: '기록 삭제',
                action: async () => {
                  await mutate('delete-reflection', { id: record.id });
                  if (editing === record.id) {
                    setEditing(undefined);
                    setBody('');
                  }
                },
              })
            }
          />
        </View>
      ))}
      <Text style={s.eyebrow}>{editing ? '독서 기록 수정' : '새 독서 기록'}</Text>
      <View style={[styles.writeCard, { gap: 16 }]}>
        <Field label="독서 날짜 · 예: 2026-10-24" value={day} onChangeText={setDay} maxLength={10} />
        <Field
          label="오늘 읽고 느낀 점 · 10~5,000자"
          value={body}
          onChangeText={setBody}
          multiline
          maxLength={5000}
          placeholder="오늘 마음에 남은 장면은 무엇인가요?"
        />
        <Text style={s.label}>별점</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable
              key={n}
              accessibilityRole="button"
              accessibilityLabel={`별점 ${n}점`}
              accessibilityState={{ selected: rating === n }}
              onPress={() => setRating(n)}
              style={{ minWidth: 40, minHeight: 44, justifyContent: 'center' }}
            >
              <Text style={{ fontSize: 28, color: n <= rating ? C.accent : C.line }}>★</Text>
            </Pressable>
          ))}
        </View>
        <Field
          label="시작 페이지"
          value={start}
          onChangeText={setStart}
          keyboardType="number-pad"
        />
        <Field label="끝 페이지" value={end} onChangeText={setEnd} keyboardType="number-pad" />
        <Field
          label="전체 페이지 · 모르면 비워 두세요"
          value={total}
          onChangeText={setTotal}
          keyboardType="number-pad"
        />
        <Text style={s.label}>책의 장르</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[...genres, '미분류'].map((value) => (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected: genre === value }}
              onPress={() => setGenre(value)}
              style={[s.pill, genre === value && { backgroundColor: '#6D503B' }]}
            >
              <Text style={{ color: C.ink, fontSize: 12 }}>{value}</Text>
            </Pressable>
          ))}
        </View>
        <Notice text={error} />
        <Button
          title={editing ? '수정 내용 저장' : '오늘의 독서 기록 저장'}
          loading={busy}
          onPress={() => void save()}
        />
        {editing && (
          <Button
            secondary
            title="수정 취소"
            onPress={() => {
              setEditing(undefined);
              setBody('');
              setDay(today());
              setRating(0);
            }}
          />
        )}
      </View>
      <Button secondary title="독서 취향 분석 보기" onPress={() => router.push('/analysis')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#191815',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 48,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 20,
  },
  backButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: {
    color: '#E9E1D5',
    fontSize: 25,
  },
  headerTitle: {
    flex: 1,
    color: '#E9E1D5',
    fontFamily: 'serif',
    fontSize: 19,
  },
  bookCard: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderColor: 'rgba(255,255,255,0.13)',
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 14,
    marginBottom: 12,
  },
  coverArea: {
    alignItems: 'center',
    marginBottom: 12,
  },
  cover: {
    width: 145,
    height: 190,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 3,
    borderColor: '#E8E2D7',
    borderRadius: 2,
  },
  coverTitle: {
    color: '#F5EBDD',
    fontSize: 15,
    textAlign: 'center',
    fontFamily: 'serif',
    marginTop: 14,
  },
  coverDecoration: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  coverAuthor: {
    color: '#E8DFD1',
    fontSize: 8,
    textAlign: 'center',
  },
  bookInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  bookInfo: {
    flex: 1,
  },
  bookTitle: {
    color: '#E9E1D5',
    fontSize: 13,
    fontFamily: 'serif',
  },
  author: {
    color: '#9A9185',
    fontSize: 10,
    marginTop: 4,
  },
  ratingArea: {
    alignItems: 'flex-end',
  },
  starRow: {
    flexDirection: 'row',
  },
  star: {
    color: '#766C5F',
    fontSize: 17,
  },
  activeStar: {
    color: '#D5AD72',
  },
  ratingHint: {
    color: '#B49370',
    fontSize: 9,
    marginTop: 2,
  },
  totalPages: {
    color: '#9A9185',
    fontSize: 9,
    marginTop: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 12,
    marginTop: 2,
  },
  sectionTitle: {
    color: '#D9D0C4',
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1,
  },
  recordCount: {
    color: '#8F887D',
    fontSize: 9,
  },
  recordCard: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderRadius: 13,
    padding: 12,
    marginBottom: 10,
  },
  recordHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 7,
  },
  recordDate: {
    color: '#C9815F',
    fontSize: 11,
    fontWeight: '600',
  },
  recordPages: {
    color: '#9A9185',
    fontSize: 9,
  },
  recordContent: {
    color: '#C7BFB4',
    fontSize: 14,
    lineHeight: 23,
  },
  emptyCard: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    marginBottom: 22,
  },
  emptyTitle: {
    color: '#D9D0C4',
    fontSize: 12,
  },
  emptyDescription: {
    color: '#91897F',
    fontSize: 10,
    marginTop: 7,
    textAlign: 'center',
  },
  writeCard: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderRadius: 13,
    padding: 12,
  },
  inputLabel: {
    color: '#C7BFB4',
    fontSize: 9,
    marginBottom: 9,
  },
  reflectionInput: {
    minHeight: 120,
    color: '#E9E1D5',
    fontSize: 11,
    lineHeight: 17,
    backgroundColor: 'rgba(0,0,0,0.12)',
    borderColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
  },
  writeFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  pageInputs: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pageInput: {
    flex: 1,
    minWidth: 0,
    color: '#C7BFB4',
    fontSize: 10,
    paddingVertical: 9,
  },
  pageSeparator: {
    color: '#8F887D',
  },
  submitButton: {
    backgroundColor: '#626B58',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  submitText: {
    color: '#F1EADF',
    fontSize: 9,
    textAlign: 'center',
    lineHeight: 13,
  },
});
