import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useReadLoop } from '../store';
import type { Book } from '../domain';
import { Button, C, Cover, Empty, Field, s } from '../ui';
import { SearchResults } from '../SearchResults';
import { BookInfo } from '../components/book-info';
import { ManualBookForm } from '../ModelPanel';
import { Notice, Screen } from '../components/connected';
export default function SearchScreen() {
  const { search, mutate, busy, snapshot } = useReadLoop();
  const [query, setQuery] = useState(''),
    [books, setBooks] = useState<Book[]>([]),
    [selected, setSelected] = useState<Book | null>(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setSelected(null);
    setError('');
    setBooks([]);
    setLoading(!!query.trim());
    const timer = setTimeout(async () => {
      if (!query.trim()) return;
      try {
        const rows = await search(query.trim());
        if (active) setBooks(rows);
      } catch (e) {
        if (active) setError((e as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);
  const existing = selected && snapshot.library.find((row) => row.book.isbn === selected.isbn);
  return (
    <Screen title="책 검색" subtitle="다음 이야기는 어떤 책일까요?">
      <Field
        label="도서 검색"
        placeholder="제목, 작가 또는 ISBN"
        value={query}
        onChangeText={setQuery}
        maxLength={100}
        autoCapitalize="none"
      />
      <Notice text={error} />
      {selected ? (
        <View style={[s.card, { gap: 14 }]}>
          <Button secondary title="검색 목록으로" onPress={() => setSelected(null)} />
          <BookInfo key={selected.isbn} book={selected} />
          <Text style={s.body}>{selected.description || '제공된 책 소개가 없습니다.'}</Text>
          <Button
            title={existing ? '내 서재에서 보기' : '이 책을 서재에 추가'}
            loading={busy}
            onPress={async () => {
              try {
                const row = existing || (await mutate('add-book', { book: selected }));
                router.push({ pathname: '/book/[id]', params: { id: row.id } });
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          />
        </View>
      ) : loading ? (
        <ActivityIndicator color={C.accent} />
      ) : (
        <SearchResults books={books} onSelect={setSelected} />
      )}
      {!loading && !books.length && !error && (
        <Empty
          title={query ? '검색 결과가 없어요' : '마음에 둔 책을 찾아보세요'}
          body="제목이나 작가로 검색하거나 책의 ISBN을 입력해 주세요."
        />
      )}
      <ManualBookForm onAdded={(id) => router.push({ pathname: '/book/[id]', params: { id } })} />
    </Screen>
  );
}
