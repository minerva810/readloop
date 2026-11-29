import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import type { Snapshot } from '../domain';

/**
 * 이미지 배치 순서: 왼쪽 위 1.png -> 오른쪽 아래 9.png
 * 경로는 src/components/AchievementImageSection.tsx 기준입니다.
 * 모든 PNG는 assets/images/badges/ 폴더에 넣어 주세요.
 */

type Achievement = {
  id: number;
  name: string;
  condition: string;
  image: ImageSourcePropType;
  achieved: (snapshot: Snapshot) => boolean;
};

type ReflectionWithTime = Snapshot['reflections'][number] & {
  created_at?: string | null;
};

const countCompleted = (s: Snapshot) =>
  s.library.filter((book) => book.status === 'completed').length;

/** 지난 기록 중 어느 시점이든 7일 연속 작성했다면 달성. 같은 날짜의 중복 기록은 1일로 계산. */
export function hasSevenDayReadingStreak(s: Snapshot): boolean {
  const uniqueDays = [...new Set(s.reflections.map((r) => r.day))]
    .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day)))
    .map((day) => Date.parse(`${day}T00:00:00Z`))
    .filter(Number.isFinite)
    .sort((a, b) => a - b);

  let consecutive = 0;
  let previous: number | undefined;
  for (const day of uniqueDays) {
    consecutive = previous !== undefined && day - previous === 86_400_000
      ? consecutive + 1
      : 1;
    if (consecutive >= 7) return true;
    previous = day;
  }
  return false;
}

/** 완독 상태인 서로 다른 장르의 책이 최소 5권 있어야 합니다. */
export function hasFiveCompletedGenres(s: Snapshot): boolean {
  const genres = new Set(
    s.library
      .filter((book) => book.status === 'completed')
      .map((book) => (book.book.genre || '').trim())
      .filter((genre) => genre.length > 0 && genre !== '미분류'),
  );
  return genres.size >= 5;
}

/**
 * 작성 시간이 제공된 기록만 집계합니다.
 * day('YYYY-MM-DD')는 실제 작성 시각이 아니므로 심야 배지 계산에 사용하지 않습니다.
 * Supabase snapshot이 created_at을 ISO8601(+00:00 또는 Z 등)으로 전달해야 합니다.
 * KST(UTC+9) 22:00~23:59에 작성한 기록을 집계합니다.
 */
export function countLateNightRecords(s: Snapshot): number {
  return s.reflections.filter((r) => {
    const createdAt = (r as ReflectionWithTime).created_at;
    if (!createdAt || !/(?:Z|[+-]\d{2}:\d{2})$/i.test(createdAt)) return false;
    const utcTimestamp = Date.parse(createdAt);
    if (!Number.isFinite(utcTimestamp)) return false;
    const koreaHour = new Date(utcTimestamp + 9 * 60 * 60 * 1000).getUTCHours();
    return koreaHour >= 22;
  }).length;
}

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: 1,
    name: '독서의 첫걸음',
    condition: '첫 독서 기록 작성',
    image: require('../../assets/images/badges/badge_1.png'),
    achieved: (s) => s.reflections.length >= 1,
  },
  {
    id: 2,
    name: '차곡차곡',
    condition: '내 서재에 도서 10권 등록',
    image: require('../../assets/images/badges/badge_2.png'),
    achieved: (s) => s.library.length >= 10,
  },
  {
    id: 3,
    name: '꾸준한 독서가',
    condition: '7일 연속 독서 기록 작성',
    image: require('../../assets/images/badges/badge_3.png'),
    achieved: hasSevenDayReadingStreak,
  },
  {
    id: 4,
    name: '독서가 일상이 되다',
    condition: '누적 독서 기록 30회 작성',
    image: require('../../assets/images/badges/badge_4.png'),
    achieved: (s) => s.reflections.length >= 30,
  },
  {
    id: 5,
    name: '독서 탐험가',
    condition: '서로 다른 장르의 도서 5권 완독',
    image: require('../../assets/images/badges/badge_5.png'),
    achieved: hasFiveCompletedGenres,
  },
  {
    id: 6,
    name: '생각의 씨앗',
    condition: '독서 기록 분석 최초 완료',
    image: require('../../assets/images/badges/badge_6.png'),
    achieved: (s) => s.reflections.some((r) => r.status === 'completed' && !!r.analysis),
  },
  {
    id: 7,
    name: '책과 친해진 여우',
    condition: '도서 10권 완독',
    image: require('../../assets/images/badges/badge_7.png'),
    achieved: (s) => countCompleted(s) >= 10,
  },
  {
    id: 8,
    name: '심야의 독서가',
    condition: '오후 10시 이후 독서 기록 5회 작성',
    image: require('../../assets/images/badges/badge_8.png'),
    achieved: (s) => countLateNightRecords(s) >= 5,
  },
  {
    id: 9,
    name: '독서 마스터',
    condition: '도서 50권 완독',
    image: require('../../assets/images/badges/badge_9.png'),
    achieved: (s) => countCompleted(s) >= 50,
  },
];

