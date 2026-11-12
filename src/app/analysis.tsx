import { useState } from 'react';
import { Text, View, Switch } from 'react-native';
import { router } from 'expo-router';
import { useReadLoop } from '../store';
import { Button, C, Progress, s } from '../ui';
import { Notice, Screen, useDialog } from '../components/connected';
export default function AnalysisScreen() {
  const { snapshot, mutate, busy, demo, refresh } = useReadLoop();
  const dialog = useDialog();
  const [error, setError] = useState('');
  const ready = snapshot.reflections.filter((r) => ['pending', 'failed'].includes(r.status)).length;
  const job = snapshot.ai_jobs?.find((j) => j.kind === 'analysis');
  const active = !!job && ['queued', 'running'].includes(job.status);
  const completed = snapshot.reflections.filter((r) => r.analysis);
  async function consent(value: boolean) {
    try {
      await mutate('profile', { profile: { ...snapshot.profile, ai_consent: value } });
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Screen title="독서 기록 분석" subtitle="일곱 개의 생각에서 나의 독서 취향을 발견해요.">
      <View style={[s.card, { gap: 16 }]}>
        <Text style={s.eyebrow}>독서 취향 분석</Text>
        <Text style={s.subtitle}>새 기록 {ready} / 7개</Text>
        <Progress value={Math.min(1, ready / 7)} color={C.accent} />
        <Text style={s.body}>
          새 기록 7개를 함께 분석해 개별 요약과 누적 취향을 저장합니다. 결과는 추천을 위한 참고
          정보예요.
        </Text>
        <View style={s.row}>
          <Text style={[s.label, { flex: 1 }]}>독서 기록 분석·결과 저장 동의</Text>
          <Switch
            accessibilityLabel="독서 기록 분석 동의"
            value={snapshot.profile.ai_consent}
            disabled={busy}
            trackColor={{ true: C.accent }}
            onValueChange={(value) =>
              value
                ? void consent(true)
                : dialog({
                    title: '분석 동의를 해제할까요?',
                    message:
                      '진행 중 분석과 누적 AI 취향 정보가 삭제됩니다. 작성한 독후감은 유지됩니다.',
                    confirm: '동의 해제',
                    action: async () => {
                      await mutate('profile', {
                        profile: { ...snapshot.profile, ai_consent: false },
                      });
                    },
                  })
            }
          />
        </View>
        <Text style={s.small}>
          {demo
            ? '데모 분석은 모의 결과이며 실제 AI를 실행하지 않습니다.'
            : '분석 PC가 켜져 있어야 처리됩니다. 처리 중에는 앱을 닫아도 요청이 유지됩니다.'}
        </Text>
        <Button
          title={active ? '분석 요청이 접수되어 있어요' : '새 기록 7개 분석하기'}
          loading={busy}
          disabled={active || ready < 7 || !snapshot.profile.ai_consent}
          onPress={async () => {
            setError('');
            try {
              await mutate('analyze-window', demo ? { scenario: 'complete' } : {});
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        />
      </View>
      {job && (
        <View style={[s.card, { gap: 10 }]}>
          <Text accessibilityLiveRegion="polite" style={s.label}>
            {
              {
                queued: '분석 서버 연결 대기',
                running: '독후감을 분석하고 있어요',
                succeeded: '분석 저장 완료',
                failed: '분석 실패',
                cancelled: '분석 취소',
              }[job.status]
            }
          </Text>
          <Notice text={job.error || ''} />
          {job.status === 'running' && (
            <>
              <Text style={s.small}>
                서버가 중단됐다면 10분 후 아래 버튼으로 다시 요청할 수 있어요.
              </Text>
              <Button
                secondary
                title="중단된 요청 복구 확인"
                disabled={busy}
                onPress={() => void mutate('analyze-window').catch((e) => setError(e.message))}
              />
            </>
          )}
        </View>
      )}
      <Notice text={error} />
      <Button secondary title="결과 새로고침" onPress={() => void refresh()} />
      {!!snapshot.ai_profile?.summary && (
        <View style={[s.card, { gap: 12 }]}>
          <Text style={s.eyebrow}>기록에서 발견한 나의 취향</Text>
          <Text style={s.body}>{snapshot.ai_profile.summary}</Text>
        </View>
      )}
      {completed.map((record) => (
        <View key={record.id} style={[s.card, { gap: 10 }]}>
          <Text style={s.label}>
            {snapshot.library.find((row) => row.id === record.user_book_id)?.book.title}
          </Text>
          <Text style={s.small}>
            {record.day}
            {record.analysis?.demo ? ' · 데모 예시' : ''}
          </Text>
          <Text style={s.body}>{record.analysis?.summary}</Text>
          <Button
            secondary
            title="독후감 보기"
            onPress={() =>
              router.push({ pathname: '/book/[id]', params: { id: record.user_book_id } })
            }
          />
        </View>
      ))}
      <Button title="내 취향으로 책 추천받기" onPress={() => router.push('/recommendations')} />
    </Screen>
  );
}
