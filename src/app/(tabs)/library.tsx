import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Cover } from '../../ui';
import { useLibrary } from '../../context/LibraryContext';

const filters = ['All', 'Reading', 'Completed', 'Want to Read'];
const filterLabels: Record<string, string> = {
  All: '전체',
  Reading: '읽는 중',
  Completed: '완독',
  'Want to Read': '읽고 싶은 책',
};

export default function LibraryScreen() {
  const { books } = useLibrary();
  const [selectedFilter, setSelectedFilter] = useState('All');

  const filteredBooks =
    selectedFilter === 'All' ? books : books.filter((book) => book.status === selectedFilter);

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {/* HEADER */}
        <View style={styles.header}>
          <Text style={styles.title}>나의 서재</Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="책 추가"
            style={styles.addButton}
            onPress={() => router.push('/search')}
          >
            <Text style={styles.addButtonText}>+ 책 추가</Text>
          </Pressable>
        </View>

        {/* FILTER */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
          {filters.map((filter) => (
            <Pressable
              key={filter}
              onPress={() => setSelectedFilter(filter)}
              style={[styles.filterButton, selectedFilter === filter && styles.filterButtonActive]}
            >
              <Text
                style={[styles.filterText, selectedFilter === filter && styles.filterTextActive]}
              >
                {filterLabels[filter]}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {!filteredBooks.length && (
          <Text style={{ color: '#B2A89B', paddingVertical: 30 }}>
            아직 책이 없어요. ‘책 추가’를 눌러 서재를 채워 보세요.
          </Text>
        )}
        {/* BOOK GRID */}
        <View style={styles.grid}>
          {filteredBooks.map((book) => (
            <Pressable
              key={book.id}
              style={styles.bookCard}
              onPress={() => {
                router.push({
                  pathname: '/book/[id]',
                  params: { id: book.id },
                });
              }}
            >
              {/* BOOK COVER */}
              <View style={styles.bookCover}>
                <Cover book={book.book} width={100} height={150} />
              </View>

              {/* BOOK INFO */}
              <Text style={styles.bookTitle} numberOfLines={2} ellipsizeMode="tail">
                {book.title}
              </Text>

              <Text style={styles.author} numberOfLines={2} ellipsizeMode="tail">
                {book.author}
              </Text>

              <View style={styles.bookBottom}>
                <Text style={styles.status}>{filterLabels[book.status]}</Text>

                <Text style={styles.progressText}>{book.pagesLabel}</Text>
              </View>

              {/* PROGRESS */}
              <View style={styles.progressBackground}>
                <View
                  style={[
                    styles.progress,
                    {
                      width: `${book.progress}%`,
                    },
                  ]}
                />
              </View>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#191815',
  },

  content: {
    paddingTop: 24,
    paddingHorizontal: 18,
    paddingBottom: 90,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },

  title: {
    color: '#E9E1D5',
    fontSize: 20,
    fontFamily: 'serif',
  },

  addButton: {
    backgroundColor: '#93664F',
    borderRadius: 15,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },

  addButtonText: {
    color: '#F4EDE4',
    fontSize: 12,
  },

  filterScroll: {
    marginBottom: 14,
  },

  filterButton: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginRight: 5,
  },

  filterButtonActive: {
    backgroundColor: '#8E6957',
  },

  filterText: {
    color: '#8D877F',
    fontSize: 11,
  },

  filterTextActive: {
    color: '#F4EDE5',
  },

  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },

  bookCard: {
    width: '48%',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 9,
    padding: 8,
    marginBottom: 9,
  },

  bookCover: {
    height: 166,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 7,
    flexShrink: 0,
  },
  coverTitle: {
    color: '#F5EFE5',
    fontSize: 10,
    fontWeight: '600',
  },

  bookTitle: {
    color: '#DDD5CA',
    fontSize: 14,
    lineHeight: 21,
    height: 42,
    fontWeight: '600',
  },

  author: {
    color: '#817B73',
    fontSize: 12,
    lineHeight: 18,
    height: 36,
    marginTop: 4,
  },

  bookBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 7,
  },

  status: {
    color: '#A98A6D',
    fontSize: 10,
  },

  progressText: {
    color: '#77716A',
    fontSize: 10,
  },

  progressBackground: {
    height: 2,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 2,
    marginTop: 4,
  },

  progress: {
    height: 2,
    backgroundColor: '#B68160',
    borderRadius: 2,
  },
});