/** 3×3 고정 그리드. 미획득 배지도 자리를 유지하고 흐리게 표시합니다. */
export function AchievementImageSection({ snapshot }: { snapshot: Snapshot }) {
  const count = ACHIEVEMENTS.filter((item) => item.achieved(snapshot)).length;
  const timestampAvailable = snapshot.reflections.some(
    (r) => !!(r as ReflectionWithTime).created_at,
  );

  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <Text style={styles.title}>나의 업적 배지</Text>
        <Text style={styles.count}>{count} / 9</Text>
      </View>
      <Text style={styles.subtitle}>독서의 순간을 모아 배지를 완성해 보세요.</Text>

      <View style={styles.grid}>
        {ACHIEVEMENTS.map((item) => {
          const earned = item.achieved(snapshot);
          return (
            <View
              key={item.id}
              style={[styles.tile, earned && styles.earnedTile]}
              accessible
              accessibilityLabel={`${item.name}. ${item.condition}. ${earned ? '획득' : '미획득'}`}
            >
              <View style={styles.imageFrame}>
                <Image
                  source={item.image}
                  resizeMode="contain"
                  style={[styles.badgeImage, !earned && styles.lockedImage]}
                />
                {!earned && (
                  <View style={styles.lockMarker}>
                    <Text style={styles.lockText}>🔒</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.name, !earned && styles.lockedText]} numberOfLines={2}>
                {item.name}
              </Text>
              <Text style={styles.condition} numberOfLines={3}>{item.condition}</Text>
            </View>
          );
        })}
      </View>

      {!timestampAvailable && (
        <Text style={styles.notice}>
          ※ 8번 심야 배지의 정확한 집계를 위해서는 서버에서 기록 생성 시각(created_at)을 전달해야 합니다.
        </Text>
      )}
    </View>
  );
}

// 예전 컴포넌트 이름으로도 가져올 수 있도록 별칭을 제공합니다.
export { AchievementImageSection as AchievementSection };

const COLOR = {
  paper: '#F5E9D8',
  card: '#FFF9F0',
  ink: '#493326',
  brown: '#89654C',
  sage: '#59634F',
  accent: '#D99560',
  line: '#E5D5C5',
};

const styles = StyleSheet.create({
  section: {
    backgroundColor: COLOR.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLOR.line,
    padding: 14,
    marginVertical: 12,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { color: COLOR.ink, fontSize: 17, fontWeight: '700' },
  count: { color: COLOR.sage, fontSize: 13, fontWeight: '700' },
  subtitle: { color: COLOR.brown, fontSize: 11, marginTop: 5, marginBottom: 15 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  tile: {
    width: '32%',
    alignItems: 'center',
    backgroundColor: COLOR.paper,
    borderRadius: 13,
    paddingHorizontal: 3,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: COLOR.line,
    gap: 4,
  },
  earnedTile: { backgroundColor: COLOR.card, borderColor: COLOR.accent },
  imageFrame: {
    width: '100%',
    height: 76,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeImage: { width: 72, height: 72 },
  lockedImage: { opacity: 0.3 },
  lockMarker: {
    position: 'absolute',
    right: 2,
    bottom: 0,
    backgroundColor: COLOR.card,
    borderRadius: 11,
    width: 21,
    height: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockText: { fontSize: 12 },
  name: {
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    color: COLOR.ink,
    minHeight: 28,
    lineHeight: 14,
  },
  lockedText: { color: COLOR.brown },
  condition: {
    fontSize: 9,
    textAlign: 'center',
    color: COLOR.brown,
    lineHeight: 13,
    minHeight: 39,
  },
  notice: { color: COLOR.brown, fontSize: 10, lineHeight: 16, marginTop: 13 },
});
