
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatAspectLabels } from '../../aspect-labels';
import { ScrollableProfileTopBar } from '../../components/ProfileButton';
import { WallpaperScreen } from '../../components/WallpaperScreen';
import type { Snapshot } from '../../domain';
import { useReadLoop } from '../../store';

const C = {
  card: '#FFF9F0',
  ink: '#493326',
  muted: '#89654C',
  sage: '#59634F',
  sageLight: '#E0E3D2',
  orange: '#D99560',
  border: '#E5D5C5',
};

type PreferenceResult = {
  liked: string[];
  disliked: string[];
  summary: string;
};

// 저장된 분석 결과만 읽고, 없는 값은 추측하지 않습니다.
function asObject(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function strings(value: unknown, format: (text: string) => string = (text) => text): string[] {
  if (!Array.isArray(value)) return [];

  return [...new Set(
    value
      .filter((v): v is string => typeof v === 'string')
      .map((v) => format(v.trim()))
      .filter(Boolean)
  )];
}

function readPreference(value: unknown): PreferenceResult | null {
  const root = asObject(value);
  const nested = asObject(root?.output);

  const profile =
    asObject(root?.batch_summary) ??
    asObject(nested?.batch_summary) ??
    asObject(root?.preference_profile) ??
    asObject(nested?.preference_profile);

  if (!profile) return null;

  return {
    liked: strings(profile.preferred_aspects, formatAspectLabels),
    disliked: strings(profile.disliked_aspects, formatAspectLabels),
    summary:
      typeof profile.summary === 'string'
        ? profile.summary.trim()
        : '',
  };
}

function latestPreference(snapshot: Snapshot): PreferenceResult | null {
  // 실제 서버 분석 결과를 우선 사용합니다.
  const jobs = [...(snapshot.ai_jobs ?? [])]
    .filter(
      (job) =>
        job.kind === 'analysis' &&
        job.status === 'succeeded'
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  for (const job of jobs) {
    const result = readPreference(job.output);

    if (result && (result.liked.length || result.disliked.length)) {
      return result;
    }
  }

  // 저장된 모델 실행 결과도 확인합니다.
  const runs = [...(snapshot.model_runs ?? [])]
    .filter((run) => run.status === 'completed')
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  for (const run of runs) {
    const result = readPreference(run.output);

    // 체험 모드의 빈 분석값은 실제 취향으로 표시하지 않습니다.
    if (result && (result.liked.length || result.disliked.length)) {
      return result;
    }
  }

  return null;
}

function favoriteGenres(
  snapshot: Snapshot
): { items: string[]; note: string } {
  // 1순위: 개별 독서 기록의 AI 분석 결과
  const analyzed = strings(
    snapshot.reflections
      .filter(
        (record) =>
          record.status === 'completed' &&
          !!record.analysis
      )
      .flatMap(
        (record) => record.analysis?.preferred_genres ?? []
      )
  );

  if (analyzed.length) {
    return {
      items: analyzed.slice(0, 6),
      note: '독서 기록의 AI 분석 결과를 기준으로 표시해요.',
    };
  }

  // 2순위: 독서 기록을 작성한 책의 장르
  const booksWithRecords = new Set(
    snapshot.reflections.map((record) => record.user_book_id)
  );

  const counts = new Map<string, number>();

  snapshot.library.forEach((row) => {
    if (!booksWithRecords.has(row.id)) return;

    const genre = row.book.genre?.trim();

    if (!genre || genre === '미분류') return;

    counts.set(genre, (counts.get(genre) ?? 0) + 1);
  });

  if (counts.size) {
    const items = [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([genre]) => genre)
      .slice(0, 6);

    return {
      items,
      note: '독서 기록을 작성한 책의 장르를 기준으로 표시해요.',
    };
  }

  // 3순위: 회원가입 당시 설정한 선호 장르
  const selected = strings(snapshot.profile.favorite_genres);

  return {
    items: selected.slice(0, 6),
    note: selected.length
      ? '기록 기반 통계가 없어 초기 취향 설정을 보여줘요.'
      : '',
  };
}

// 저장된 AI 요약에서 첫 문장만 사용합니다.
function firstSentence(value: string): string {
  const text = value.replace(/\s+/g, ' ').trim();
  const match = text.match(/^.*?[.!?](?=\s|$)/);

  return match ? match[0] : text;
}

function ChipList({
  items,
  empty,
  subtle = false,
}: {
  items: string[];
  empty: string;
  subtle?: boolean;
}) {
  if (!items.length) {
    return <Text style={s.empty}>{empty}</Text>;
  }

  return (
    <View style={s.chips}>
      {items.map((item) => (
        <View
          key={item}
          style={[s.chip, subtle && s.chipSubtle]}
        >
          <Text
            style={[
              s.chipText,
              subtle && s.chipTextSubtle,
            ]}
          >
            {item}
          </Text>
        </View>
      ))}
    </View>
  );
}

export default function PortfolioScreen() {
  const { snapshot } = useReadLoop();

  const genres = useMemo(
    () => favoriteGenres(snapshot),
    [snapshot]
  );

  const preference = useMemo(
    () => latestPreference(snapshot),
    [snapshot]
  );

  const rawSummary =
    snapshot.ai_profile?.summary?.trim() ||
    preference?.summary ||
    '';

  const summary = firstSentence(rawSummary);

  const recordedBooks = new Set(
    snapshot.reflections.map((record) => record.user_book_id)
  ).size;

  const analyzedCount = snapshot.reflections.filter(
    (record) =>
      record.status === 'completed' &&
      !!record.analysis
  ).length;

  const name = snapshot.profile.name?.trim() || '독서 친구';

  return (
    <WallpaperScreen>
      <SafeAreaView edges={['top']} style={s.safe}>
        <ScrollView
          style={s.scroll}
          contentContainerStyle={s.content}
          showsVerticalScrollIndicator={false}
        >
          <ScrollableProfileTopBar />

          {/* 상단 헤더 */}
          <View style={s.header}>
            <Pressable
            onPress={() => router.navigate('/(tabs)/profile')}
            accessibilityRole="button"
            accessibilityLabel="마이페이지로 돌아가기"
            style={s.backButton}
            >
              <Ionicons
              name="chevron-back"
              size={23}
              color={C.sage}
              />
              </Pressable>

            <Text style={s.headerTitle}>
              나의 독서 프로필
            </Text>
          </View>

          {/* 프로필 소개 */}
          <View style={s.hero}>
            <Text style={s.eyebrow}>
              MY READING PROFILE
            </Text>

            <Text style={s.heroTitle}>
              {name}님의 독서 취향
            </Text>

            <Text style={s.description}>
              그동안 남긴 독서 기록을 모아
              나만의 취향을 살펴봐요.
            </Text>

            <View style={s.heroDivider} />

            <Text style={s.heroCaption}>
              기록한 책 {recordedBooks}권
              {'  ·  '}
              독서 기록 {snapshot.reflections.length}개
              {'  ·  '}
              AI 분석 완료 {analyzedCount}개
            </Text>
          </View>

          {/* 1. 좋아하는 장르 */}
          <View style={s.card}>
            <View style={s.cardHeader}>
              <View style={s.iconBadge}>
                <Ionicons
                  name="bookmarks-outline"
                  size={21}
                  color={C.sage}
                />
              </View>

              <Text style={s.cardTitle}>
                좋아하는 장르
              </Text>
            </View>

            <ChipList
              items={genres.items}
              empty="장르를 표시할 독서 기록이 아직 없어요."
            />

            {!!genres.note && (
              <Text style={s.caption}>
                {genres.note}
              </Text>
            )}
          </View>

          {/* 2. 선호 요소 */}
          <View style={s.card}>
            <View style={s.cardHeader}>
              <View style={s.iconBadge}>
                <Ionicons
                  name="heart-outline"
                  size={21}
                  color={C.sage}
                />
              </View>

              <Text style={s.cardTitle}>
                선호 요소
              </Text>
            </View>

            <ChipList
              items={preference?.liked ?? []}
              empty="아직 AI가 확인한 선호 요소가 없어요."
            />

            <Text style={s.caption}>
              AI가 독서 기록에서 발견한 선호 요소예요.
            </Text>
          </View>

          {/* 3. 비선호 요소 */}
          <View style={s.card}>
            <View style={s.cardHeader}>
              <View style={s.iconBadge}>
                <Ionicons
                  name="remove-circle-outline"
                  size={21}
                  color={C.muted}
                />
              </View>

              <Text style={s.cardTitle}>
                비선호 요소
              </Text>
            </View>

            <ChipList
              items={preference?.disliked ?? []}
              empty="아직 AI가 확인한 비선호 요소가 없어요."
              subtle
            />

            <Text style={s.caption}>
              AI가 독서 기록에서 발견한 비선호 요소예요.
            </Text>
          </View>

          {/* 4. LLM 요약 */}
          <View style={s.summaryCard}>
            <View style={s.cardHeader}>
              <Ionicons
                name="sparkles-outline"
                size={22}
                color={C.orange}
              />

              <Text style={s.cardTitle}>
                LLM 한 줄 요약
              </Text>
            </View>

            <Text
              style={
                summary
                  ? s.summaryText
                  : s.empty
              }
            >
              {summary ||
                '아직 생성된 종합 독서 취향 요약이 없어요.'}
            </Text>

            <Text style={s.caption}>
              저장된 AI 종합 분석의 첫 문장을 보여줘요.
            </Text>
          </View>

          {/* AI 분석 연결 */}
          <Pressable
            onPress={() => router.push('/analysis')}
            accessibilityRole="button"
            style={s.actionButton}
          >
            <Text style={s.actionText}>
              {summary || preference
                ? 'AI 분석 결과 자세히 보기'
                : '독서 기록 AI 분석하러 가기'}
            </Text>

            <Ionicons
              name="arrow-forward"
              size={18}
              color={C.ink}
            />
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </WallpaperScreen>
  );
}

const s = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: 'transparent',
  },

  scroll: {
    flex: 1,
    backgroundColor: 'transparent',
  },

  content: {
    width: '100%',
    maxWidth: 430,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 130,
    gap: 14,
  },

  header: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },

  backButton: {
    width: 34,
    paddingVertical: 7,
  },

  headerTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: C.ink,
  },

  hero: {
    backgroundColor: C.card,
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 22,
    padding: 23,
    gap: 11,
  },

  eyebrow: {
    color: C.sage,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
  },

  heroTitle: {
    color: C.ink,
    fontSize: 23,
    lineHeight: 32,
    fontWeight: '700',
  },

  description: {
    color: C.muted,
    fontSize: 13,
    lineHeight: 21,
  },

  heroDivider: {
    height: 1,
    backgroundColor: C.border,
    marginTop: 3,
  },

  heroCaption: {
    color: C.sage,
    fontSize: 11,
    lineHeight: 18,
  },

  card: {
    padding: 19,
    borderRadius: 19,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    gap: 13,
  },

  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.sageLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  cardTitle: {
    color: C.ink,
    fontSize: 16,
    fontWeight: '700',
    flexShrink: 1,
  },

  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },

  chip: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: C.sageLight,
  },

  chipSubtle: {
    backgroundColor: '#EFE7DC',
  },

  chipText: {
    color: C.sage,
    fontSize: 12,
    fontWeight: '700',
  },

  chipTextSubtle: {
    color: C.muted,
  },

  caption: {
    color: C.muted,
    fontSize: 11,
    lineHeight: 17,
  },

  empty: {
    color: C.muted,
    fontSize: 13,
    lineHeight: 22,
  },

  summaryCard: {
    padding: 20,
    borderRadius: 19,
    backgroundColor: '#FAF3E7',
    borderWidth: 1,
    borderColor: C.border,
    gap: 14,
  },

  summaryText: {
    color: C.ink,
    fontSize: 16,
    lineHeight: 27,
    fontWeight: '600',
  },

  actionButton: {
    backgroundColor: C.orange,
    borderRadius: 25,
    paddingVertical: 15,
    paddingHorizontal: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },

  actionText: {
    color: C.ink,
    fontSize: 13,
    fontWeight: '700',
  },
});
