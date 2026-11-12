import React, { useState } from 'react';
import { View, Text, Switch, Pressable } from 'react-native';
import { useReadLoop } from './store';
import { Button, Field, Progress, s, C } from './ui';
import { MockScenario, readRunOutput } from './model-contract';

export function ManualBookForm({ onAdded }: { onAdded: (id: string) => void }) {
  const { mutate, busy } = useReadLoop();
  const [open, setOpen] = useState(false),
    [title, setTitle] = useState(''),
    [author, setAuthor] = useState(''),
    [error, setError] = useState('');
  return (
    <View style={{ marginBottom: 20, gap: 12 }}>
      <Button
        secondary
        title={open ? '직접 등록 닫기' : '책 제목·저자로 직접 등록'}
        onPress={() => setOpen(!open)}
      />
      {open && (
        <View style={[s.card, { gap: 12 }]}>
          <Text style={s.small}>외부 도서 검색 연결 없이도 책과 독서 기록을 저장할 수 있어요.</Text>
          <Field label="책 제목" value={title} onChangeText={setTitle} maxLength={300} />
          <Field label="저자" value={author} onChangeText={setAuthor} maxLength={300} />
          <Button
            title="내 서재에 저장"
            loading={busy}
            disabled={!title.trim() || !author.trim()}
            onPress={() => {
              setError('');
              void mutate('add-manual-book', {
                book: { title: title.trim(), author: author.trim() },
              })
                .then((r) => onAdded(r.id))
                .catch((e) => setError(e.message));
            }}
          />
          {!!error && <Text style={s.small}>{error}</Text>}
        </View>
      )}
    </View>
  );
}
export function ModelPanel() {
  const { demo } = useReadLoop();
  return demo ? <DemoModelPanel /> : <LiveModelPanel />;
}
function LiveModelPanel() {
  const { snapshot, mutate, busy, refresh } = useReadLoop();
  const [error, setError] = useState('');
  const ready = snapshot.reflections.filter((r) => ['pending', 'failed'].includes(r.status)).length;
  const jobs = (snapshot.ai_jobs || []).filter((j) => j.kind === 'analysis');
  const active = jobs.some((j) => j.status === 'queued' || j.status === 'running');
  const latest = jobs[0];
  const labels = {
    queued: '분석 서버 연결 대기',
    running: '독후감 분석 중',
    succeeded: '분석 저장 완료',
    failed: '분석 실패',
    cancelled: '취소됨',
  };
  return (
    <View style={[s.card, { marginTop: 18, gap: 14 }]}>
      <Text style={[s.eyebrow, { color: C.accent }]}>나의 독서 취향</Text>
      <Text style={s.subtitle}>일곱 개의 생각, 나의 독서 취향</Text>
      <Text style={s.body}>새 기록 {ready}개 / 분석에 필요한 7개</Text>
      <Progress value={Math.min(1, ready / 7)} color={C.navy} />
      <Text style={s.small}>
        기록 7개를 함께 분석해 개별 요약과 누적 취향을 저장합니다. 결과는 독서 추천을 위한 참고
        정보예요.
      </Text>
      <View style={s.row}>
        <Text style={[s.body, { flex: 1 }]}>독서 기록 분석 및 결과 저장에 동의</Text>
        <Switch
          accessibilityLabel="독서 기록 분석 동의"
          value={snapshot.profile.ai_consent}
          disabled={busy}
          onValueChange={(value) =>
            void mutate('profile', { profile: { ...snapshot.profile, ai_consent: value } }).catch(
              () => {},
            )
          }
        />
      </View>
      <Text style={s.small}>
        동의를 끄면 진행 중 분석과 AI 취향 정보를 삭제합니다. 작성한 독서 기록은 유지됩니다.
      </Text>
      <Button
        title={active ? '분석 요청이 접수되어 있어요' : '새 기록 7개 분석하기'}
        loading={busy}
        disabled={!snapshot.profile.ai_consent || active || ready < 7}
        onPress={() => {
          setError('');
          void mutate('analyze-window').catch((e) => setError(e.message));
        }}
      />
      {latest && (
        <View style={{ gap: 8 }}>
          <Text style={s.label}>{labels[latest.status]}</Text>
          {latest.status === 'queued' && (
            <Text style={s.small}>
              요청을 안전하게 저장했어요. 분석 PC의 연결 프로그램이 실행되면 시작합니다. 앱을 닫아도
              요청은 유지돼요.
            </Text>
          )}
          {latest.status === 'running' && (
            <Text style={s.small}>
              모델이 독후감을 읽고 있어요. 화면은 자동으로 갱신됩니다. 서버 연결이 중단된 경우 10분
              후 다시 요청할 수 있습니다.
            </Text>
          )}
          {!!latest.error && <Text style={[s.small, { color: C.accent }]}>{latest.error}</Text>}
          {latest.status === 'running' && (
            <Button
              secondary
              title="중단된 요청 복구 확인"
              disabled={busy}
              onPress={() => void mutate('analyze-window').catch(() => {})}
            />
          )}
        </View>
      )}
      {!!snapshot.ai_profile?.summary && (
        <View style={{ gap: 8 }}>
          <Text style={s.label}>누적 독서 취향</Text>
          <Text style={s.body}>{snapshot.ai_profile.summary}</Text>
        </View>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={[s.small, { color: C.accent }]}>
          {error}
        </Text>
      )}
      <Button secondary title="결과 새로고침" onPress={() => void refresh()} />
    </View>
  );
}
export function RecommendationStatus() {
  const { snapshot, demo } = useReadLoop();
  if (demo) return null;
  const job = snapshot.ai_jobs?.find((j) => j.kind === 'recommendation');
  return (
    <View style={{ gap: 8, marginVertical: 12 }}>
      <Text style={s.small}>
        관심 장르와 독서 기록을 바탕으로 책을 고릅니다. 기록이 쌓일수록 나의 취향에 가까운 책을
        만날 수 있어요.
      </Text>
      {job && (
        <Text accessibilityLiveRegion="polite" style={s.body}>
          {job.status === 'queued'
            ? '추천 요청을 저장했어요. 연결 프로그램이 실행되면 처리됩니다.'
            : job.status === 'running'
              ? '추천 도서를 고르고 있어요.'
              : job.status === 'succeeded'
                ? '새 추천을 저장했어요.'
                : job.error || '추천을 다시 요청해 주세요.'}
        </Text>
      )}
    </View>
  );
}
function DemoModelPanel() {
  const { snapshot, mutate, busy, demo, refresh } = useReadLoop();
  const [error, setError] = useState(''),
    [showJson, setShowJson] = useState(false),
    [received, setReceived] = useState(false);
  const [scenario, setScenario] = useState<MockScenario>('skipped');
  const ready = snapshot.reflections.filter((r) => ['pending', 'failed'].includes(r.status)).length;
  const processing = snapshot.reflections.some((r) => r.status === 'processing');
  const [selected, setSelected] = useState<string | null>(null);
  const run = snapshot.model_runs?.find((r) => r.id === selected) || snapshot.model_runs?.[0];
  let result: ReturnType<typeof readRunOutput> | null = null,
    formatError = '';
  if (run?.output) {
    try {
      result = readRunOutput(run.input, run.output);
    } catch {
      formatError =
        '저장된 결과 형식을 확인할 수 없습니다. 입력·출력 JSON에서 원본을 확인해 주세요.';
    }
  }
  async function analyze(retry_id?: string) {
    setError('');
    setReceived(false);
    try {
      const saved = await mutate('analyze-window', { scenario, ...(retry_id ? { retry_id } : {}) });
      setSelected(saved.id);
      setReceived(true);
    } catch (e) {
      setError((e as Error).message);
      await refresh();
    }
  }
  return (
    <View style={[s.card, { marginTop: 18, gap: 14 }]}>
      <Text style={[s.eyebrow, { color: C.accent }]}>분석 연결 확인 · 체험 모드</Text>
      <Text style={s.subtitle}>일곱 개의 생각, 하나의 기록</Text>
      <Text style={s.body}>새 기록 {ready}개 / 분석에 필요한 7개</Text>
      <Progress value={Math.min(1, ready / 7)} color={C.navy} />
      <Text style={s.small}>
        {demo
          ? '데모는 이 기기에만 저장됩니다. 실제 DB 연결은 로그인 후 이용하세요.'
          : '입력 저장 → 7개 묶음 전달 → 모의 출력 검증 → DB 저장 → 앱 표시'}
      </Text>
      <Text style={s.small}>
        실제 AI 모델은 실행하지 않습니다. 감성은 중립, 세부 분류는 빈 배열인 연결 확인용 결과를
        반환해요.
      </Text>
      <Text style={s.label}>모의 실행 상황</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(
          [
            ['skipped', '7개 성공 · 집계 생략'],
            ['partial', '6개 성공 · 1개 실패'],
            ['complete', '전체 성공 · 집계 포함'],
            ['profile_error', '개별 성공 · 집계 실패'],
            ['setup_error', '설정 실패 · 전체 오류'],
          ] as const
        ).map(([value, label]) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: scenario === value }}
            disabled={busy}
            onPress={() => setScenario(value)}
            style={[s.pill, scenario === value && { backgroundColor: C.sageLight }]}
          >
            <Text style={s.small}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.row}>
        <Text style={[s.body, { flex: 1 }]}>기록 분석 및 결과 저장에 동의</Text>
        <Switch
          accessibilityLabel="기록 분석 및 결과 저장에 동의"
          value={snapshot.profile.ai_consent}
          disabled={busy}
          onValueChange={(value) => {
            void mutate('profile', { profile: { ...snapshot.profile, ai_consent: value } }).catch(
              () => {},
            );
          }}
        />
      </View>
      <Button
        title={
          busy
            ? '입출력 처리 중…'
            : processing
              ? '중단된 분석 복구·재시도'
              : '새 기록 7개로 입출력 확인'
        }
        loading={busy}
        disabled={!snapshot.profile.ai_consent || (!processing && ready < 7)}
        onPress={() => void analyze()}
      />
      {processing && (
        <Text style={s.small}>
          진행 중 요청은 2분 후 복구할 수 있습니다. 다시 불러오기로 완료 여부를 확인하세요.
        </Text>
      )}
      <Button secondary title="서버 결과 다시 불러오기" onPress={() => void refresh()} />
      {!!error && (
        <Text accessibilityRole="alert" style={[s.small, { color: C.accent }]}>
          {error}
        </Text>
      )}
      {received && (
        <Text style={[s.body, { color: C.sage }]}>
          {demo ? '기기에 모의 결과를 저장했습니다.' : 'DB 저장과 앱 수신이 완료되었습니다.'}
        </Text>
      )}
      {(snapshot.model_runs?.length || 0) > 1 && (
        <View style={{ gap: 6 }}>
          <Text style={s.label}>저장된 실행 이력</Text>
          {snapshot.model_runs!.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() => setSelected(item.id)}
            >
              <Text style={s.link}>
                {item.created_at.slice(0, 19).replace('T', ' ')} · {item.status}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {!!formatError && <Text style={s.small}>{formatError}</Text>}
      {run && (
        <View style={{ gap: 12 }}>
          <Text style={s.label}>실행 결과 · 체험용 · {run.status}</Text>
          {result && (
            <>
              <Text style={s.body}>
                성공 {result.review_results.filter((r) => r.status === 'ok').length}개 · 실패{' '}
                {result.review_results.filter((r) => r.status === 'error').length}개
              </Text>
              <Text style={s.small}>
                전체 상태: {result.status} · 취향 집계: {result.profile_status}
              </Text>
              {result.profile_status === 'skipped' && (
                <Text style={s.body}>취향 집계가 생략되었습니다. 개별 결과만 저장했어요.</Text>
              )}
              {result.profile_status === 'error' && (
                <Text style={[s.body, { color: C.accent }]}>
                  취향 집계 실패: {result.profile_error?.message} 개별 성공 결과는 유지됩니다.
                </Text>
              )}
              {result.output && (
                <Text style={s.body}>{result.output.preference_profile.summary}</Text>
              )}
              {result.review_results.map((r) => (
                <View
                  key={r.review_id}
                  style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 8, gap: 5 }}
                >
                  <Text style={s.label}>
                    {run.input.reviews.find((x) => x.review_id === r.review_id)?.title}
                  </Text>
                  {r.status === 'ok' ? (
                    <>
                      <Text style={s.small}>
                        성공 · 감성: {r.analysis.sentiment} · 감정:{' '}
                        {r.analysis.emotions.join(', ') || '없음'}
                      </Text>
                      <Text style={s.small}>
                        작품 요소 {r.analysis.aspects.length}개 · 독자 반응{' '}
                        {r.analysis.reader_responses.length}개
                      </Text>
                    </>
                  ) : (
                    <Text style={[s.small, { color: C.accent }]}>
                      실패 · {r.error.type}: {r.error.message}
                    </Text>
                  )}
                </View>
              ))}
            </>
          )}
          {!result && run.error && <Text style={[s.small, { color: C.accent }]}>{run.error}</Text>}
          {['partial', 'failed'].includes(run.status) && (
            <>
              <Text style={s.small}>
                위에서 상황을 선택해 같은 묶음을 다시 처리할 수 있어요. 원본을 수정했다면 새
                묶음으로 분석해 주세요.
              </Text>
              <Button
                secondary
                title="이 묶음 다시 처리"
                disabled={busy || !snapshot.profile.ai_consent}
                onPress={() => void analyze(run.id)}
              />
            </>
          )}
          <Pressable accessibilityRole="button" onPress={() => setShowJson(!showJson)}>
            <Text style={s.link}>{showJson ? '입출력 JSON 닫기' : '입출력 JSON 보기'}</Text>
          </Pressable>
          {showJson && (
            <>
              <Text style={s.label}>모델 입력</Text>
              <Text selectable style={s.small}>
                {JSON.stringify(run.input, null, 2)}
              </Text>
              <Text style={s.label}>모델 출력</Text>
              <Text selectable style={s.small}>
                {JSON.stringify(run.output, null, 2)}
              </Text>
            </>
          )}
        </View>
      )}
    </View>
  );
}
