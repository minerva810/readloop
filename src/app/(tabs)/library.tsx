import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ScrollableProfileTopBar } from '../../components/ProfileButton';
import { WallpaperScreen } from '../../components/WallpaperScreen';
import { useReadLoop } from '../../store';
import { Cover } from '../../ui';

const C = {
  background: '#F5E9D8',
  card: '#FFF9F0',
  ink: '#493326',
  brown: '#89654C',
  orange: '#D99560',
  sage: '#59634F',
  lime: '#B2B995',
  sageLight: '#E0E3D2',
  border: '#E5D5C5',
};

const FILTERS = [
  { key: 'all', label: '전체' },
  { key: 'reading', label: '읽는 중' },
  { key: 'completed', label: '완독' },
  { key: 'want', label: '읽고 싶은' },
] as const;

type Filter = (typeof FILTERS)[number]['key'];

const STATUS_LABELS = {
  reading: '읽는 중',
  completed: '완독',
  want: '읽고 싶은',
};

export default function LibraryScreen() {
  const { snapshot } = useReadLoop();

  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');

  const books = snapshot.library;

  const readingCount = books.filter(
    (item) => item.status === 'reading'
  ).length;

  const completedCount = books.filter(
    (item) => item.status === 'completed'
  ).length;

  const visibleBooks = books.filter((item) => {
    const matchesFilter =
      filter === 'all' || item.status === filter;

    const keyword = query.trim().toLowerCase();

    const matchesSearch =
      `${item.book.title} ${item.book.author}`
        .toLowerCase()
        .includes(keyword);

    return matchesFilter && matchesSearch;
  });

  return (
    <WallpaperScreen>
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <ScrollableProfileTopBar />
      {/* 페이지 소개 */}
      <View style={styles.intro}>
        <Text style={styles.title}>나의 서재</Text>
        <Text style={styles.subtitle}>
          나의 취향이 차곡차곡 쌓이는 공간
        </Text>
      </View>

      {/* 독서 통계 */}
      <View style={styles.statsCard}>
        {[
          { value: books.length, label: '전체 도서' },
          { value: readingCount, label: '읽는 중' },
          { value: completedCount, label: '완독 도서' },
        ].map((item, index) => (
          <View
            key={item.label}
            style={[
              styles.statItem,
              index !== 2 && styles.statDivider,
            ]}
          >
            <Text style={styles.statNumber}>
              {item.value}
              <Text style={styles.statUnit}>권</Text>
            </Text>
            <Text style={styles.statLabel}>
              {item.label}
            </Text>
          </View>
        ))}
      </View>

      {/* 새로운 도서 추가 */}
      <Pressable
        style={styles.addButton}
        onPress={() => router.push('/search')}
        accessibilityRole="button"
        accessibilityLabel="새로운 도서 추가"
      >
        <Ionicons
          name="add-outline"
          size={22}
          color={C.ink}
        />
        <Text style={styles.addButtonText}>
          새로운 도서 추가
        </Text>
      </Pressable>

      {/* 서재 내 검색 */}
      <View style={styles.searchBox}>
        <Ionicons
          name="search-outline"
          size={20}
          color={C.brown}
        />

        <TextInput
          style={styles.searchInput}
          placeholder="내 서재에서 책 검색"
          placeholderTextColor={C.brown}
          value={query}
          onChangeText={setQuery}
        />

        {query.length > 0 && (
          <Pressable onPress={() => setQuery('')}>
            <Ionicons
              name="close-circle-outline"
              size={19}
              color={C.brown}
            />
          </Pressable>
        )}
      </View>

      {/* 독서 상태 필터 */}
      <View style={styles.filterRow}>
        {FILTERS.map((item) => {
          const selected = filter === item.key;

          return (
            <Pressable
              key={item.key}
              onPress={() => setFilter(item.key)}
              style={[
                styles.filterButton,
                selected && styles.selectedFilter,
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected }}
            >
              <Text
                style={[
                  styles.filterText,
                  selected && styles.selectedFilterText,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>
          나의 책
        </Text>
        <Text style={styles.bookCount}>
          {visibleBooks.length}권
        </Text>
      </View>

      {/* 도서 목록 */}
      {visibleBooks.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons
            name="library-outline"
            size={42}
            color={C.sage}
          />

          <Text style={styles.emptyTitle}>
            {books.length === 0
              ? '아직 서재가 비어 있어요'
              : '해당하는 도서가 없어요'}
          </Text>

          <Text style={styles.emptyText}>
            {books.length === 0
              ? '마음에 드는 책을 서재에 담아보세요.'
              : '검색어나 필터를 변경해 보세요.'}
          </Text>

          <Pressable
            style={styles.emptyButton}
            onPress={() => {
              if (books.length === 0) {
                router.push('/search');
              } else {
                setFilter('all');
                setQuery('');
              }
            }}
          >
            <Text style={styles.emptyButtonText}>
              {books.length === 0
                ? '도서 검색하기'
                : '전체 도서 보기'}
            </Text>
          </Pressable>
        </View>
      ) : (
        visibleBooks.map((item) => {
          const book = item.book;

          const totalPages =
            item.total_pages ?? book.pages ?? 0;

          const currentPage = item.current_page ?? 0;

          const progress =
            item.status === 'completed'
              ? 100
              : totalPages > 0
                ? Math.min(
                    100,
                    Math.max(
                      0,
                      Math.round(
                        (currentPage / totalPages) * 100
                      )
                    )
                  )
                : null;

          return (
            <Pressable
              key={item.id}
              style={styles.bookCard}
              accessibilityRole="button"
              accessibilityLabel={`${book.title} 상세 보기`}
              onPress={() =>
                router.push({
                  pathname: '/book/[id]',
                  params: { id: item.id },
                })
              }
            >
              <View style={styles.coverContainer}>
                <Cover
                  book={book}
                  width={76}
                  height={110}
                />
              </View>

              <View style={styles.bookInfo}>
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

                <View style={styles.statusRow}>
                  <View style={styles.statusChip}>
                    <Text style={styles.statusText}>
                      {STATUS_LABELS[item.status]}
                    </Text>
                  </View>

                  {progress !== null && (
                    <Text style={styles.progressText}>
                      {progress}%
                    </Text>
                  )}
                </View>

                {progress !== null && (
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${progress}%` },
                      ]}
                    />
                  </View>
                )}

                <Text style={styles.pageText}>
                  {totalPages > 0
                    ? `${currentPage} / ${totalPages}p`
                    : `${currentPage}p 기록`}
                </Text>
              </View>

              <Ionicons
                name="chevron-forward"
                size={18}
                color={C.brown}
              />
            </Pressable>
          );
        })
      )}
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
    marginBottom: 3,
  },

  title: {
    fontSize: 25,
    fontWeight: '700',
    color: C.ink,
    marginBottom: 9,
  },

  subtitle: {
    color: C.brown,
    fontSize: 13,
    lineHeight: 20,
  },

  statsCard: {
    flexDirection: 'row',
    backgroundColor: C.card,
    borderRadius: 20,
    paddingVertical: 22,
    paddingHorizontal: 6,
  },

  statItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },

  statDivider: {
    borderRightWidth: 1,
    borderRightColor: C.border,
  },

  statNumber: {
    fontSize: 26,
    fontWeight: '700',
    color: C.ink,
  },

  statUnit: {
    fontSize: 12,
    color: C.brown,
    fontWeight: '500',
  },

  statLabel: {
    color: C.brown,
    fontSize: 12,
  },

  addButton: {
    backgroundColor: C.orange,
    borderRadius: 25,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },

  addButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: C.ink,
  },

  searchBox: {
    backgroundColor: C.card,
    borderRadius: 15,
    borderColor: C.border,
    borderWidth: 1,
    minHeight: 48,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 10,
    fontSize: 14,
    color: C.ink,
  },

  filterRow: {
    flexDirection: 'row',
    gap: 6,
  },

  filterButton: {
    flex: 1,
    minHeight: 36,
    borderRadius: 20,
    backgroundColor: C.card,
    alignItems: 'center',
    justifyContent: 'center',
  },

  selectedFilter: {
    backgroundColor: C.sage,
  },

  filterText: {
    color: C.brown,
    fontSize: 12,
    fontWeight: '500',
  },

  selectedFilterText: {
    color: C.card,
    fontWeight: '700',
  },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 5,
  },

  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: C.ink,
  },

  bookCount: {
    fontSize: 12,
    color: C.brown,
  },

  bookCard: {
    backgroundColor: C.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.border,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },

  coverContainer: {
    borderRadius: 6,
    overflow: 'hidden',
  },

  bookInfo: {
    flex: 1,
    minWidth: 0,
    gap: 8,
  },

  bookTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: C.ink,
    lineHeight: 22,
  },

  author: {
    fontSize: 12,
    color: C.brown,
  },

  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  statusChip: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: C.sageLight,
  },

  statusText: {
    fontSize: 11,
    fontWeight: '600',
    color: C.sage,
  },

  progressText: {
    fontSize: 11,
    color: C.sage,
    fontWeight: '600',
  },

  progressTrack: {
    height: 5,
    borderRadius: 5,
    backgroundColor: C.border,
    overflow: 'hidden',
  },

  progressFill: {
    height: '100%',
    borderRadius: 5,
    backgroundColor: C.lime,
  },

  pageText: {
    color: C.brown,
    fontSize: 11,
  },

  emptyCard: {
    alignItems: 'center',
    backgroundColor: C.card,
    borderRadius: 20,
    padding: 30,
    gap: 14,
  },

  emptyTitle: {
    color: C.ink,
    fontSize: 17,
    fontWeight: '700',
  },

  emptyText: {
    fontSize: 13,
    color: C.brown,
    textAlign: 'center',
    lineHeight: 20,
  },

  emptyButton: {
    backgroundColor: C.background,
    borderRadius: 20,
    paddingHorizontal: 22,
    paddingVertical: 12,
  },

  emptyButtonText: {
    color: C.ink,
    fontSize: 13,
    fontWeight: '600',
  },
});
