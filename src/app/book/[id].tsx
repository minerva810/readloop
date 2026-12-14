import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useDialog } from '../../components/connected';
import {
  ReadingQA, ReadingRecordBody, RecordModeSelector, type RecordMode,
} from '../../components/reading-qa';
import { WallpaperScreen } from '../../components/WallpaperScreen';
import { REFLECTIONS_PER_PAGE, genres, statusLabels, today, validateReflection, type Reflection } from '../../domain';
import { buildQaBody, emptyQaAnswers, parseQaBody, validateQaAnswers } from '../../reading-qa';
import { useReadLoop } from '../../store';
import { Button, Cover } from '../../ui';

const COLOR = {
  paper: '#F5E9D8',
  card: '#FFF9F0',
  ink: '#493326',
  brown: '#89654C',
  sage: '#59634F',
  sageLight: '#E0E3D2',
  accent: '#D99560',
  line: '#E5D5C5',
  white: '#FFFFFF',
  danger: '#AB5B49',
};

const ANALYSIS_LABELS: Record<Reflection['status'], string> = {
  pending: '분석 대기',
  processing: '분석 중',
  completed: '분석 완료',
  failed: '분석 실패 · 다시 요청 가능',
};


export default function BookRecordScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const { snapshot, mutate, busy } = useReadLoop();
  const dialog = useDialog();
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);

  const row = snapshot.library.find((b) => b.id === id);
  const [body, setBody] = useState('');
  const [recordMode, setRecordMode] = useState<RecordMode>('free');
  const [qaAnswers, setQaAnswers] = useState<string[]>(emptyQaAnswers());
  const [day, setDay] = useState(today());
  const [rating, setRating] = useState(0);
  const [start, setStart] = useState(String(row?.current_page || 0));
  const [end, setEnd] = useState('');
  const [total, setTotal] = useState(
    row?.total_pages ? String(row.total_pages) : '',
  );
  const [genre, setGenre] = useState(row?.book.genre || '미분류');
  const [editing, setEditing] = useState<string | undefined>();
  const [error, setError] = useState('');
  const [visibleCount, setVisibleCount] = useState(REFLECTIONS_PER_PAGE);

  if (!row) {
    return (
      <WallpaperScreen>
      <View style={styles.missingPage}>
        <Stack.Screen options={{ headerShown: false }} />
        <Ionicons name="book-outline" size={45} color={COLOR.sage} />
        <Text style={styles.emptyTitle}>책을 찾을 수 없어요</Text>
        <Text style={styles.emptyDescription}>
          서재를 새로고침한 뒤 다시 열어 주세요.
        </Text>
        <Pressable
          style={styles.primaryButton}
          onPress={() => router.replace('/(tabs)/library')}
        >
          <Text style={styles.primaryText}>서재로 돌아가기</Text>
        </Pressable>
      </View>
      </WallpaperScreen>
    );
  }

  const records = snapshot.reflections
    .filter((r) => r.user_book_id === id)
    .sort((a, b) => b.day.localeCompare(a.day));
  const visible = records.slice(0, visibleCount);
  const nextCount = Math.min(REFLECTIONS_PER_PAGE, records.length - visible.length);

  const totalPages = row.total_pages ?? row.book.pages;
  const progress =
    totalPages && totalPages > 0
      ? Math.min(100, Math.max(0, Math.round((row.current_page / totalPages) * 100)))
      : row.status === 'completed'
        ? 100
        : null;

  function resetForm(nextStart = String(row?.current_page ?? 0)) {
    setEditing(undefined);
    setBody('');
    setRecordMode('free');
    setQaAnswers(emptyQaAnswers());
    setDay(today());
    setRating(0);
    setStart(nextStart);
    setEnd('');
    setError('');
  }

  function edit(record: Reflection) {
    if (record.status !== 'pending' && record.status !== 'failed') return;
    setEditing(record.id);
    const savedAnswers = parseQaBody(record.body);
    setRecordMode(savedAnswers ? 'qa' : 'free');
    setQaAnswers(savedAnswers ?? emptyQaAnswers());
    setBody(savedAnswers ? '' : record.body);
    setDay(record.day);
    setRating(record.rating);
    setStart(String(record.start_page));
    setEnd(String(record.end_page));
    setError('');
    // 작성 폼은 책 정보 카드 아래에 배치되어 있어요.
    scrollRef.current?.scrollTo({ y: 320, animated: true });
  }

  async function save() {
    setError('');
    try {
      if (!/^\d+$/.test(start) || !/^\d+$/.test(end) || (total && !/^\d+$/.test(total))) {
        throw new Error('페이지는 0 이상의 정수로 입력해 주세요.');
      }
      const pages = total ? Number(total) : null;
      if (pages !== null && (pages < 1 || pages > 100000)) {
        throw new Error('전체 페이지 수를 확인해 주세요.');
      }
      if (recordMode === 'qa') validateQaAnswers(qaAnswers);
      const recordBody = recordMode === 'qa' ? buildQaBody(qaAnswers) : body;
      const record = {
        ...(editing ? { id: editing } : {}),
        user_book_id: id,
        day,
        body: recordBody,
        rating,
        start_page: Number(start),
        end_page: Number(end),
        total_pages: pages,
        genre,
      };
      validateReflection(record, pages);
      await mutate('save-reflection', record);
      resetForm(end);
      dialog({
        title: '기록을 저장했어요',
        message: '나의 서재에 기록을 남겼습니다. 새 기록 7개가 쌓이면 분석을 요청할 수 있어요.',
      });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function confirmDeleteBook() {
    dialog({
      title: '서재에서 이 책을 삭제할까요?',
      message: `이 책과 연결된 독서 기록 ${records.length}개가 함께 삭제되며 복구할 수 없습니다. 누적 독서 취향과 추천도 초기화됩니다. 다른 책과 독후감은 남아 있으며 다시 분석할 수 있어요.`,
      confirm: '책과 기록 삭제',
      action: async () => {
        await mutate('delete-book', { id });
        router.replace('/(tabs)/library');
      },
    });
  }

  function confirmDeleteReflection(record: Reflection) {
    dialog({
      title: '이 기록을 삭제할까요?',
      message:
        '기록은 복구할 수 없습니다. 이 기록이 반영될 수 있는 누적 AI 취향과 추천도 초기화되며, 남은 기록은 다시 분석할 수 있습니다.',
      confirm: '기록 삭제',
      action: async () => {
        await mutate('delete-reflection', { id: record.id });
        if (editing === record.id) resetForm();
      },
    });
  }

  return (
    <WallpaperScreen>
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* 화면 상단 */}
        <View style={styles.header}>
          <Pressable
            style={styles.iconButton}
            accessibilityRole="button"
            accessibilityLabel="뒤로 가기"
            onPress={() =>
              router.canGoBack()
                ? router.back()
                : router.replace('/(tabs)/library')
            }
          >
            <Ionicons name="arrow-back-outline" size={21} color={COLOR.sage} />
          </Pressable>
          <Text style={styles.headerTitle}>도서 상세</Text>
          <Pressable
            style={styles.iconButton}
            accessibilityRole="button"
            accessibilityLabel="마이페이지"
            onPress={() => router.push('/(tabs)/profile')}
          >
            <Ionicons name="person-outline" size={21} color={COLOR.sage} />
          </Pressable>
        </View>

        {/* 책 정보 */}
        <View style={styles.bookCard}>
          <View style={styles.bookRow}>
            <Cover book={row.book} width={94} height={138} />
            <View style={styles.bookDetails}>
              <View style={styles.statusPill}>
                <Text style={styles.statusPillText}>
                  {statusLabels[row.status]}
                </Text>
              </View>
              <Text style={styles.bookTitle} numberOfLines={3}>
                {row.book.title}
              </Text>
              <Text style={styles.author} numberOfLines={2}>
                {row.book.author || '저자 정보 없음'}
              </Text>
              <Text style={styles.bookMeta} numberOfLines={2}>
                {[row.book.publisher, row.book.genre]
                  .filter((value) => value && value !== '미분류')
                  .join(' · ') || '도서 정보'}
              </Text>
            </View>
          </View>
          <View style={styles.separator} />
          <View style={styles.progressHeader}>
            <Text style={styles.sectionLabel}>독서 진행률</Text>
            <Text style={styles.progressValue}>
              {progress === null ? '전체 페이지 미입력' : `${progress}%`}
            </Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress ?? 0}%` as `${number}%` }]} />
          </View>
          <Text style={styles.progressCaption}>
            {row.current_page} / {totalPages ?? '?'}쪽 읽음
          </Text>
          {!!row.book.description && (
            <>
              <Text style={styles.sectionLabel}>책 소개</Text>
              <Text style={styles.bookDescription}>{row.book.description}</Text>
            </>
          )}
          <Pressable
            style={styles.deleteBookButton}
            onPress={confirmDeleteBook}
            disabled={busy}
            accessibilityRole="button"
          >
            <Ionicons name="trash-outline" size={16} color={COLOR.danger} />
            <Text style={styles.deleteBookText}>서재에서 이 책 삭제</Text>
          </Pressable>
        </View>

        {/* 독서 기록 작성 */}
        <View style={styles.sectionHeading}>
          <Ionicons name="create-outline" size={20} color={COLOR.sage} />
          <Text style={styles.sectionTitle}>
            {editing ? '독서 기록 수정' : '오늘의 독서 기록'}
          </Text>
        </View>
        <View style={styles.writeCard}>
          {!!editing && (
            <View style={styles.editBanner}>
              <Ionicons name="pencil-outline" size={17} color={COLOR.sage} />
              <Text style={styles.editBannerText}>
                분석 전 기록을 수정하고 있어요.
              </Text>
            </View>
          )}

          <Text style={styles.label}>독서 날짜</Text>
          <TextInput
            style={styles.input}
            value={day}
            onChangeText={setDay}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={COLOR.brown}
            maxLength={10}
            accessibilityLabel="독서 날짜"
          />

          <Text style={styles.label}>읽은 페이지</Text>
          <View style={styles.pageRow}>
            <View style={styles.pageField}>
              <Text style={styles.caption}>시작 페이지</Text>
              <TextInput
                style={styles.input}
                value={start}
                onChangeText={setStart}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={COLOR.brown}
                accessibilityLabel="시작 페이지"
              />
            </View>
            <View style={styles.pageField}>
              <Text style={styles.caption}>끝 페이지</Text>
              <TextInput
                style={styles.input}
                value={end}
                onChangeText={setEnd}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={COLOR.brown}
                accessibilityLabel="끝 페이지"
              />
            </View>
          </View>
          <Text style={styles.caption}>전체 페이지 · 모르면 비워 두세요</Text>
          <TextInput
            style={styles.input}
            value={total}
            onChangeText={setTotal}
            keyboardType="number-pad"
            placeholder="전체 페이지 수"
            placeholderTextColor={COLOR.brown}
            accessibilityLabel="전체 페이지"
          />

          <Text style={styles.label}>오늘의 별점</Text>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((value) => (
              <Pressable
                key={value}
                onPress={() => setRating(value)}
                accessibilityRole="button"
                accessibilityLabel={`별점 ${value}점`}
                accessibilityState={{ selected: rating === value }}
                style={styles.starButton}
              >
                <Ionicons
                  name={value <= rating ? 'star' : 'star-outline'}
                  size={29}
                  color={value <= rating ? COLOR.accent : COLOR.brown}
                />
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>독서 기록 작성 방식</Text>
          <RecordModeSelector mode={recordMode} onChange={setRecordMode} />
          {recordMode === 'qa' ? (
            <ReadingQA answers={qaAnswers} onChange={setQaAnswers} />
          ) : (
            <>
              <Text style={styles.label}>독서 기록</Text>
              <TextInput
                style={[styles.input, styles.bodyInput]}
                multiline
                value={body}
                onChangeText={setBody}
                maxLength={5000}
                placeholder="오늘 마음에 남은 장면은 무엇인가요? 느낀 점을 자유롭게 기록해 보세요."
                placeholderTextColor={COLOR.brown}
                textAlignVertical="top"
                accessibilityLabel="독서 기록"
              />
              <Text style={styles.characterCount}>
                {body.length.toLocaleString()} / 5,000자 · 최소 10자
              </Text>
            </>
          )}

          <Text style={styles.label}>책의 장르</Text>
          <View style={styles.genres}>
            {[...genres, '미분류'].map((value) => {
              const selected = genre === value;
              return (
                <Pressable
                  key={value}
                  onPress={() => setGenre(value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[styles.genreChip, selected && styles.genreSelected]}
                >
                  <Text style={[styles.genreText, selected && styles.genreTextSelected]}>
                    {value}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {!!error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={18} color={COLOR.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <Pressable
            style={[styles.primaryButton, busy && styles.disabled]}
            disabled={busy}
            onPress={() => void save()}
            accessibilityRole="button"
          >
            {busy ? (
              <ActivityIndicator color={COLOR.ink} />
            ) : (
              <Ionicons name="checkmark-outline" size={20} color={COLOR.ink} />
            )}
            <Text style={styles.primaryText}>
              {editing ? '수정 내용 저장' : '오늘의 독서 기록 저장'}
            </Text>
          </Pressable>

          {!!editing && (
            <Pressable style={styles.cancelButton} onPress={() => resetForm()}>
              <Text style={styles.cancelText}>수정 취소</Text>
            </Pressable>
          )}
        </View>

        {/* 기존 독서 기록 목록 */}
        <View style={styles.sectionHeading}>
          <Ionicons name="bookmarks-outline" size={20} color={COLOR.sage} />
          <Text style={styles.sectionTitle}>지난 독서 기록</Text>
          <Text style={styles.recordCount}>{records.length}개</Text>
        </View>
        {records.length === 0 && (
          <View style={styles.emptyCard}>
            <Ionicons name="journal-outline" size={31} color={COLOR.sage} />
            <Text style={styles.emptyTitle}>아직 작성한 기록이 없어요</Text>
            <Text style={styles.emptyDescription}>
              위에서 첫 번째 감상을 남겨 보세요.
            </Text>
          </View>
        )}
        {visible.map((record) => (
          <View key={record.id} style={styles.recordCard}>
            <View style={styles.recordHeader}>
              <Text style={styles.recordDate}>{record.day}</Text>
              <Text style={styles.recordPages}>
                {record.start_page}–{record.end_page}쪽 · {'★'.repeat(record.rating)}
              </Text>
            </View>
            <ReadingRecordBody body={record.body} />
            {!!record.analysis && (
              <View style={styles.analysisCard}>
                <View style={styles.analysisHeading}>
                  <Ionicons name="sparkles-outline" size={17} color={COLOR.sage} />
                  <Text style={styles.analysisTitle}>
                    AI 독후감 요약{record.analysis.demo ? ' · 데모 예시' : ''}
                  </Text>
                </View>
                <Text style={styles.analysisText}>{record.analysis.summary}</Text>
              </View>
            )}
            <View style={styles.recordBottom}>
              <View style={styles.analysisStatus}>
                <Ionicons
                  name={record.status === 'completed' ? 'checkmark-circle-outline' : 'time-outline'}
                  size={15}
                  color={COLOR.sage}
                />
                <Text style={styles.analysisStatusText}>
                  {ANALYSIS_LABELS[record.status]}
                </Text>
              </View>
              <View style={styles.recordActions}>
                {(record.status === 'pending' || record.status === 'failed') && (
                  <Pressable
                    style={styles.actionButton}
                    disabled={busy}
                    onPress={() => edit(record)}
                    accessibilityLabel="기록 수정"
                  >
                    <Ionicons name="pencil-outline" size={16} color={COLOR.sage} />
                    <Text style={styles.actionText}>수정</Text>
                  </Pressable>
                )}
                <Pressable
                  style={styles.actionButton}
                  disabled={busy}
                  onPress={() => confirmDeleteReflection(record)}
                  accessibilityLabel="기록 삭제"
                >
                  <Ionicons name="trash-outline" size={16} color={COLOR.danger} />
                  <Text style={styles.actionDeleteText}>삭제</Text>
                </Pressable>
              </View>
            </View>
          </View>
        ))}
        {nextCount > 0 && (
          <Button
            secondary
            title={`기록 ${nextCount}개 더보기`}
            onPress={() => setVisibleCount((count) => count + REFLECTIONS_PER_PAGE)}
          />
        )}

        <Pressable
          style={styles.analysisLink}
          onPress={() => router.push('/analysis')}
          accessibilityRole="button"
        >
          <Ionicons name="bar-chart-outline" size={20} color={COLOR.sage} />
          <Text style={styles.analysisLinkText}>독서 취향 분석 보기</Text>
          <Ionicons name="chevron-forward-outline" size={18} color={COLOR.sage} />
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
    </WallpaperScreen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  scroll: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 430,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 130,
    gap: 16,
  },
  missingPage: {
    flex: 1,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 15,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  headerTitle: { fontSize: 17, color: COLOR.ink, fontWeight: '700' },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 22,
    backgroundColor: COLOR.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookCard: {
    backgroundColor: COLOR.card,
    borderRadius: 20,
    padding: 17,
    borderWidth: 1,
    borderColor: COLOR.line,
    gap: 13,
  },
  bookRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  bookDetails: { flex: 1, gap: 9 },
  statusPill: {
    backgroundColor: COLOR.sageLight,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignSelf: 'flex-start',
  },
  statusPillText: { fontSize: 11, color: COLOR.sage, fontWeight: '700' },
  bookTitle: { fontSize: 19, color: COLOR.ink, fontWeight: '700', lineHeight: 26 },
  author: { fontSize: 13, color: COLOR.brown },
  bookMeta: { fontSize: 11, color: COLOR.brown, lineHeight: 18 },
  separator: { height: 1, backgroundColor: COLOR.line },
  progressHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionLabel: { color: COLOR.ink, fontSize: 13, fontWeight: '700' },
  progressValue: { color: COLOR.sage, fontSize: 12, fontWeight: '700' },
  progressTrack: { height: 7, borderRadius: 4, overflow: 'hidden', backgroundColor: COLOR.line },
  progressFill: { height: '100%', backgroundColor: COLOR.sage, borderRadius: 4 },
  progressCaption: { fontSize: 11, color: COLOR.brown },
  bookDescription: { fontSize: 12, lineHeight: 20, color: COLOR.brown },
  deleteBookButton: {
    minHeight: 38,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  deleteBookText: { fontSize: 12, color: COLOR.danger, fontWeight: '600' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 9 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: COLOR.ink, flexShrink: 1 },
  recordCount: { fontSize: 12, color: COLOR.brown, marginLeft: 'auto' },
  writeCard: {
    backgroundColor: COLOR.card,
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLOR.line,
    gap: 13,
  },
  editBanner: {
    backgroundColor: COLOR.sageLight,
    borderRadius: 10,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editBannerText: { color: COLOR.sage, fontSize: 12, flex: 1 },
  label: { fontSize: 13, fontWeight: '700', color: COLOR.ink },
  caption: { fontSize: 11, color: COLOR.brown },
  input: {
    minHeight: 47,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 13,
    color: COLOR.ink,
    backgroundColor: COLOR.paper,
    borderWidth: 1,
    borderColor: COLOR.line,
    borderRadius: 12,
  },
  pageRow: { flexDirection: 'row', gap: 11 },
  pageField: { flex: 1, gap: 8 },
  stars: { flexDirection: 'row', justifyContent: 'space-between' },
  starButton: { minWidth: 42, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  bodyInput: { minHeight: 152, textAlignVertical: 'top' },
  characterCount: { textAlign: 'right', color: COLOR.brown, fontSize: 11 },
  genres: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  genreChip: {
    borderRadius: 20,
    backgroundColor: COLOR.paper,
    borderWidth: 1,
    borderColor: COLOR.line,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  genreSelected: { backgroundColor: COLOR.sage, borderColor: COLOR.sage },
  genreText: { fontSize: 11, color: COLOR.brown },
  genreTextSelected: { color: COLOR.white, fontWeight: '700' },
  errorBox: {
    backgroundColor: '#F7E4DC',
    padding: 12,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errorText: { color: COLOR.danger, fontSize: 12, lineHeight: 18, flex: 1 },
  primaryButton: {
    minHeight: 48,
    width: '100%',
    borderRadius: 24,
    backgroundColor: COLOR.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  primaryText: { fontSize: 14, fontWeight: '700', color: COLOR.ink },
  disabled: { opacity: 0.55 },
  cancelButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: COLOR.sage, fontWeight: '700', fontSize: 13 },
  emptyCard: {
    backgroundColor: COLOR.card,
    borderRadius: 20,
    alignItems: 'center',
    padding: 24,
    gap: 10,
  },
  emptyTitle: { fontWeight: '700', color: COLOR.ink, fontSize: 16, textAlign: 'center' },
  emptyDescription: { color: COLOR.brown, fontSize: 12, lineHeight: 20, textAlign: 'center' },
  recordCard: {
    backgroundColor: COLOR.card,
    borderWidth: 1,
    borderColor: COLOR.line,
    borderRadius: 18,
    padding: 16,
    gap: 13,
  },
  recordHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  recordDate: { color: COLOR.ink, fontWeight: '700', fontSize: 13 },
  recordPages: { color: COLOR.brown, fontSize: 11 },
  recordBody: { fontSize: 13, lineHeight: 22, color: COLOR.brown },
  analysisCard: { padding: 13, borderRadius: 12, backgroundColor: COLOR.sageLight, gap: 9 },
  analysisHeading: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  analysisTitle: { color: COLOR.sage, fontWeight: '700', fontSize: 12 },
  analysisText: { color: COLOR.ink, fontSize: 12, lineHeight: 20 },
  recordBottom: {
    borderTopWidth: 1,
    borderTopColor: COLOR.line,
    paddingTop: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  analysisStatus: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  analysisStatusText: { color: COLOR.sage, fontSize: 11, fontWeight: '600' },
  recordActions: { flexDirection: 'row', gap: 9 },
  actionButton: { paddingVertical: 6, paddingHorizontal: 7, flexDirection: 'row', gap: 4, alignItems: 'center' },
  actionText: { color: COLOR.sage, fontSize: 12, fontWeight: '700' },
  actionDeleteText: { color: COLOR.danger, fontSize: 12, fontWeight: '700' },
  analysisLink: {
    backgroundColor: COLOR.sageLight,
    borderRadius: 15,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    marginTop: 4,
  },
  analysisLinkText: { flex: 1, fontSize: 13, color: COLOR.sage, fontWeight: '700' },
});
