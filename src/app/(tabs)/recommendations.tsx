
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ScrollableProfileTopBar } from '../../components/ProfileButton';
import { WallpaperScreen } from '../../components/WallpaperScreen';
import { recommendationReason } from '../../recommendation-copy';
import { useReadLoop } from '../../store';
import { Cover } from '../../ui';

const C = {
  paper: '#F5E9D8',
  card: '#FFF9F0',
  ink: '#493326',
  muted: '#89654C',
  sage: '#59634F',
  sageLight: '#E0E3D2',
  orange: '#D99560',
  border: '#E5D5C5',
  white: '#FFFFFF',
};

export default function RecommendationsScreen() {
  const { snapshot, mutate, busy, demo } = useReadLoop();
  const [expanded, setExpanded] = useState<string | null | undefined>(undefined);

  const recommendations = snapshot.recommendations ?? [];
  const library = snapshot.library ?? [];
  const genres = snapshot.profile.favorite_genres ?? [];

  const savedISBNs = new Set(
    library.map((item) => item.book.isbn)
  );

  const recommendationJob = snapshot.ai_jobs?.find((job) => job.kind === 'recommendation');
  const hasPendingJob = recommendationJob?.status === 'queued' || recommendationJob?.status === 'running';
  const recommendationError = recommendationJob?.status === 'failed' ? recommendationJob.error : null;

  async function requestRecommendations() {
    try {
      await mutate('recommend');
      if (demo) setExpanded(undefined);
    } catch (error) {
      Alert.alert(
        '추천 요청 실패',
        error instanceof Error
          ? error.message
          : '잠시 후 다시 시도해 주세요.'
      );
    }
  }

  async function addToLibrary(
    book: (typeof recommendations)[number]['book']
  ) {
    if (savedISBNs.has(book.isbn)) {
      Alert.alert('알림', '이미 서재에 담긴 도서예요.');
      return;
    }

    try {
      await mutate('add-book', { book });
      Alert.alert('완료', '도서를 내 서재에 담았어요.');
    } catch (error) {
      Alert.alert(
        '도서 추가 실패',
        error instanceof Error
          ? error.message
          : '잠시 후 다시 시도해 주세요.'
      );
    }
  }

  return (
    <WallpaperScreen>
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <ScrollableProfileTopBar />
      <View style={styles.intro}>
        <Text style={styles.title}>
          당신을 위한 도서 추천
        </Text>
        <Text style={styles.subtitle}>
          나의 독서 취향을 바탕으로 새로운 이야기를 만나보세요.
        </Text>
      </View>

      {/* 독서 취향 카드 */}
      <View style={styles.tasteCard}>
        <View style={styles.tasteHeader}>
          <Ionicons
            name="sparkles-outline"
            size={21}
            color={C.paper}
          />
          <Text style={styles.tasteTitle}>
            나의 독서 취향
          </Text>
        </View>

        <Text style={styles.tasteDescription}>
          {genres.length > 0
            ? '관심 있는 장르를 바탕으로 나에게 맞는 책을 찾아보세요.'
            : '독서 취향을 설정하고 나만의 추천을 받아보세요.'}
        </Text>

        {genres.length > 0 ? (
          <View style={styles.genreRow}>
            {genres.slice(0, 5).map((genre) => (
              <View key={genre} style={styles.genreChip}>
                <Text style={styles.genreText}>
                  {genre}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Pressable
            onPress={() => router.push('/onboarding')}
          >
            <Text style={styles.tasteLink}>
              독서 취향 설정하기 ›
            </Text>
          </Pressable>
        )}
      </View>

      {/* 추천 목록 제목 */}
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleRow}>
          <Ionicons
            name="book-outline"
            size={20}
            color={C.sage}
          />
          <Text style={styles.sectionTitle}>
            추천 도서
          </Text>
        </View>

        <Text style={styles.count}>
          {recommendations.length}권
        </Text>
      </View>

      {/* 추천 진행 중 */}
      {hasPendingJob && (
        <View style={styles.loadingCard}>
          <ActivityIndicator color={C.sage} />
          <Text style={styles.loadingText}>
            새로운 추천 도서를 준비하고 있어요.
          </Text>
        </View>
      )}

      {recommendationError && (
        <View style={styles.loadingCard}>
          <Ionicons name="information-circle-outline" size={21} color={C.sage} />
          <Text style={styles.loadingText} accessibilityRole="alert">{recommendationError}</Text>
        </View>
      )}

      {/* 추천 도서가 없을 때 */}
      {recommendations.length === 0 && !hasPendingJob && !recommendationError && (
        <View style={styles.emptyCard}>
          <Ionicons
            name="sparkles-outline"
            size={42}
            color={C.sage}
          />

          <Text style={styles.emptyTitle}>
            아직 추천 도서가 없어요
          </Text>

          <Text style={styles.emptyDescription}>
            독서 기록과 취향을 바탕으로
            {'\n'}새로운 책을 추천받아 보세요.
          </Text>
        </View>
      )}

      {/* 추천 도서 카드 */}
      {recommendations.map(({ book, reason }, index) => {
        const saved = savedISBNs.has(book.isbn);
        const isExpanded = expanded === undefined ? demo && index === 0 : expanded === book.isbn;

        return (
          <View
            key={`${book.isbn}-${index}`}
            style={styles.bookCard}
          >
            <View style={styles.bookRow}>
              <Cover
                book={book}
                width={77}
                height={110}
              />

              <View style={styles.bookInfo}>
                <View style={styles.recommendBadge}>
                  <Ionicons
                    name="sparkles"
                    size={13}
                    color={C.orange}
                  />
                  <Text style={styles.recommendLabel}>
                    AI 추천 도서
                  </Text>
                </View>

                <Text
                  style={styles.bookTitle}
                  numberOfLines={2}
                >
                  {book.title}
                </Text>

                <Text
                  style={styles.author}
                  numberOfLines={1}
                >
                  {book.author}
                </Text>

                <Pressable
                  style={styles.reasonToggle}
                  onPress={() =>
                    setExpanded(
                      isExpanded ? null : book.isbn
                    )
                  }
                  accessibilityRole="button"
                >
                  <Text style={styles.reasonToggleText}>
                    추천 이유 {isExpanded ? '접기' : '보기'}
                  </Text>

                  <Ionicons
                    name={
                      isExpanded
                        ? 'chevron-up-outline'
                        : 'chevron-down-outline'
                    }
                    size={15}
                    color={C.sage}
                  />
                </Pressable>
              </View>
            </View>

            {isExpanded && (
              <View style={styles.reasonBox}>
                <Text style={styles.reasonTitle}>
                  이 책을 추천하는 이유
                </Text>

                <Text style={styles.reasonText}>
                  {recommendationReason(reason) ||
                    '추천 이유를 준비하고 있어요.'}
                </Text>
              </View>
            )}

            <Pressable
              style={[
                styles.saveButton,
                saved && styles.savedButton,
              ]}
              disabled={saved || busy}
              onPress={() => addToLibrary(book)}
              accessibilityRole="button"
              accessibilityState={{
                disabled: saved || busy,
              }}
            >
              <Ionicons
                name={
                  saved
                    ? 'checkmark-circle-outline'
                    : 'add-circle-outline'
                }
                size={18}
                color={C.sage}
              />

              <Text style={styles.saveButtonText}>
                {saved ? '서재에 담긴 도서' : '서재에 담기'}
              </Text>
            </Pressable>
          </View>
        );
      })}

      {/* 새 추천 요청 */}
      <Pressable
        style={[
          styles.refreshButton,
          (busy || hasPendingJob) && styles.disabledButton,
        ]}
        onPress={requestRecommendations}
        disabled={busy || hasPendingJob}
        accessibilityRole="button"
      >
        {busy || hasPendingJob ? (
          <ActivityIndicator color={C.ink} />
        ) : (
          <Ionicons
            name="refresh-outline"
            size={19}
            color={C.ink}
          />
        )}

        <Text style={styles.refreshText}>
          {busy || hasPendingJob
            ? '추천 준비 중'
            : '새로운 도서 추천받기'}
        </Text>
      </Pressable>

      <Text style={styles.footerText}>
        추천 결과는 독서 기록과 취향 정보에 따라 달라질 수 있어요.
      </Text>
    </ScrollView>
    </WallpaperScreen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  content: {
    width: '100%',
    maxWidth: 430,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 130,
    gap: 16,
  },
  intro: {
    gap: 9,
    marginBottom: 3,
  },
  title: {
    fontSize: 25,
    fontWeight: '700',
    color: C.ink,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 21,
    color: C.muted,
  },
  tasteCard: {
    backgroundColor: C.sage,
    borderRadius: 20,
    padding: 20,
    gap: 14,
  },
  tasteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  tasteTitle: {
    color: C.paper,
    fontSize: 17,
    fontWeight: '700',
  },
  tasteDescription: {
    color: C.card,
    fontSize: 13,
    lineHeight: 21,
  },
  genreRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  genreChip: {
    backgroundColor: '#78816C',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  genreText: {
    color: C.card,
    fontSize: 11,
    fontWeight: '600',
  },
  tasteLink: {
    color: C.card,
    fontSize: 13,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: C.ink,
  },
  count: {
    fontSize: 12,
    color: C.muted,
  },
  bookCard: {
    backgroundColor: C.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.border,
    padding: 16,
    gap: 15,
  },
  bookRow: {
    flexDirection: 'row',
    gap: 15,
  },
  bookInfo: {
    flex: 1,
    minWidth: 0,
    gap: 8,
    justifyContent: 'center',
  },
  recommendBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  recommendLabel: {
    fontSize: 11,
    color: C.muted,
    fontWeight: '600',
  },
  bookTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: C.ink,
    lineHeight: 23,
  },
  author: {
    fontSize: 12,
    color: C.muted,
  },
  reasonToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingVertical: 5,
  },
  reasonToggleText: {
    fontSize: 12,
    color: C.sage,
    fontWeight: '700',
  },
  reasonBox: {
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 13,
    gap: 8,
  },
  reasonTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: C.sage,
  },
  reasonText: {
    fontSize: 13,
    lineHeight: 21,
    color: C.muted,
  },
  saveButton: {
    minHeight: 42,
    backgroundColor: C.sageLight,
    borderRadius: 22,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
  },
  savedButton: {
    opacity: 0.65,
  },
  saveButtonText: {
    color: C.sage,
    fontSize: 13,
    fontWeight: '700',
  },
  refreshButton: {
    minHeight: 50,
    backgroundColor: C.orange,
    borderRadius: 25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    marginTop: 8,
  },
  disabledButton: {
    opacity: 0.6,
  },
  refreshText: {
    color: C.ink,
    fontSize: 14,
    fontWeight: '700',
  },
  loadingCard: {
    backgroundColor: C.card,
    borderRadius: 16,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: C.muted,
    fontSize: 13,
    flex: 1,
  },
  emptyCard: {
    backgroundColor: C.card,
    borderRadius: 20,
    padding: 30,
    alignItems: 'center',
    gap: 14,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: C.ink,
  },
  emptyDescription: {
    fontSize: 13,
    color: C.muted,
    textAlign: 'center',
    lineHeight: 21,
  },
  footerText: {
    color: C.muted,
    fontSize: 11,
    lineHeight: 18,
    textAlign: 'center',
  },
});
