import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Book } from '../domain';
import { C, Cover, s } from '../ui';

/** Preserve the exact selected edition's credits, including translator/illustrator roles. */
export function BookInfo({ book }: { book: Book }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={{ gap: 14, minWidth: 0 }}>
      <View style={{ height: 210, alignItems: 'center', justifyContent: 'center' }}>
        <Cover book={book} width={140} height={210} />
      </View>
      <Text selectable accessibilityRole="header" numberOfLines={expanded ? undefined : 3}
        style={{ color: C.ink, fontSize: 22, lineHeight: 32, fontWeight: '600', flexShrink: 1 }}>
        {book.title || '제목 정보 없음'}
      </Text>
      <View style={{ gap: 5 }}>
        <Text style={s.small}>저자·참여자</Text>
        <Text selectable numberOfLines={expanded ? undefined : 2}
          style={{ color: C.ink, fontSize: 14, lineHeight: 22, flexShrink: 1 }}>
          {book.author?.trim() || '저자 정보가 제공되지 않았어요.'}
        </Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Text style={{ color: C.accent, fontSize: 13 }}>{expanded ? '책 정보 접기' : '제목·저자 전체 보기'}</Text>
      </Pressable>
      <Text style={s.small}>{book.publisher || '출판사 정보 없음'} · {book.published.slice(0, 4) || '발행연도 정보 없음'}</Text>
      <Text selectable style={s.small}>ISBN {book.isbn}</Text>
    </View>
  );
}
