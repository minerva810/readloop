import type { Snapshot } from '../domain';
import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';

export type AchievementId =
  | 'first_book'
  | 'five_books'
  | 'ten_books'
  | 'first_finish'
  | 'three_finishes'
  | 'first_record'
  | 'five_records'
  | 'ten_records'
  | 'first_analysis';

type AchievementMetric = 'books' | 'finishes' | 'records' | 'analyses';

export type AchievementDefinition = {
  id: AchievementId;
  title: string;
  description: string;
  target: number;
  metric: AchievementMetric;
  icon: ComponentProps<typeof Ionicons>['name'];
};

// To add more achievements later, add a definition here and register its
// optional image in achievement-images.ts. No profile-page edits are needed.
export const ACHIEVEMENTS: readonly AchievementDefinition[] = [
  { id: 'first_book', title: '첫 번째 책', description: '나의 서재에 책 1권을 담아요.', target: 1, metric: 'books', icon: 'book-outline' },
  { id: 'five_books', title: '책 수집가', description: '나의 서재에 책 5권을 담아요.', target: 5, metric: 'books', icon: 'library-outline' },
  { id: 'ten_books', title: '작은 서재', description: '나의 서재에 책 10권을 담아요.', target: 10, metric: 'books', icon: 'albums-outline' },
  { id: 'first_finish', title: '첫 완독', description: '책 1권을 완독해요.', target: 1, metric: 'finishes', icon: 'checkmark-circle-outline' },
  { id: 'three_finishes', title: '꾸준한 독자', description: '책 3권을 완독해요.', target: 3, metric: 'finishes', icon: 'ribbon-outline' },
  { id: 'first_record', title: '첫 독서 기록', description: '첫 번째 독서 기록을 남겨요.', target: 1, metric: 'records', icon: 'create-outline' },
  { id: 'five_records', title: '기록의 습관', description: '독서 기록 5개를 남겨요.', target: 5, metric: 'records', icon: 'pencil-outline' },
  { id: 'ten_records', title: '생각의 수집가', description: '독서 기록 10개를 남겨요.', target: 10, metric: 'records', icon: 'journal-outline' },
  { id: 'first_analysis', title: '취향의 발견', description: '첫 번째 AI 독서 분석을 완료해요.', target: 1, metric: 'analyses', icon: 'sparkles-outline' },
];

export type AchievementProgress = AchievementDefinition & {
  current: number;
  unlocked: boolean;
  ratio: number;
};

// Badges intentionally reflect current data; earned-at timestamps and permanent
// ownership need a separate server-side implementation when the reward system ships.
export function getAchievementProgress(snapshot: Snapshot): AchievementProgress[] {
  const metrics: Record<AchievementMetric, number> = {
    books: snapshot.library.length,
    finishes: snapshot.library.filter((book) => book.status === 'completed').length,
    records: snapshot.reflections.length,
    analyses: snapshot.reflections.filter((record) => record.status === 'completed' && !!record.analysis).length,
  };
  if (metrics.analyses === 0 && snapshot.ai_profile?.summary?.trim()) metrics.analyses = 1;

  return ACHIEVEMENTS.map((achievement) => {
    const current = metrics[achievement.metric];
    return {
      ...achievement,
      current,
      unlocked: current >= achievement.target,
      ratio: Math.min(1, current / achievement.target),
    };
  });
}
