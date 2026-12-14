export type ReadingStatus = 'reading' | 'completed' | 'want';
export type Book = {
  isbn: string;
  title: string;
  author: string;
  publisher: string;
  published: string;
  description: string;
  thumbnail: string;
  genre: string;
  pages: number | null;
  color?: string;
};
export type ShelfBook = {
  id: string;
  book: Book;
  status: ReadingStatus;
  current_page: number;
  total_pages: number | null;
};
export type Analysis = {
  summary: string;
  preferred_genres: string[];
  evidence: string;
  demo?: boolean;
  model_result?: import('./model-contract').ReviewAnalysis;
  window_id?: string;
  api_result?: Record<string, unknown>;
};
export const REFLECTIONS_PER_PAGE = 5;

export type Reflection = {
  id: string;
  user_book_id: string;
  day: string;
  body: string;
  rating: number;
  start_page: number;
  end_page: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  analysis: Analysis | null;
  error: string | null;
  version: number;
  created_at?: string | null;
};
export type Recommendation = { book: Book; reason: string };
export type Profile = {
  name: string;
  age_range: string;
  gender: string;
  favorite_genres: string[];
  ai_consent: boolean;
};
export type AIJob = {
  id: string;
  kind: 'analysis' | 'recommendation';
  status: 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';
  error: string | null;
  output: Record<string, any> | null;
  created_at: string;
  finished_at: string | null;
};
export type Snapshot = {
  recommendation_prompt_job?: string | null;
  ai_jobs?: AIJob[];
  ai_profile?: { user_id: string; summary: string } | null;
  model_runs?: import('./model-contract').ModelRun[];
  profile: Profile;
  library: ShelfBook[];
  reflections: Reflection[];
  recommendations: Recommendation[];
};
export const emptyProfile: Profile = {
  name: '',
  age_range: '',
  gender: '',
  favorite_genres: [],
  ai_consent: false,
};
export const genres = [
  '소설',
  '에세이·수필',
  '시·희곡',
  '경제·경영',
  '인문·철학',
  '심리',
  '사회·정치',
  '역사·문화',
  '과학',
  '건강·의학',
  '육아·생활',
  '예술·취미',
];
export const statusLabels: Record<ReadingStatus, string> = {
  reading: '읽는 중',
  completed: '완독',
  want: '읽고 싶은',
};
export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function validateReflection(
  v: { day: string; body: string; rating: number; start_page: number; end_page: number },
  total: number | null,
) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(v.day) ||
    Number.isNaN(Date.parse(v.day)) ||
    new Date(v.day).toISOString().slice(0, 10) !== v.day ||
    v.day > today()
  )
    throw new Error('오늘 또는 이전의 올바른 날짜를 입력해 주세요.');
  if (v.body.trim().length < 10 || v.body.length > 5000)
    throw new Error('독서 기록은 10~5,000자로 작성해 주세요.');
  if (!Number.isInteger(v.rating) || v.rating < 1 || v.rating > 5)
    throw new Error('별점을 선택해 주세요.');
  if (
    ![v.start_page, v.end_page].every(Number.isInteger) ||
    v.start_page < 0 ||
    v.end_page < v.start_page ||
    v.end_page > 100000 ||
    (total !== null && v.end_page > total)
  )
    throw new Error('읽은 페이지 범위를 확인해 주세요.');
}
export function readingStats(s: Snapshot) {
  const counts: Record<string, number> = {};
  s.library
    .filter((b) => b.status !== 'want')
    .forEach((b) => {
      if (b.book.genre && b.book.genre !== '미분류')
        counts[b.book.genre] = (counts[b.book.genre] || 0) + 1;
    });
  const liked = new Set(s.profile.favorite_genres);
  s.reflections
    .filter((r) => r.status === 'completed' && r.analysis)
    .forEach((r) => r.analysis!.preferred_genres.forEach((g) => liked.add(g)));
  return {
    counts: Object.entries(counts).sort((a, b) => b[1] - a[1]),
    liked: [...liked],
    completed: s.library.filter((b) => b.status === 'completed').length,
    analyzed: s.reflections.filter((r) => r.status === 'completed').length,
  };
}
