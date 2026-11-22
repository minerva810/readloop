
import { Ionicons } from '@expo/vector-icons';
import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  groupSearchBooks,
  type BookSearchGroup,
} from '../book-search';
import type { Book } from '../domain';
import { useReadLoop } from '../store';
import { Cover } from '../ui';
import { WallpaperScreen } from '../components/WallpaperScreen';

const COLOR = {
  background: '#F5E9D8',
  card: '#FFF9F0',
  ink: '#493326',
  brown: '#89654C',
  sage: '#59634F',
  sageLight: '#E0E3D2',
  orange: '#D99560',
  border: '#E5D5C5',
  white: '#FFFFFF',
};

// 같은 제목·저자의 다른 판본도 선택할 수 있는 검색 카드
function ResultCard({
  group,
  onSelect,
}: {
  group: BookSearchGroup;
  onSelect: (book: Book) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  const book = group.books[0];
  const multiple = group.books.length > 1;

  return (
    <View style={styles.resultCard}>
      <Pressable
        style={styles.resultRow}
        accessibilityRole="button"
        onPress={() => {
          if (multiple) {
            setExpanded(!expanded);
          } else {
            onSelect(book);
          }
        }}
      >
        <Cover book={book} width={72} height={104} />

        <View style={styles.resultInfo}>
          <Text style={styles.bookTitle} numberOfLines={2}>
            {book.title}
          </Text>

          <Text style={styles.author} numberOfLines={1}>
            {book.author || '저자 정보 없음'}
          </Text>

          <Text style={styles.publisher} numberOfLines={1}>
            {book.publisher || '출판사 정보 없음'}
          </Text>

          {multiple ? (
            <View style={styles.editionRow}>
              <Text style={styles.editionText}>
                판본 {group.books.length}개 · {expanded ? '접기' : '선택하기'}
              </Text>
              <Ionicons
                name={
                  expanded
                    ? 'chevron-up-outline'
                    : 'chevron-down-outline'
                }
                size={16}
                color={COLOR.sage}
              />
            </View>
          ) : (
            <View style={styles.detailLink}>
              <Text style={styles.detailLinkText}>
                도서 정보 보기
              </Text>
              <Ionicons
                name="chevron-forward-outline"
                size={16}
                color={COLOR.sage}
              />
            </View>
          )}
        </View>
      </Pressable>

      {multiple && expanded && (
        <View style={styles.editionList}>
          <Text style={styles.editionHelp}>
            출판사와 ISBN을 확인해 원하는 판본을 선택해 주세요.
          </Text>

          {group.books.map((edition) => (
            <Pressable
              key={edition.isbn}
              style={styles.editionItem}
              accessibilityRole="button"
              onPress={() => onSelect(edition)}
            >
              <Cover
                book={edition}
                width={42}
                height={62}
              />

              <View style={{ flex: 1, gap: 5 }}>
                <Text
                  style={styles.editionPublisher}
                  numberOfLines={2}
                >
                  {edition.publisher || '출판사 정보 없음'}
                  {edition.published
                    ? ` · ${edition.published.slice(0, 4)}`
                    : ''}
                </Text>

                <Text style={styles.isbn}>
                  ISBN {edition.isbn}
                </Text>
              </View>

              <Ionicons
                name="chevron-forward-outline"
                size={18}
                color={COLOR.brown}
              />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

export default function SearchScreen() {
  const { search, mutate, busy, snapshot } = useReadLoop();

  const [query, setQuery] = useState('');
  const [books, setBooks] = useState<Book[]>([]);
  const [selected, setSelected] = useState<Book | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [manualOpen, setManualOpen] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualAuthor, setManualAuthor] = useState('');
  const [manualError, setManualError] = useState('');

  // 기존 350ms 자동 검색 유지
  useEffect(() => {
    let active = true;

    setSelected(null);
    setError('');
    setBooks([]);

    if (!query.trim()) {
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setLoading(true);

    const timer = setTimeout(async () => {
      try {
        const rows = await search(query.trim());

        if (active) {
          setBooks(rows);
        }
      } catch (e) {
        if (active) {
          setError(
            e instanceof Error
              ? e.message
              : '도서를 검색하지 못했어요.'
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }, 350);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  const existing =
    selected &&
    snapshot.library.find(
      (item) => item.book.isbn === selected.isbn
    );

  const groups = groupSearchBooks(books);

  async function saveSelectedBook() {
    if (!selected || busy) return;

    setError('');

    try {
      const row =
        existing ||
        (await mutate('add-book', { book: selected }));

      router.push({
        pathname: '/book/[id]',
        params: { id: row.id },
      });
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : '서재에 추가하지 못했어요.'
      );
    }
  }

  async function saveManualBook() {
    const title = manualTitle.trim();
    const author = manualAuthor.trim();

    if (!title || !author || busy) return;

    setManualError('');

    try {
      const row = await mutate('add-manual-book', {
        book: { title, author },
      });

      router.push({
        pathname: '/book/[id]',
        params: { id: row.id },
      });
    } catch (e) {
      setManualError(
        e instanceof Error
          ? e.message
          : '도서를 직접 등록하지 못했어요.'
      );
    }
  }

  const manualDisabled =
    busy || !manualTitle.trim() || !manualAuthor.trim();

  return (
    <>
      {/* 기존 Stack 헤더와 중복되지 않도록 숨김 */}
      <Stack.Screen options={{ headerShown: false }} />

      <WallpaperScreen>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* 상단 네비게이션 */}
        <View style={styles.header}>
          <Pressable
            style={styles.iconButton}
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace('/(tabs)/library');
              }
            }}
            accessibilityLabel="뒤로 가기"
          >
            <Ionicons
              name="arrow-back-outline"
              size={21}
              color={COLOR.sage}
            />
          </Pressable>

          <Text style={styles.headerTitle}>ReadLoop</Text>

          <Pressable
            style={styles.iconButton}
            onPress={() =>
              router.push('/(tabs)/profile')
            }
            accessibilityLabel="마이페이지"
          >
            <Ionicons
              name="person-outline"
              size={21}
              color={COLOR.sage}
            />
          </Pressable>
        </View>

        {/* 페이지 소개 */}
        <View style={styles.intro}>
          <Text style={styles.title}>책 검색</Text>
          <Text style={styles.subtitle}>
            다음 이야기는 어떤 책일까요?
          </Text>
        </View>

        {/* 검색창 */}
        <View style={styles.searchBox}>
          <Ionicons
            name="search-outline"
            size={21}
            color={COLOR.brown}
          />

          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="책 제목, 저자 또는 ISBN 검색"
            placeholderTextColor={COLOR.brown}
            maxLength={100}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="도서 검색"
          />

          {!!query && (
            <Pressable
              onPress={() => setQuery('')}
              accessibilityLabel="검색어 지우기"
            >
              <Ionicons
                name="close-circle-outline"
                size={20}
                color={COLOR.brown}
              />
            </Pressable>
          )}
        </View>

        <Text style={styles.searchHint}>
          검색어를 입력하면 자동으로 도서를 찾아드려요.
        </Text>

        {/* 오류 안내 */}
        {!!error && (
          <View style={styles.errorBox}>
            <Ionicons
              name="alert-circle-outline"
              size={18}
              color="#A44B35"
            />
            <Text style={styles.errorText}>
              {error}
            </Text>
          </View>
        )}

        {/* 선택한 도서의 상세 정보 */}
        {selected ? (
          <View style={styles.selectedCard}>
            <Pressable
              style={styles.backToResults}
              onPress={() => {
                setSelected(null);
                setError('');
              }}
            >
              <Ionicons
                name="arrow-back-outline"
                size={17}
                color={COLOR.sage}
              />
              <Text style={styles.backToResultsText}>
                검색 목록으로 돌아가기
              </Text>
            </Pressable>

            <View style={styles.selectedBookRow}>
              <Cover
                book={selected}
                width={100}
                height={145}
              />

              <View style={styles.selectedBookInfo}>
                <Text style={styles.selectedBookTitle}>
                  {selected.title}
                </Text>

                <Text style={styles.author}>
                  {selected.author || '저자 정보 없음'}
                </Text>

                <Text style={styles.publisher}>
                  {selected.publisher ||
                    '출판사 정보 없음'}
                </Text>

                {!!selected.genre && (
                  <View style={styles.genreChip}>
                    <Text style={styles.genreText}>
                      {selected.genre}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            <View style={styles.separator} />

            <Text style={styles.infoSectionTitle}>
              도서 정보
            </Text>

            <Text style={styles.metaText}>
              ISBN · {selected.isbn}
            </Text>

            {!!selected.published && (
              <Text style={styles.metaText}>
                출간일 · {selected.published}
              </Text>
            )}

            {selected.pages != null && (
              <Text style={styles.metaText}>
                전체 페이지 · {selected.pages}쪽
              </Text>
            )}

            <Text style={styles.infoSectionTitle}>
              책 소개
            </Text>

            <Text style={styles.description}>
              {selected.description ||
                '제공된 책 소개가 없습니다.'}
            </Text>

            <Pressable
              style={[
                styles.primaryButton,
                busy && styles.disabledButton,
              ]}
              disabled={busy}
              onPress={() => void saveSelectedBook()}
            >
              {busy ? (
                <ActivityIndicator color={COLOR.ink} />
              ) : (
                <Ionicons
                  name={
                    existing
                      ? 'library-outline'
                      : 'add-circle-outline'
                  }
                  size={20}
                  color={COLOR.ink}
                />
              )}

              <Text style={styles.primaryButtonText}>
                {existing
                  ? '내 서재에서 보기'
                  : '이 책을 서재에 추가'}
              </Text>
            </Pressable>
          </View>
        ) : (
          <>
            {/* 검색 결과 */}
            {loading ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator
                  size="large"
                  color={COLOR.sage}
                />
                <Text style={styles.emptyDescription}>
                  도서를 검색하고 있어요.
                </Text>
              </View>
            ) : groups.length > 0 ? (
              <View style={styles.resultsSection}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>
                    검색 결과
                  </Text>
                  <Text style={styles.resultCount}>
                    {groups.length}개 목록 · {books.length}개 도서
                  </Text>
                </View>

                {groups.map((group) => (
                  <ResultCard
                    key={group.key}
                    group={group}
                    onSelect={(book) => {
                      setError('');
                      setSelected(book);
                    }}
                  />
                ))}
              </View>
            ) : !error ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIcon}>
                  <Ionicons
                    name={
                      query.trim()
                        ? 'search-outline'
                        : 'book-outline'
                    }
                    size={34}
                    color={COLOR.sage}
                  />
                </View>

                <Text style={styles.emptyTitle}>
                  {query.trim()
                    ? '검색 결과가 없어요'
                    : '마음에 둔 책을 찾아보세요'}
                </Text>

                <Text style={styles.emptyDescription}>
                  {query.trim()
                    ? '검색어를 변경하거나 아래에서 직접 등록해 보세요.'
                    : '제목, 저자 또는 ISBN으로 원하는 책을 검색해 보세요.'}
                </Text>
              </View>
            ) : null}
          </>
        )}

        {/* 직접 등록: 기존 기능 유지 */}
        <View style={styles.manualSection}>
          <Text style={styles.sectionTitle}>
            찾는 책이 없나요?
          </Text>

          <Text style={styles.manualDescription}>
            검색되지 않는 도서는 직접 등록할 수 있어요.
          </Text>

          <Pressable
            style={styles.manualToggle}
            onPress={() => {
              setManualOpen(!manualOpen);
              setManualError('');
            }}
          >
            <View style={styles.manualToggleLeft}>
              <Ionicons
                name="create-outline"
                size={21}
                color={COLOR.sage}
              />
              <Text style={styles.manualToggleText}>
                책 제목·저자로 직접 등록
              </Text>
            </View>

            <Ionicons
              name={
                manualOpen
                  ? 'chevron-up-outline'
                  : 'chevron-down-outline'
              }
              size={18}
              color={COLOR.sage}
            />
          </Pressable>

          {manualOpen && (
            <View style={styles.manualForm}>
              <Text style={styles.formLabel}>
                책 제목
              </Text>

              <TextInput
                style={styles.formInput}
                placeholder="책 제목을 입력해 주세요"
                placeholderTextColor={COLOR.brown}
                value={manualTitle}
                onChangeText={setManualTitle}
                maxLength={300}
              />

              <Text style={styles.formLabel}>
                저자
              </Text>

              <TextInput
                style={styles.formInput}
                placeholder="저자 이름을 입력해 주세요"
                placeholderTextColor={COLOR.brown}
                value={manualAuthor}
                onChangeText={setManualAuthor}
                maxLength={300}
              />

              {!!manualError && (
                <Text style={styles.errorText}>
                  {manualError}
                </Text>
              )}

              <Pressable
                style={[
                  styles.primaryButton,
                  manualDisabled && styles.disabledButton,
                ]}
                disabled={manualDisabled}
                onPress={() => void saveManualBook()}
              >
                {busy ? (
                  <ActivityIndicator color={COLOR.ink} />
                ) : (
                  <Ionicons
                    name="checkmark-outline"
                    size={19}
                    color={COLOR.ink}
                  />
                )}

                <Text style={styles.primaryButtonText}>
                  내 서재에 저장
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </ScrollView>
      </WallpaperScreen>
    </>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 22,
    backgroundColor: COLOR.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLOR.brown,
  },
  intro: {
    gap: 8,
  },
  title: {
    color: COLOR.ink,
    fontSize: 25,
    fontWeight: '700',
  },
  subtitle: {
    color: COLOR.brown,
    fontSize: 13,
    lineHeight: 21,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLOR.card,
    borderWidth: 1,
    borderColor: COLOR.border,
    borderRadius: 16,
    minHeight: 54,
    paddingHorizontal: 15,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    color: COLOR.ink,
    paddingVertical: 12,
  },
  searchHint: {
    fontSize: 11,
    color: COLOR.brown,
    marginTop: -7,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: COLOR.ink,
    fontSize: 17,
    fontWeight: '700',
  },
  resultCount: {
    color: COLOR.brown,
    fontSize: 11,
  },
  resultsSection: {
    gap: 12,
  },
  resultCard: {
    backgroundColor: COLOR.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLOR.border,
    overflow: 'hidden',
  },
  resultRow: {
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  resultInfo: {
    flex: 1,
    minWidth: 0,
    gap: 8,
  },
  bookTitle: {
    color: COLOR.ink,
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
  },
  author: {
    color: COLOR.brown,
    fontSize: 12,
    lineHeight: 18,
  },
  publisher: {
    color: COLOR.brown,
    fontSize: 11,
    lineHeight: 17,
  },
  detailLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 2,
  },
  detailLinkText: {
    color: COLOR.sage,
    fontSize: 12,
    fontWeight: '700',
  },
  editionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  editionText: {
    color: COLOR.sage,
    fontSize: 12,
    fontWeight: '700',
  },
  editionList: {
    borderTopWidth: 1,
    borderTopColor: COLOR.border,
    padding: 13,
    gap: 10,
  },
  editionHelp: {
    color: COLOR.brown,
    fontSize: 11,
    lineHeight: 18,
  },
  editionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLOR.background,
  },
  editionPublisher: {
    color: COLOR.ink,
    fontSize: 12,
    fontWeight: '600',
  },
  isbn: {
    color: COLOR.brown,
    fontSize: 11,
  },
  selectedCard: {
    backgroundColor: COLOR.card,
    borderRadius: 20,
    padding: 18,
    gap: 16,
    borderWidth: 1,
    borderColor: COLOR.border,
  },
  backToResults: {
    flexDirection: 'row',
    gap: 7,
    alignItems: 'center',
    alignSelf: 'flex-start',
    minHeight: 35,
  },
  backToResultsText: {
    color: COLOR.sage,
    fontSize: 12,
    fontWeight: '700',
  },
  selectedBookRow: {
    flexDirection: 'row',
    gap: 16,
  },
  selectedBookInfo: {
    flex: 1,
    gap: 10,
    justifyContent: 'center',
  },
  selectedBookTitle: {
    color: COLOR.ink,
    fontSize: 19,
    fontWeight: '700',
    lineHeight: 27,
  },
  genreChip: {
    backgroundColor: COLOR.sageLight,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignSelf: 'flex-start',
  },
  genreText: {
    color: COLOR.sage,
    fontSize: 11,
    fontWeight: '600',
  },
  separator: {
    height: 1,
    backgroundColor: COLOR.border,
  },
  infoSectionTitle: {
    color: COLOR.ink,
    fontSize: 15,
    fontWeight: '700',
  },
  metaText: {
    color: COLOR.brown,
    fontSize: 12,
    lineHeight: 20,
  },
  description: {
    color: COLOR.brown,
    fontSize: 13,
    lineHeight: 22,
  },
  primaryButton: {
    backgroundColor: COLOR.orange,
    borderRadius: 25,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  primaryButtonText: {
    color: COLOR.ink,
    fontSize: 14,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.5,
  },
  loadingBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 55,
    gap: 17,
  },
  emptyCard: {
    backgroundColor: COLOR.card,
    borderRadius: 20,
    padding: 30,
    alignItems: 'center',
    gap: 15,
  },
  emptyIcon: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: COLOR.sageLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    color: COLOR.ink,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyDescription: {
    color: COLOR.brown,
    fontSize: 12,
    lineHeight: 21,
    textAlign: 'center',
  },
  manualSection: {
    gap: 12,
    marginTop: 5,
  },
  manualDescription: {
    color: COLOR.brown,
    fontSize: 12,
    lineHeight: 20,
  },
  manualToggle: {
    backgroundColor: COLOR.sageLight,
    borderRadius: 16,
    minHeight: 55,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  manualToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  manualToggleText: {
    color: COLOR.sage,
    fontSize: 13,
    fontWeight: '700',
  },
  manualForm: {
    backgroundColor: COLOR.card,
    borderWidth: 1,
    borderColor: COLOR.border,
    borderRadius: 18,
    padding: 17,
    gap: 12,
  },
  formLabel: {
    color: COLOR.ink,
    fontSize: 13,
    fontWeight: '600',
  },
  formInput: {
    borderWidth: 1,
    borderColor: COLOR.border,
    borderRadius: 12,
    backgroundColor: COLOR.background,
    paddingHorizontal: 13,
    paddingVertical: 12,
    minHeight: 47,
    color: COLOR.ink,
    fontSize: 13,
  },
  errorBox: {
    backgroundColor: '#F8E5DD',
    borderRadius: 12,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  errorText: {
    color: '#A44B35',
    fontSize: 12,
    lineHeight: 19,
    flexShrink: 1,
  },
});
