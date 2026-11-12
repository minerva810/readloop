import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { useReadLoop } from '../store';
import { Button, Cover, Empty, s } from '../ui';
import { RecommendationStatus } from '../ModelPanel';
import { Notice, Screen } from '../components/connected';
import { recommendationReason } from '../recommendation-copy';
export default function RecommendationsScreen() {
  const { snapshot, mutate, busy, refresh, demo } = useReadLoop();
  const [error, setError] = useState('');
  const active = snapshot.ai_jobs?.some(
    (j) => j.kind === 'recommendation' && ['queued', 'running'].includes(j.status),
  );
  return (
    <Screen title="당신을 위한 책" subtitle="기록에서 발견한 취향으로 다음 이야기를 만나보세요.">
      <View style={[s.card, { gap: 10 }]}>
        <Text style={s.eyebrow}>나의 독서 취향</Text>
        <Text style={s.body}>
          {snapshot.profile.favorite_genres.join(' · ') ||
            '관심 분야를 설정하면 첫 추천에 활용됩니다.'}
        </Text>
        <Button secondary title="취향 설정하기" onPress={() => router.push('/onboarding')} />
      </View>
      <Notice text={error} />
      <RecommendationStatus />
      {demo && <Text style={s.small}>데모 추천은 체험용 예시입니다.</Text>}
      <Button
        title={active ? '추천 도서를 고르고 있어요' : '새 추천 요청'}
        loading={busy}
        disabled={active}
        onPress={async () => {
          setError('');
          try {
            await mutate('recommend');
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      />
      <Button secondary title="추천 결과 새로고침" onPress={() => void refresh()} />
      {!snapshot.recommendations.length && (
        <Empty
          title="다음 책을 만날 준비가 됐어요"
          body={
            active
              ? '추천 결과가 준비되면 자동으로 표시됩니다.'
              : '새 추천 요청을 누르면 관심 분야와 독서 이력을 바탕으로 책을 고릅니다.'
          }
        />
      )}
      {snapshot.recommendations.map(({ book, reason }) => {
        const existing = snapshot.library.find((r) => r.book.isbn === book.isbn);
        return (
          <View key={book.isbn} style={[s.card, { gap: 14 }]}>
            <View style={{ flexDirection: 'row', gap: 16 }}>
              <Cover book={book} width={70} height={105} />
              <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
                <Text numberOfLines={3} style={{ color: '#E9E1D5', fontSize: 17, lineHeight: 25, fontWeight: '600' }}>{book.title}</Text>
                <Text numberOfLines={2} style={s.small}>{book.author}</Text>
                <Text style={s.small}>
                  {book.publisher} · {book.published.slice(0, 4)}
                </Text>
              </View>
            </View>
            <Text style={s.body}>{recommendationReason(reason)}</Text>
            <Text selectable style={s.small}>
              ISBN {book.isbn}
            </Text>
            <Button
              secondary
              loading={busy}
              title={existing ? '내 서재에서 보기' : '이 책을 서재에 추가'}
              onPress={async () => {
                try {
                  const row = existing || (await mutate('add-book', { book }));
                  router.push({ pathname: '/book/[id]', params: { id: row.id } });
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            />
          </View>
        );
      })}
    </Screen>
  );
}
