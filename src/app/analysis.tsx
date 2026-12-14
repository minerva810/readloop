import { Ionicons } from '@expo/vector-icons';
import { router, Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { useDialog } from '../components/connected';
import { useReadLoop } from '../store';
import { WallpaperScreen } from '../components/WallpaperScreen';

const COLOR = {
  paper: '#F5E9D8',
  card: '#FFF9F0',
  ink: '#493326',
  brown: '#89654C',
  sage: '#59634F',
  sageLight: '#E0E3D2',
  accent: '#D99560',
  line: '#E5D5C5',
  white: '#FFFFFF',
  danger: '#AB5B49',
};

// (tabs)/_layout.tsx 및 도서 상세 화면과 동일한 둥근 하단 바 구성
const JOB_LABELS = {
  queued: '분석 서버 연결 대기',
  running: '독후감을 분석하고 있어요',
  succeeded: '분석 저장 완료',
  failed: '분석 실패',
  cancelled: '분석 취소',
} as const;

// 실제 AI 작업 상태를 바탕으로 나타나는 별도 대기 화면입니다.
// 시간이나 퍼센트를 추정하지 않고, 서버에서 전달한 상태만 표시합니다.
type WaitingPhase = 'submitting' | 'queued' | 'running';

function AnalysisWaitingScreen({
  phase,
  preview = false,
  busy,
  error,
  onClose,
  onRefresh,
  onRestore,
}: {
  phase: WaitingPhase;
  preview?: boolean;
  busy: boolean;
  error?: string;
  onClose: () => void;
  onRefresh: () => void;
  onRestore: () => void;
}) {
  const float = useRef(new Animated.Value(0)).current;
  const [messageIndex, setMessageIndex] = useState(0);

  const waitingTexts = [
    '한 페이지의 생각이 모여 나만의 이야기가 돼요.',
    '마음에 남긴 문장에서 취향의 단서를 찾아요.',
    '읽고 기록한 시간은 새로운 발견으로 이어져요.',
  ];
  const statusText =
    phase === 'submitting'
      ? '분석 요청을 보내고 있어요'
      : phase === 'queued'
        ? '분석 서버 연결을 기다리고 있어요'
        : '독서 기록을 분석하고 있어요';
  const title =
    phase === 'queued'
      ? '새로운 발견을 준비하고 있어요'
      : phase === 'running'
        ? '문장 속의 취향을 찾는 중'
        : '독서 기록을 전달하고 있어요';
  const detail =
    phase === 'submitting'
      ? '새로운 독서 기록 7개를 분석 요청에 담고 있어요.'
      : phase === 'queued'
        ? '요청이 접수됐어요. 분석 서버와 연결되면 자동으로 시작돼요.'
        : 'AI가 독서 기록을 분석하고 있어요. 완료되면 이 화면에서 결과를 확인할 수 있어요.';

  useEffect(() => {
    const motion = Animated.loop(
      Animated.sequence([
        Animated.timing(float, {
          toValue: 1,
          duration: 1700,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(float, {
          toValue: 0,
          duration: 1700,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    motion.start();
    return () => motion.stop();
  }, [float]);

  useEffect(() => {
    const interval = setInterval(() => {
      setMessageIndex((index) => (index + 1) % 3);
    }, 4200);
    return () => clearInterval(interval);
  }, []);

  return (
    <ScrollView
      style={styles.waitingScreen}
      contentContainerStyle={styles.waitingContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.waitingHeader}>
        <Pressable
          style={styles.iconButton}
          accessibilityRole="button"
          accessibilityLabel={preview ? '미리보기 종료' : '독서 기록으로 돌아가기'}
          onPress={onClose}
        >
          <Ionicons name="arrow-back-outline" size={21} color={COLOR.sage} />
        </Pressable>
        <Text style={styles.headerTitle}>독서 기록 분석</Text>
        <Pressable
          style={styles.iconButton}
          accessibilityRole="button"
          accessibilityLabel="마이페이지"
          onPress={() => router.push('/(tabs)/profile')}
        >
          <Ionicons name="person-outline" size={21} color={COLOR.sage} />
        </Pressable>
      </View>

      <View style={styles.waitCenter}>
        <View style={styles.waitIllustration}>
          <Animated.View
            style={[
              styles.waitOuterRing,
              {
                opacity: float.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0.9] }),
                transform: [
                  { scale: float.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.07] }) },
                ],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.waitBookCircle,
              {
                transform: [
                  { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [5, -7] }) },
                ],
              },
            ]}
          >
            <Ionicons name="book-outline" size={56} color={COLOR.card} />
          </Animated.View>
          <Animated.View
            style={[
              styles.waitSparkleLeft,
              { opacity: float.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }) },
            ]}
          >
            <Ionicons name="sparkles" size={27} color={COLOR.accent} />
          </Animated.View>
          <Ionicons
            name="sparkles-outline"
            size={25}
            color={COLOR.sage}
            style={styles.waitSparkleRight}
          />
        </View>

        {preview && (
          <View style={styles.previewBadge}>
            <Text style={styles.previewBadgeText}>화면 미리보기 · 실제 분석 아님</Text>
          </View>
        )}
        <Text style={styles.waitTitle}>{title}</Text>
        <Text style={styles.waitDetail}>{detail}</Text>
        <View style={styles.waitStatusRow}>
          <ActivityIndicator size="small" color={COLOR.sage} />
          <Text style={styles.waitStatusText} accessibilityLiveRegion="polite">
            {statusText}
          </Text>
        </View>

        <View style={styles.waitQuoteCard}>
          <Ionicons name="leaf-outline" size={22} color={COLOR.sage} />
          <Text style={styles.waitQuoteText}>{waitingTexts[messageIndex]}</Text>
          <View style={styles.waitDots}>
            {waitingTexts.map((_, index) => (
              <View
                key={index}
                style={[styles.waitDot, index === messageIndex && styles.waitDotActive]}
              />
            ))}
          </View>
        </View>
      </View>

      <View style={styles.waitActions}>
        {!!error && <Text style={styles.errorText}>{error}</Text>}
        <Text style={styles.waitFootnote}>
          {phase === 'submitting'
            ? '요청이 정상 접수되면 분석 상태가 자동으로 표시돼요.'
            : '분석에는 시간이 걸릴 수 있어요. 다른 화면으로 이동하거나 앱을 닫아도 접수된 요청은 유지돼요.'}
        </Text>
        <Pressable
          style={styles.waitMainButton}
          accessibilityRole="button"
          onPress={preview ? onClose : () => router.navigate('/(tabs)/library')}
        >
          <Ionicons
            name={preview ? 'close-outline' : 'library-outline'}
            size={19}
            color={COLOR.ink}
          />
          <Text style={styles.waitMainButtonText}>
            {preview ? '미리보기 종료' : '기다리는 동안 서재 둘러보기'}
          </Text>
        </Pressable>
        {!preview && (
          <Pressable
            style={styles.waitRefreshButton}
            accessibilityRole="button"
            disabled={busy}
            onPress={onRefresh}
          >
            <Ionicons name="refresh-outline" size={17} color={COLOR.sage} />
            <Text style={styles.waitRefreshText}>분석 상태 새로고침</Text>
          </Pressable>
        )}
        {!preview && phase === 'running' && (
          <Pressable
            style={styles.waitRefreshButton}
            accessibilityRole="button"
            disabled={busy}
            onPress={onRestore}
          >
            <Ionicons name="reload-outline" size={17} color={COLOR.sage} />
            <Text style={styles.waitRefreshText}>중단된 요청 복구 확인</Text>
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}

export default function AnalysisScreen() {
  const { snapshot, mutate, busy, demo, refresh } = useReadLoop();
  const dialog = useDialog();
  const [error, setError] = useState('');
  const [submittingAnalysis, setSubmittingAnalysis] = useState(false);
  const [previewWaiting, setPreviewWaiting] = useState(false);

  const ready = snapshot.reflections.filter((r) =>
    ['pending', 'failed'].includes(r.status),
  ).length;
  const job = snapshot.ai_jobs?.find((j) => j.kind === 'analysis');
  const active = !!job && ['queued', 'running'].includes(job.status);
  const showWaiting = previewWaiting || active || (!demo && submittingAnalysis);
  const waitingPhase: WaitingPhase = previewWaiting
    ? 'running'
    : job?.status === 'running'
      ? 'running'
      : job?.status === 'queued'
        ? 'queued'
        : 'submitting';
  const completed = snapshot.reflections
    .filter((r) => !!r.analysis)
    .sort((a, b) => b.day.localeCompare(a.day));
  const progress = Math.min(100, Math.round((ready / 7) * 100));
  const canRequest = !busy && !active && ready >= 7 && snapshot.profile.ai_consent;
  const preferredGenres = Array.from(
    new Set(completed.flatMap((r) => r.analysis?.preferred_genres ?? [])),
  ).slice(0, 6);

  // 새 분석 결과가 생겼을 때만 '짠!' 배너를 표시해요.
  // 기존 결과를 가진 채 화면에 처음 들어오면 카드만 부드럽게 등장합니다.
  const resultSignature = JSON.stringify({
    summary: snapshot.ai_profile?.summary ?? '',
    records: completed.map((record) => ({
      id: record.id,
      version: record.version,
      summary: record.analysis?.summary ?? '',
    })),
  });
  const hasResults = !!snapshot.ai_profile?.summary || completed.length > 0;
  const previousSignature = useRef<string | null>(null);
  const reveal = useRef(new Animated.Value(0)).current;
  const celebration = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const previous = previousSignature.current;
    previousSignature.current = resultSignature;

    if (!hasResults) {
      reveal.setValue(0);
      celebration.setValue(0);
      return;
    }
    if (previous === resultSignature) return;

    // 결과 카드: 살짝 작게 시작해 위로 올라오며 원래 크기로 착지
    reveal.stopAnimation();
    reveal.setValue(0);
    Animated.spring(reveal, {
      toValue: 1,
      damping: 13,
      stiffness: 110,
      mass: 0.9,
      useNativeDriver: true,
    }).start();

    // 기존 결과의 단순 재방문에는 축하 배너를 띄우지 않음
    if (previous !== null) {
      celebration.stopAnimation();
      celebration.setValue(0);
      Animated.sequence([
        Animated.timing(celebration, {
          toValue: 1,
          duration: 300,
          easing: Easing.out(Easing.back(1.2)),
          useNativeDriver: true,
        }),
        Animated.delay(1250),
        Animated.timing(celebration, {
          toValue: 0,
          duration: 380,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    }
    return () => {
      reveal.stopAnimation();
      celebration.stopAnimation();
    };
  }, [resultSignature, hasResults, reveal, celebration]);

  const cardRevealStyle = {
    opacity: reveal.interpolate({
      inputRange: [0, 1],
      outputRange: [0, 1],
      extrapolate: 'clamp' as const,
    }),
    transform: [
      { translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
      { scale: reveal.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
    ],
  };
  const bannerRevealStyle = {
    opacity: celebration,
    transform: [
      { translateY: celebration.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) },
      { scale: celebration.interpolate({ inputRange: [0, 1], outputRange: [0.84, 1] }) },
    ],
  };

  async function consent(value: boolean) {
    setError('');
    try {
      await mutate('profile', {
        profile: { ...snapshot.profile, ai_consent: value },
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : '동의 상태를 변경하지 못했어요.');
    }
  }

  function changeConsent(value: boolean) {
    if (value) {
      void consent(true);
      return;
    }
    dialog({
      title: '분석 동의를 해제할까요?',
      message: '진행 중 분석과 누적 AI 취향 정보가 삭제됩니다. 작성한 독후감은 유지됩니다.',
      confirm: '동의 해제',
      action: async () => {
        await mutate('profile', {
          profile: { ...snapshot.profile, ai_consent: false },
        });
      },
    });
  }

  async function requestAnalysis() {
    setError('');
    if (!demo) setSubmittingAnalysis(true);
    try {
      await mutate('analyze-window', demo ? { scenario: 'complete' } : {});
    } catch (e) {
      setError(e instanceof Error ? e.message : '분석을 요청하지 못했어요.');
    } finally {
      setSubmittingAnalysis(false);
    }
  }

  async function restoreAnalysis() {
    setError('');
    try {
      await mutate('analyze-window');
    } catch (e) {
      setError(e instanceof Error ? e.message : '요청 복구에 실패했어요.');
    }
  }

  return (
    <WallpaperScreen>
    <View style={styles.root}>
      <Stack.Screen options={{ headerShown: false }} />

      {showWaiting ? (
        <AnalysisWaitingScreen
          phase={waitingPhase}
          preview={previewWaiting}
          busy={busy}
          error={job?.error || undefined}
          onClose={() => {
            if (previewWaiting) {
              setPreviewWaiting(false);
            } else {
              router.navigate('/(tabs)/record');
            }
          }}
          onRefresh={() => void refresh()}
          onRestore={() => void restoreAnalysis()}
        />
      ) : (
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* 다른 화면과 동일한 헤더 */}
        <View style={styles.header}>
          <Pressable
            style={styles.iconButton}
            accessibilityRole="button"
            accessibilityLabel="뒤로 가기"
            onPress={() =>
              router.canGoBack()
                ? router.back()
                : router.replace('/(tabs)/record')
            }
          >
            <Ionicons name="arrow-back-outline" size={21} color={COLOR.sage} />
          </Pressable>
          <Text style={styles.headerTitle}>독서 기록 분석</Text>
          <Pressable
            style={styles.iconButton}
            accessibilityRole="button"
            accessibilityLabel="마이페이지"
            onPress={() => router.push('/(tabs)/profile')}
          >
            <Ionicons name="person-outline" size={21} color={COLOR.sage} />
          </Pressable>
        </View>

        <View style={styles.intro}>
          <Text style={styles.title}>나의 독서 취향</Text>
          <Text style={styles.subtitle}>
            일곱 개의 생각에서 나만의 독서 취향을 발견해요.
          </Text>
        </View>

        {/* 새 기록 7개를 모아서 한 번에 분석 */}
        <View style={styles.hero}>
          <View style={styles.heroEyebrow}>
            <Ionicons name="sparkles-outline" size={20} color={COLOR.paper} />
            <Text style={styles.heroEyebrowText}>AI 독서 기록 분석</Text>
          </View>
          <Text style={styles.heroTitle}>나의 생각이 모여 취향이 돼요</Text>
          <Text style={styles.heroBody}>
            기록 7개를 함께 분석해 개별 요약과 누적 독서 취향을 저장해요.
          </Text>
          {demo && snapshot.ai_profile?.summary && (
            <Text style={styles.heroFootnote}>이전 분석 완료 · 독서 기록 {completed.length}개</Text>
          )}
          <View style={styles.progressHeader}>
            <Text style={styles.progressLabel}>새 분석 준비 기록</Text>
            <Text style={styles.progressLabel}>{ready} / 7개</Text>
          </View>
          <View
            style={styles.progressTrack}
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: progress }}
          >
            <View style={[styles.progressFill, { width: `${progress}%` }]} />
          </View>
          <Text style={styles.heroFootnote}>
            {ready >= 7
              ? '분석에 필요한 기록이 준비됐어요.'
              : `분석하려면 기록이 ${7 - ready}개 더 필요해요.`}
          </Text>
        </View>

        {/* 분석 동의 및 요청 */}
        <View style={styles.card}>
          <View style={styles.sectionHeading}>
            <Ionicons name="shield-checkmark-outline" size={19} color={COLOR.sage} />
            <Text style={styles.sectionTitle}>분석 설정</Text>
          </View>
          <View style={styles.consentRow}>
            <View style={styles.consentTextArea}>
              <Text style={styles.consentTitle}>독서 기록 분석·결과 저장 동의</Text>
              <Text style={styles.subText}>
                나의 기록을 AI 분석과 도서 추천에 사용합니다.
              </Text>
            </View>
            <Switch
              accessibilityLabel="독서 기록 분석 동의"
              value={snapshot.profile.ai_consent}
              disabled={busy}
              trackColor={{ false: COLOR.line, true: COLOR.sage }}
              thumbColor={COLOR.white}
              onValueChange={changeConsent}
            />
          </View>
          <Text style={styles.note}>
            {demo
              ? '체험 모드에서는 실제 AI 대신 모의 분석 결과를 생성해요.'
              : '분석을 요청하면 독서 기록 7개의 본문 또는 문답, 별점, 기존 취향 요약을 OpenAI로 보내요. 기록에 개인정보를 적지 마세요. 분석 결과는 계정에 저장돼요.'}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !canRequest }}
            style={[styles.primaryButton, !canRequest && styles.disabled]}
            disabled={!canRequest}
            onPress={() => void requestAnalysis()}
          >
            {busy ? (
              <ActivityIndicator color={COLOR.ink} />
            ) : (
              <Ionicons name="sparkles-outline" size={20} color={COLOR.ink} />
            )}
            <Text style={styles.primaryText}>
              {active ? '분석 요청이 접수되어 있어요' : '새 기록 7개 분석하기'}
            </Text>
          </Pressable>
          {!snapshot.profile.ai_consent && (
            <Text style={styles.helperText}>분석을 요청하려면 위의 동의를 활성화해 주세요.</Text>
          )}
        </View>

        {/* 체험 모드에서도 실제 데이터 없이 대기 화면만 미리 확인 가능 */}
        {demo && (
          <Pressable
            style={styles.previewButton}
            accessibilityRole="button"
            onPress={() => setPreviewWaiting(true)}
          >
            <Ionicons name="eye-outline" size={17} color={COLOR.sage} />
            <Text style={styles.previewText}>AI 분석 대기 화면 미리보기</Text>
          </Pressable>
        )}

        {/* 서버 분석 진행 상태 · 기존 복구 버튼 유지 */}
        {!!job && (
          <View style={styles.card}>
            <View style={styles.sectionHeading}>
              <Ionicons
                name={active ? 'hourglass-outline' : 'checkmark-circle-outline'}
                size={19}
                color={COLOR.sage}
              />
              <Text style={styles.sectionTitle}>분석 진행 상태</Text>
            </View>
            <View style={styles.statusPill}>
              <Text style={styles.statusText} accessibilityLiveRegion="polite">
                {JOB_LABELS[job.status]}
              </Text>
            </View>
            {!!job.error && (
              <Text style={styles.errorText} accessibilityRole="alert">
                {job.error}
              </Text>
            )}
            {job.status === 'queued' && (
              <Text style={styles.subText}>
                분석 요청이 접수됐어요. 분석 서버 연결을 기다리고 있어요.
              </Text>
            )}
            {job.status === 'running' && (
              <>
                <Text style={styles.subText}>
                  서버가 중단됐다면 기존 안내에 따라 10분 후 복구를 확인할 수 있어요.
                </Text>
                <Pressable
                  style={[styles.secondaryButton, busy && styles.disabled]}
                  disabled={busy}
                  onPress={() => void restoreAnalysis()}
                  accessibilityRole="button"
                >
                  <Ionicons name="refresh-outline" size={17} color={COLOR.sage} />
                  <Text style={styles.secondaryText}>중단된 요청 복구 확인</Text>
                </Pressable>
              </>
            )}
          </View>
        )}

        {!!error && (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={19} color={COLOR.danger} />
            <Text style={styles.errorText} accessibilityRole="alert">{error}</Text>
          </View>
        )}

        <Pressable
          style={styles.refreshRow}
          accessibilityRole="button"
          onPress={() => void refresh()}
        >
          <Ionicons name="refresh-outline" size={18} color={COLOR.sage} />
          <Text style={styles.refreshText}>분석 결과 새로고침</Text>
        </Pressable>

        {/* 저장된 실제 AI 누적 취향: 분석 결과가 있으면 짠! 하고 등장 */}
        <Animated.View style={[styles.card, hasResults && cardRevealStyle]}>
          <View style={styles.sectionHeading}>
            <Ionicons name="leaf-outline" size={20} color={COLOR.sage} />
            <Text style={styles.sectionTitle}>기록에서 발견한 나의 취향</Text>
          </View>
          {snapshot.ai_profile?.summary ? (
            <Text style={styles.summaryText}>{snapshot.ai_profile.summary}</Text>
          ) : (
            <Text style={styles.subText}>
              아직 누적 독서 취향 분석 결과가 없어요. 기록을 모아 분석하면 여기에 표시돼요.
            </Text>
          )}
          {preferredGenres.length > 0 && (
            <View style={styles.genreRow}>
              {preferredGenres.map((genre) => (
                <View key={genre} style={styles.genreChip}>
                  <Text style={styles.genreText}>{genre}</Text>
                </View>
              ))}
            </View>
          )}
        </Animated.View>

        {/* 개별 기록 분석 목록 */}
        <View style={styles.resultsHeader}>
          <Text style={styles.sectionTitle}>개별 독서 분석 결과</Text>
          <Text style={styles.resultCount}>{completed.length}개</Text>
        </View>
        {completed.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="book-outline" size={31} color={COLOR.sage} />
            <Text style={styles.emptyTitle}>아직 분석된 기록이 없어요</Text>
            <Text style={styles.subText}>
              기록 7개를 모아 분석하면 결과를 확인할 수 있어요.
            </Text>
          </View>
        ) : (
          completed.map((record) => {
            const title = snapshot.library.find(
              (item) => item.id === record.user_book_id,
            )?.book.title ?? '도서 정보 없음';
            return (
              <Animated.View key={record.id} style={[styles.resultCard, cardRevealStyle]}>
                <View style={styles.resultTop}>
                  <Text style={styles.resultTitle} numberOfLines={2}>{title}</Text>
                  <View style={styles.completedChip}>
                    <Text style={styles.completedText}>분석 완료</Text>
                  </View>
                </View>
                <Text style={styles.resultDate}>
                  {record.day}{record.analysis?.demo ? ' · 데모 예시' : ''}
                </Text>
                <View style={styles.separator} />
                <Text style={styles.summaryText}>
                  {record.analysis?.summary || '요약 결과가 없습니다.'}
                </Text>
                <Pressable
                  style={styles.detailButton}
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({
                      pathname: '/book/[id]',
                      params: { id: record.user_book_id },
                    })
                  }
                >
                  <Text style={styles.detailButtonText}>독후감 보기</Text>
                  <Ionicons name="chevron-forward" size={18} color={COLOR.sage} />
                </Pressable>
              </Animated.View>
            );
          })
        )}

        <Pressable
          style={styles.recommendButton}
          accessibilityRole="button"
          onPress={() => router.push('/(tabs)/recommendations')}
        >
          <Ionicons name="sparkles-outline" size={19} color={COLOR.ink} />
          <Text style={styles.primaryText}>내 취향으로 책 추천받기</Text>
        </Pressable>
      </ScrollView>
      )}

      {/* 도서 상세와 같은 둥근 하단 네비게이션 */}


      {/* 새로운 분석 결과가 도착하면 화면 중앙에 짧게 나타나는 축하 배너 */}
      <Animated.View
        pointerEvents="none"
        accessibilityLiveRegion="polite"
        style={[styles.celebrationOverlay, bannerRevealStyle]}
      >
        <View style={styles.celebrationContent}>
          <Ionicons name="sparkles" color={COLOR.accent} size={29} />
          <View style={styles.celebrationTextGroup}>
            <Text style={styles.celebrationTitle}>나의 독서 취향을 발견했어요</Text>
            <Text style={styles.celebrationCaption}>분석이 완료됐어요. 새로운 발견을 확인해 보세요.</Text>
          </View>
          <Ionicons name="sparkles-outline" color={COLOR.sage} size={22} />
        </View>
      </Animated.View>
    </View>
    </WallpaperScreen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  scroll: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 430,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 130,
    gap: 16,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 },
  iconButton: { width: 42, height: 42, borderRadius: 22, backgroundColor: COLOR.card, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: COLOR.ink, fontSize: 16, fontWeight: '700' },
  intro: { gap: 8, marginBottom: 2 },
  title: { fontSize: 25, fontWeight: '700', color: COLOR.ink },
  subtitle: { color: COLOR.brown, fontSize: 13, lineHeight: 21 },
  hero: { backgroundColor: COLOR.sage, borderRadius: 20, padding: 20, gap: 12 },
  heroEyebrow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroEyebrowText: { color: COLOR.paper, fontSize: 12, fontWeight: '700' },
  heroTitle: { color: COLOR.card, fontSize: 19, fontWeight: '700', lineHeight: 27 },
  heroBody: { color: COLOR.card, fontSize: 12, lineHeight: 21 },
  progressHeader: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  progressLabel: { color: COLOR.paper, fontSize: 12, fontWeight: '700' },
  progressTrack: { height: 8, backgroundColor: '#7D8974', borderRadius: 10, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 10, backgroundColor: '#D8DFBD' },
  heroFootnote: { fontSize: 11, color: COLOR.paper },
  card: { backgroundColor: COLOR.card, borderRadius: 20, borderWidth: 1, borderColor: COLOR.line, padding: 18, gap: 14 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { color: COLOR.ink, fontSize: 17, fontWeight: '700' },
  consentRow: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'space-between' },
  consentTextArea: { flex: 1, gap: 6 },
  consentTitle: { color: COLOR.ink, fontSize: 13, fontWeight: '700' },
  subText: { color: COLOR.brown, fontSize: 12, lineHeight: 20 },
  note: { color: COLOR.brown, fontSize: 11, lineHeight: 19 },
  primaryButton: { backgroundColor: COLOR.accent, borderRadius: 24, minHeight: 49, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  primaryText: { color: COLOR.ink, fontSize: 13, fontWeight: '700' },
  disabled: { opacity: 0.55 },
  helperText: { color: COLOR.brown, fontSize: 11, lineHeight: 19 },
  statusPill: { backgroundColor: COLOR.sageLight, borderRadius: 15, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8 },
  statusText: { color: COLOR.sage, fontSize: 12, fontWeight: '700' },
  secondaryButton: { minHeight: 44, borderRadius: 22, backgroundColor: COLOR.sageLight, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12 },
  secondaryText: { color: COLOR.sage, fontSize: 12, fontWeight: '700' },
  errorBox: { backgroundColor: '#F7E4DC', borderRadius: 12, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 9 },
  errorText: { color: COLOR.danger, fontSize: 12, lineHeight: 19, flex: 1 },
  refreshRow: { alignSelf: 'flex-end', minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 6 },
  refreshText: { color: COLOR.sage, fontSize: 12, fontWeight: '700' },
  summaryText: { color: COLOR.brown, fontSize: 13, lineHeight: 22 },
  genreRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  genreChip: { backgroundColor: COLOR.sageLight, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7 },
  genreText: { color: COLOR.sage, fontSize: 11, fontWeight: '700' },
  resultsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 5 },
  resultCount: { color: COLOR.brown, fontSize: 12 },
  resultCard: { backgroundColor: COLOR.card, borderWidth: 1, borderColor: COLOR.line, borderRadius: 18, padding: 16, gap: 12 },
  resultTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  resultTitle: { color: COLOR.ink, flex: 1, fontSize: 15, fontWeight: '700' },
  completedChip: { backgroundColor: COLOR.sageLight, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 },
  completedText: { color: COLOR.sage, fontSize: 10, fontWeight: '700' },
  resultDate: { color: COLOR.brown, fontSize: 11 },
  separator: { height: 1, backgroundColor: COLOR.line },
  detailButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, minHeight: 32 },
  detailButtonText: { color: COLOR.sage, fontSize: 12, fontWeight: '700' },
  emptyCard: { backgroundColor: COLOR.card, borderRadius: 18, alignItems: 'center', padding: 28, gap: 12 },
  emptyTitle: { color: COLOR.ink, fontSize: 15, fontWeight: '700' },
  recommendButton: { minHeight: 50, borderRadius: 25, backgroundColor: COLOR.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, marginTop: 5 },
  celebrationOverlay: {
    position: 'absolute',
    left: 16,
    right: 16,
    top: '37%',
    zIndex: 30,
    alignItems: 'center',
  },
  celebrationContent: {
    width: '100%',
    maxWidth: 390,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLOR.line,
    backgroundColor: COLOR.card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 19,
    shadowColor: COLOR.ink,
    shadowOpacity: 0.16,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  celebrationTextGroup: { flex: 1, gap: 5 },
  celebrationTitle: { color: COLOR.ink, fontSize: 16, fontWeight: '700' },
  celebrationCaption: { color: COLOR.brown, fontSize: 12, lineHeight: 18 },
  previewButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingVertical: 11, borderRadius: 16, borderWidth: 1, borderColor: COLOR.line,
    backgroundColor: COLOR.card,
  },
  previewText: { color: COLOR.sage, fontWeight: '700', fontSize: 12 },
  waitingScreen: { flex: 1, backgroundColor: 'transparent' },
  waitingContent: {
    flexGrow: 1, width: '100%', maxWidth: 430, alignSelf: 'center',
    paddingHorizontal: 22, paddingTop: 16, paddingBottom: 30,
  },
  waitingHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  waitCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 28, gap: 15 },
  waitIllustration: { width: 218, height: 190, alignItems: 'center', justifyContent: 'center', marginBottom: 5 },
  waitOuterRing: {
    position: 'absolute', width: 180, height: 180, borderRadius: 90,
    backgroundColor: '#DDE0D0',
  },
  waitBookCircle: {
    width: 124, height: 124, borderRadius: 62,
    backgroundColor: COLOR.sage, alignItems: 'center', justifyContent: 'center',
    shadowColor: COLOR.sage, shadowOpacity: 0.15, shadowRadius: 15, elevation: 5,
  },
  waitSparkleLeft: { position: 'absolute', left: 14, top: 35 },
  waitSparkleRight: { position: 'absolute', right: 13, bottom: 29 },
  previewBadge: { backgroundColor: COLOR.sageLight, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7 },
  previewBadgeText: { fontSize: 11, color: COLOR.sage, fontWeight: '700' },
  waitTitle: { color: COLOR.ink, fontSize: 22, lineHeight: 31, fontWeight: '700', textAlign: 'center' },
  waitDetail: { color: COLOR.brown, fontSize: 13, lineHeight: 22, textAlign: 'center', maxWidth: 300 },
  waitStatusRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9,
    backgroundColor: COLOR.sageLight, paddingHorizontal: 15, paddingVertical: 10, borderRadius: 22,
    marginTop: 4,
  },
  waitStatusText: { color: COLOR.sage, fontWeight: '700', fontSize: 12 },
  waitQuoteCard: {
    width: '100%', paddingHorizontal: 20, paddingVertical: 21, backgroundColor: COLOR.card,
    borderRadius: 21, alignItems: 'center', gap: 12,
    borderWidth: 1, borderColor: COLOR.line, marginTop: 14,
  },
  waitQuoteText: { fontSize: 13, lineHeight: 21, color: COLOR.brown, textAlign: 'center' },
  waitDots: { flexDirection: 'row', gap: 7, marginTop: 2 },
  waitDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLOR.line },
  waitDotActive: { width: 16, backgroundColor: COLOR.sage },
  waitActions: { gap: 11, paddingTop: 20 },
  waitFootnote: { color: COLOR.brown, fontSize: 11, lineHeight: 19, textAlign: 'center', marginBottom: 5 },
  waitMainButton: {
    minHeight: 50, borderRadius: 26, backgroundColor: COLOR.accent,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  waitMainButtonText: { color: COLOR.ink, fontSize: 13, fontWeight: '700' },
  waitRefreshButton: {
    minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  waitRefreshText: { color: COLOR.sage, fontSize: 12, fontWeight: '700' },
});
