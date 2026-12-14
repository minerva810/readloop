import React, { useEffect, useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { useReadLoop } from '../store';
import { Button, C, Icon, s } from '../ui';

export function RecommendationPrompt() {
  const { snapshot, signedIn, busy, mutate, refresh } = useReadLoop();
  const job = snapshot.recommendation_prompt_job;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setError(''); }, [job]);
  const visible = signedIn && !!job && snapshot.recommendations.length > 0;
  async function choose(decision: 'keep' | 'reset') {
    if (pending || busy || !job) return;
    setPending(true);
    setError('');
    try {
      await mutate('review-recommendations', { analysis_job_id: job, decision });
    } catch (e) {
      setError((e as Error).message);
      await refresh();
    } finally {
      setPending(false);
    }
  }
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => void choose('keep')}>
      <View style={{ flex: 1, backgroundColor: '#000000AA', justifyContent: 'center', padding: 24 }}>
        <View accessibilityViewIsModal style={[s.card, { width: '100%', maxWidth: 420, alignSelf: 'center', gap: 18, padding: 24 }]}>
          <Icon name="book-outline" color={C.accent} size={28} />
          <Text accessibilityRole="header" style={s.subtitle}>독서 취향이 새로 발견됐어요</Text>
          <Text style={s.body}>새 독후감 분석으로 취향 정보가 갱신됐어요. 기존 추천 도서를 초기화할까요?</Text>
          <Text style={s.small}>유지하면 지금 추천을 계속 볼 수 있어요. 초기화하면 목록이 비워지며, 추천 화면에서 새 취향으로 다시 추천받을 수 있어요.</Text>
          {!!error && <Text accessibilityRole="alert" style={[s.body, { color: C.accent }]}>{error}</Text>}
          <Button title="기존 추천 유지" disabled={busy || pending} onPress={() => void choose('keep')} />
          <Button secondary title="추천 초기화" disabled={busy || pending} onPress={() => void choose('reset')} />
          {pending && <Text accessibilityLiveRegion="polite" style={s.small}>선택을 저장하고 있어요.</Text>}
        </View>
      </View>
    </Modal>
  );
}
