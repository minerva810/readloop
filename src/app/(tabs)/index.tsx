import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLibrary } from '../../context/LibraryContext';

import { useReadLoop } from '../../store';
import { Button, Cover } from '../../ui';
import { recommendationReason } from '../../recommendation-copy';
export default function HomeScreen() {
  const { snapshot } = useReadLoop();
  const ready = snapshot.reflections.filter((r) => ['pending', 'failed'].includes(r.status)).length;
  const { books } = useLibrary();
  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* HEADER */}
        <View style={styles.header}>
          <Text style={styles.logo}>ReadLoop</Text>

          <View style={styles.headerActions}>
            <Pressable
              style={styles.headerIconButton}
              onPress={() => router.push('/search')}
              accessibilityLabel="검색"
            >
              <Ionicons name="search-outline" size={20} color="#E9E1D5" />
            </Pressable>

            <Pressable
              style={styles.headerIconButton}
              onPress={() => router.push('/(tabs)/profile')}
              accessibilityLabel="마이페이지"
            >
              <Ionicons name="person-outline" size={20} color="#B49370" />
            </Pressable>
          </View>
        </View>

        {/* MY LIBRARY */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>나의 서재</Text>
            <Text style={styles.bookCount}>총 {books.length}권</Text>
          </View>

          <Pressable onPress={() => router.push('/(tabs)/library')}>
            <Text style={styles.viewAll}>서재 전체 보기 ›</Text>
          </Pressable>
        </View>

        {/* BOOKSHELF */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.bookScroll}
        >
          <View style={styles.bookshelf}>
            <View style={styles.bookshelfBooks}>
              {books.map((book, index) => {
                const bookHeight = 144;
                const bookWidth = 34;

                return (
                  <Pressable
                    key={book.id}
                    style={[
                      styles.spineBook,
                      {
                        width: bookWidth,
                        height: bookHeight,
                        backgroundColor: book.color,
                      },
                    ]}
                    onPress={() =>
                      router.push({
                        pathname: '/book/[id]',
                        params: { id: book.id },
                      })
                    }
                  >
                    {/* 책등 왼쪽의 어두운 부분 */}
                    <View style={styles.spineShadow} />

                    {/* 책등 위쪽 장식 */}
                    <View style={styles.spineTopLine} />

                    {/* 세로 방향 책 제목 */}
                    <View style={styles.spineTitleContainer}>
                      <Text
                        style={styles.spineTitle}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.65}
                      >
                        {book.title}
                      </Text>
                    </View>

                    {/* 책등 아래쪽 장식 */}
                    <View style={styles.spineBottomLine} />
                  </Pressable>
                );
              })}
            </View>

            {/* 나무 선반 */}
            <View style={styles.woodenShelf}>
              <View style={styles.shelfHighlight} />
              <View style={styles.shelfFront} />
            </View>
          </View>
        </ScrollView>

        {/* MY READING TRACE */}
        <View style={styles.traceHeader}>
          <View style={styles.traceTitleRow}>
            <Text style={styles.sectionTitleSmall}>나의 독서 기록</Text>
            <Text style={styles.traceCount}>총 {snapshot.reflections.length}개의 기록</Text>
          </View>
        </View>
        {snapshot.reflections
          .slice()
          .sort((a, b) => b.day.localeCompare(a.day))
          .slice(0, 3)
          .map((record) => (
            <Pressable
              key={record.id}
              style={styles.traceItem}
              onPress={() =>
                router.push({ pathname: '/book/[id]', params: { id: record.user_book_id } })
              }
            >
              <View style={styles.traceDate}>
                <Text style={styles.traceDateText}>{record.day.slice(5)}</Text>
                <View style={styles.traceDot} />
              </View>
              <View style={styles.traceCard}>
                <Text numberOfLines={2} style={styles.traceBookTitle}>
                  {snapshot.library.find((b) => b.id === record.user_book_id)?.book.title}
                </Text>
                <Text style={styles.traceDescription} numberOfLines={3}>
                  {record.body}
                </Text>
              </View>
            </Pressable>
          ))}
        {!snapshot.reflections.length && (
          <View style={styles.traceCard}>
            <Text style={styles.traceDescription}>
              오늘 읽은 한 페이지, 마음에 남은 한 문장을 기록해 보세요.
            </Text>
          </View>
        )}
        {!books.length && (
          <Button title="첫 번째 책 찾아보기" onPress={() => router.push('/search')} />
        )}
        {/* MY READING ANALYSIS */}
        <View style={styles.analysisHeader}>
          <View>
            <Text style={styles.sectionTitleSmall}>나의 독서 취향</Text>
            <Text style={styles.sectionSubTitle}>기록에서 나의 취향을 발견해요</Text>
          </View>

          <Pressable onPress={() => router.push('/analysis')}>
            <Text style={styles.analysisLink}>분석 보기 ›</Text>
          </Pressable>
        </View>

        <LinearGradient
          colors={['rgba(255,255,255,0.13)', 'rgba(255,255,255,0.04)']}
          style={styles.analysisCard}
        >
          <View style={styles.analysisTop}>
            <Text style={styles.progressLabel}>분석할 새 기록</Text>

            <Text style={styles.progressNumber}>{ready} / 7개</Text>
          </View>

          <View style={styles.progressBackground}>
            <View style={[styles.progressBar, { width: `${Math.min(100, (ready / 7) * 100)}%` }]} />
          </View>

          <View style={styles.analysisBottom}>
            <Text style={styles.analysisDescription}>
              기록이 쌓이면
              {'\n'}나의 독서 취향이 보여요.
            </Text>

            <Pressable style={styles.analyzeButton} onPress={() => router.push('/analysis')}>
              <Text style={styles.analyzeText}>분석하기</Text>
            </Pressable>
          </View>
        </LinearGradient>

        <View style={styles.discoverHeader}>
          <Text style={styles.sectionTitleSmall}>다음에 읽을 책</Text>
          <Text style={styles.sectionSubTitle}>나의 취향에 맞춰 골랐어요</Text>
        </View>
        {snapshot.recommendations.slice(0, 2).map(({ book, reason }) => (
          <Pressable
            key={book.isbn}
            style={styles.recommendCard}
            onPress={() => router.push('/recommendations')}
          >
            <Cover book={book} width={42} height={63} />
            <View style={styles.recommendText}>
              <Text style={styles.recommendEyebrow}>나를 위한 추천</Text>
              <Text numberOfLines={2} style={styles.recommendTitle}>{book.title}</Text>
              <Text style={styles.recommendDescription} numberOfLines={3}>
                {recommendationReason(reason)}
              </Text>
            </View>
          </Pressable>
        ))}
        <Button
          secondary
          title="나를 위한 추천 도서"
          onPress={() => router.push('/recommendations')}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#191815',
  },

  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 24,
    paddingBottom: 40,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 28,
  },

  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  headerIconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  profileButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  profileIcon: {
    color: '#B49370',
    fontSize: 15,
  },

  logo: {
    color: '#E9E1D5',
    fontSize: 22,
    fontFamily: 'serif',
  },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 12,
  },

  sectionTitle: {
    color: '#EAE3D8',
    fontSize: 17,
    fontWeight: '600',
  },

  bookCount: {
    color: '#8F887D',
    fontSize: 12,
    marginTop: 2,
  },

  viewAll: {
    color: '#B49370',
    fontSize: 11,
    letterSpacing: 0.5,
  },

  bookScroll: {
    paddingBottom: 28,
  },

  book: {
    width: 86,
    height: 132,
    borderRadius: 5,
    backgroundColor: '#29241F',
    padding: 3,
    marginRight: 4,

    boxShadow: '3px 4px 4px rgba(0, 0, 0, 0.3)',
  },

  bookCover: {
    flex: 1,
    borderRadius: 3,
    paddingTop: 12,
    paddingHorizontal: 8,
    paddingBottom: 7,
    justifyContent: 'space-between',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },

  bookSpine: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 7,
    backgroundColor: 'rgba(0,0,0,0.22)',
    borderRightWidth: 1,
    borderRightColor: 'rgba(255,255,255,0.10)',
  },

  bookHighlight: {
    position: 'absolute',
    left: 7,
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },

  bookTitle: {
    color: '#F0E9DC',
    fontSize: 10,
    lineHeight: 19,
    fontWeight: '600',
    paddingLeft: 2,
  },

  bookStatus: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 3,
    paddingHorizontal: 3,
    paddingVertical: 4,
    alignItems: 'center',
  },

  bookStatusText: {
    color: '#E8E1D5',
    fontSize: 11,
    textAlign: 'center',
  },

  sectionTitleSmall: {
    color: '#DCD4C8',
    fontSize: 12,
    letterSpacing: 1,
    fontWeight: '600',
  },

  sectionSubTitle: {
    color: '#8A8278',
    fontSize: 11,
    marginTop: 4,
  },

  analysisHeader: {
    marginTop: 4,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },

  analysisLink: {
    color: '#B4926E',
    fontSize: 11,
  },

  analysisCard: {
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    marginBottom: 28,
    overflow: 'hidden',
  },

  analysisTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },

  progressLabel: {
    color: '#C9BBA9',
    fontSize: 12,
    letterSpacing: 0.5,
  },

  progressNumber: {
    color: '#D7CEC1',
    fontSize: 12,
  },

  progressBackground: {
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 3,
    marginTop: 10,
  },

  progressBar: {
    width: '71%',
    height: 3,
    borderRadius: 3,
    backgroundColor: '#B49370',
  },

  analysisBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 16,
  },

  analysisDescription: {
    color: '#AAA196',
    fontSize: 12,
    lineHeight: 19,
  },

  analyzeButton: {
    backgroundColor: '#93664F',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 18,
  },

  analyzeText: {
    color: '#F4EDE2',
    fontSize: 11,
    fontWeight: '600',
  },

  discoverHeader: {
    marginBottom: 12,
  },

  recommendCard: {
    minHeight: 80,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 9,
  },

  smallBook: {
    width: 42,
    height: 56,
    borderRadius: 4,
    backgroundColor: '#4C5550',
    padding: 6,
    justifyContent: 'center',
  },

  yellowBook: {
    backgroundColor: '#9A8B61',
  },

  smallBookText: {
    color: '#EDE5D7',
    fontSize: 10,
    lineHeight: 8,
  },

  recommendText: {
    flex: 1,
    minWidth: 0,
    paddingLeft: 10,
  },

  recommendEyebrow: {
    color: '#B49370',
    fontSize: 10,
    letterSpacing: 0.5,
    marginBottom: 4,
  },

  recommendTitle: {
    color: '#E3DACE',
    fontSize: 12,
    fontWeight: '600',
  },

  recommendDescription: {
    color: '#91897F',
    fontSize: 11,
    marginTop: 4,
  },

  searchButton: {
    backgroundColor: '#93664F',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },

  searchButtonText: {
    color: '#F4EDE4',
    fontSize: 10,
    fontWeight: '500',
  },

  traceHeader: {
    marginTop: 4,
    marginBottom: 10,
  },

  traceTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  traceCount: {
    color: '#8F887D',
    fontSize: 12,
  },

  traceItem: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 9,
  },

  traceDate: {
    width: 46,
    alignItems: 'center',
    paddingTop: 3,
  },

  traceDateText: {
    color: '#A69B8D',
    fontSize: 11,
  },

  traceDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#B96F55',
    marginTop: 7,
  },

  traceCard: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    padding: 12,
  },

  traceBookTitle: {
    color: '#D9CFC1',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 7,
  },

  traceDescription: {
    color: '#AAA095',
    fontSize: 12,
    lineHeight: 19,
  },
  // 책장 전체
  bookshelf: {
    paddingTop: 12,
    paddingHorizontal: 4,
    paddingBottom: 8,
  },

  // 책을 선반 위에 세워 배치
  bookshelfBooks: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    paddingHorizontal: 4,
  },

  // 각각의 책등
  spineBook: {
    borderRadius: 3,
    overflow: 'hidden',
    justifyContent: 'space-between',
    alignItems: 'center',

    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255,255,255,0.22)',
    borderRightWidth: 2,
    borderRightColor: 'rgba(0,0,0,0.28)',

    boxShadow: '2px 2px 3px rgba(0,0,0,0.25)',
  },

  // 책등의 어두운 음영
  spineShadow: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: 'rgba(0,0,0,0.22)',
  },

  // 책등 상단 장식
  spineTopLine: {
    width: '70%',
    height: 2,
    marginTop: 7,
    backgroundColor: 'rgba(240,225,200,0.55)',
  },

  // 책 제목이 들어가는 영역
  spineTitleContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    paddingVertical: 5,
  },

  // 책 제목
  spineTitle: {
    color: '#F0E9DC',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    transform: [{ rotate: '-90deg' }],
    width: 120,
    minWidth: 120,
    height: 18,
    lineHeight: 18,
    position: 'absolute',
  },

  // 책등 하단 장식
  spineBottomLine: {
    width: '70%',
    height: 2,
    marginBottom: 7,
    backgroundColor: 'rgba(240,225,200,0.45)',
  },

  // 선반 상판
  woodenShelf: {
    height: 10,
    marginTop: 0,
    backgroundColor: '#574334',
    borderTopWidth: 2,
    borderTopColor: '#80634A',
    borderBottomWidth: 2,
    borderBottomColor: '#35271E',
    position: 'relative',
  },

  // 선반 상단의 빛 반사
  shelfHighlight: {
    height: 2,
    backgroundColor: 'rgba(225,195,155,0.35)',
  },

  // 선반 앞면
  shelfFront: {
    height: 5,
    marginTop: 1,
    backgroundColor: '#493629',
  },
});
