import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Book } from './domain';
import { groupSearchBooks } from './book-search';
import type { BookSearchGroup } from './book-search';
import { C, Cover, Icon, s } from './ui';

function Publication({ book }: { book: Book }) {
  return (
    <>
      <Text style={s.small}>
        {book.publisher || '출판사 정보 없음'} ·{' '}
        {book.published.slice(0, 4) || '발행연도 정보 없음'}
      </Text>
      <Text selectable style={[s.small, { fontSize: 11 }]}>
        ISBN {book.isbn}
      </Text>
    </>
  );
}

function SearchGroup({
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
    <View style={[s.card, { marginBottom: 12, padding: 0, overflow: 'hidden' }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          multiple
            ? `${book.title}, 검색된 도서 ${group.books.length}개 ${expanded ? '접기' : '펼치기'}`
            : `${book.title} 상세 보기`
        }
        accessibilityState={multiple ? { expanded } : undefined}
        onPress={() => (multiple ? setExpanded(!expanded) : onSelect(book))}
        style={{ flexDirection: 'row', gap: 14, padding: 14 }}
      >
        <Cover book={book} width={58} height={87} />
        <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
          <Text numberOfLines={2} style={{ fontSize: 16, lineHeight: 24, color: C.ink, fontWeight: '600' }}>{book.title}</Text>
          <Text numberOfLines={2} style={{ fontSize: 12, lineHeight: 18, color: C.muted }}>{book.author || '저자 정보 없음'}</Text>
          {multiple ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[s.small, { color: C.accent, flex: 1 }]}>
                같은 제목·저자 {group.books.length}개 · {expanded ? '접기' : '선택하기'}
              </Text>
              <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={17} color={C.accent} />
            </View>
          ) : (
            <>
              <Publication book={book} />
              <Text numberOfLines={2} style={s.small}>
                {book.description || '책 소개가 제공되지 않았습니다.'}
              </Text>
            </>
          )}
        </View>
      </Pressable>
      {multiple && expanded && (
        <View style={{ borderTopWidth: 1, borderColor: C.line, padding: 14, gap: 10 }}>
          <Text style={s.small}>
            다른 권이나 판본이 포함될 수 있어요. 권수·판본 정보가 없는 책은 갖고 있는 책의 ISBN과
            비교해 주세요.
          </Text>
          {group.books.map((edition) => (
            <Pressable
              key={edition.isbn}
              accessibilityRole="button"
              accessibilityLabel={`${edition.title}, ${edition.publisher || '출판사 정보 없음'}, ISBN ${edition.isbn} 선택`}
              onPress={() => onSelect(edition)}
              style={({ pressed }) => ({
                padding: 12,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: C.line,
                backgroundColor: pressed ? C.sageLight : C.paper,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
              })}
            >
              <Cover book={edition} width={36} height={54} />
              <View style={{ flex: 1, gap: 5 }}>
                <Publication book={edition} />
                {!!edition.description && (
                  <Text numberOfLines={2} style={s.small}>
                    {edition.description}
                  </Text>
                )}
              </View>
              <Icon name="chevron-forward" size={17} color={C.muted} />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

export function SearchResults({
  books,
  onSelect,
}: {
  books: Book[];
  onSelect: (book: Book) => void;
}) {
  const groups = groupSearchBooks(books);
  if (!groups.length) return null;
  return (
    <View>
      <Text style={[s.small, { marginBottom: 12 }]}>
        검색된 도서 {groups.reduce((count, group) => count + group.books.length, 0)}개 · 목록{' '}
        {groups.length}개
        {groups.some((group) => group.books.length > 1)
          ? '\n같은 제목·저자는 묶어서 보여드려요.'
          : ''}
      </Text>
      {groups.map((group) => (
        <SearchGroup key={group.key} group={group} onSelect={onSelect} />
      ))}
    </View>
  );
}
