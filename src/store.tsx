import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Book, emptyProfile, Profile, Reflection, Snapshot, validateReflection } from './domain';
import { demoBooks, demoRecommendations, initialDemo } from './demo';
import { mockRun, runStatus, MockScenario, ModelInput, ModelRun } from './model-contract';
import { call, configured, supabase } from './client';
const DEMO_KEY = 'readloop.demo.v2';
const ONBOARDING_PENDING = 'readloop_initial_preferences_pending';
async function clearDrafts() {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('readloop.draft.'));
  if (keys.length) await AsyncStorage.multiRemove(keys);
}
const blank = (): Snapshot => ({
  profile: { ...emptyProfile },
  library: [],
  reflections: [],
  recommendations: [],
  model_runs: [],
});
type State = {
  snapshot: Snapshot;
  ready: boolean;
  demo: boolean;
  signedIn: boolean;
  requiresOnboarding: boolean;
  busy: boolean;
  error: string;
  clearError: () => void;
  refresh: () => Promise<void>;
  enterDemo: () => Promise<void>;
  authenticate: (email: string, password: string, signup: boolean) => Promise<string>;
  logout: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
  search: (q: string) => Promise<Book[]>;
  mutate: (action: string, payload?: Record<string, unknown>) => Promise<any>;
};
const Context = createContext<State>(null!);
export const useReadLoop = () => useContext(Context);
export function ReadLoopProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<Snapshot>(blank);
  const [ready, setReady] = useState(false),
    [demo, setDemo] = useState(false),
    [signedIn, setSignedIn] = useState(false),
    [onboardingPending, setOnboardingPending] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const stateRef = useRef(snapshot);
  stateRef.current = snapshot;
  const authenticating = useRef(false);
  const lock = useRef(false),
    generation = useRef(0);
  async function loadLive() {
    const g = generation.current;
    const value = await call<Snapshot>('snapshot');
    if (g === generation.current) setSnapshot(value);
  }
  useEffect(() => {
    if (!supabase) {
      setReady(true);
      return;
    }
    let active = true;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'SIGNED_OUT') {
        void clearDrafts().catch(() => {});
        generation.current++;
        setSignedIn(false);
        setOnboardingPending(false);
        setSnapshot(blank());
      } else if (session && event !== 'INITIAL_SESSION' && !authenticating.current) {
        setOnboardingPending(session.user.user_metadata[ONBOARDING_PENDING] === true);
        setSignedIn(true);
      }
    });
    supabase.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (error) throw error;
        if (active && data.session) {
          const restoreGeneration = generation.current;
          await loadLive();
          if (!active || restoreGeneration !== generation.current) return;
          setOnboardingPending(data.session.user.user_metadata[ONBOARDING_PENDING] === true);
          setSignedIn(true);
        }
      })
      .catch(() => setError('계정을 불러오지 못했어요. 다시 로그인해 주세요.'))
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);
  const hasActiveJobs = snapshot.ai_jobs?.some(
    (j) => j.status === 'queued' || j.status === 'running',
  );
  useEffect(() => {
    if (demo || !signedIn || !hasActiveJobs) return;
    let disposed = false,
      timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        await loadLive();
      } catch {
        /* Keep saved results; manual refresh reports network errors. */
      }
      if (!disposed) timer = setTimeout(poll, 6000);
    };
    timer = setTimeout(poll, 4000);
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [demo, signedIn, hasActiveJobs]);
  async function enterDemo() {
    generation.current++;
    const saved = await AsyncStorage.getItem(DEMO_KEY);
    let value: Snapshot;
    try {
      value = saved ? JSON.parse(saved) : initialDemo();
    } catch {
      value = initialDemo();
    }
    setSnapshot(value);
    setDemo(true);
    setSignedIn(true);
    setError('');
  }
  async function authenticate(email: string, password: string, signup: boolean) {
    if (!configured) throw new Error('현재 데모 환경입니다. 아래 체험 버튼으로 시작해 주세요.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      throw new Error('이메일 주소를 확인해 주세요.');
    if (password.length < 8) throw new Error('비밀번호는 8자 이상으로 입력해 주세요.');
    authenticating.current = true;
    try {
      const result = signup
        ? await supabase!.auth.signUp({
            email: email.trim(),
            password,
            options: { data: { [ONBOARDING_PENDING]: true } },
          })
        : await supabase!.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error)
        throw new Error(
          signup
            ? '가입하지 못했어요. 기존 계정 여부와 비밀번호를 확인해 주세요.'
            : '로그인하지 못했어요. 이메일·비밀번호와 이메일 인증 여부를 확인해 주세요.',
        );
      const session = result.data.session;
      if (!session)
        return '이메일을 확인해 가입 인증을 완료한 뒤 로그인해 주세요. 이미 가입한 주소라면 로그인을 이용해 주세요.';
      const signingInGeneration = ++generation.current;
      await loadLive();
      if (signingInGeneration !== generation.current) return '';
      setDemo(false);
      setOnboardingPending(session.user.user_metadata[ONBOARDING_PENDING] === true);
      setSignedIn(true);
      return '';
    } finally {
      authenticating.current = false;
    }
  }
  async function completeOnboarding() {
    if (!onboardingPending || demo || !supabase) return;
    const { error } = await supabase.auth.updateUser({ data: { [ONBOARDING_PENDING]: false } });
    if (error) throw new Error('초기 설정 완료 상태를 저장하지 못했어요. 다시 시도해 주세요.');
    setOnboardingPending(false);
  }
  async function logout() {
    await clearDrafts();
    generation.current++;
    if (!demo && supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) throw new Error('로그아웃에 실패했어요. 다시 시도해 주세요.');
    }
    setDemo(false);
    setSignedIn(false);
    setSnapshot(blank());
    setError('');
  }
  async function refresh() {
    try {
      if (!demo) await loadLive();
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function search(q: string) {
    if (demo)
      return demoBooks.filter((b) =>
        `${b.title} ${b.author} ${b.isbn}`.toLowerCase().replace(/\s/g, '').includes(q.toLowerCase().replace(/\s/g, '')),
      );
    return call<Book[]>('search', { query: q });
  }
  async function mutate(action: string, p: Record<string, unknown> = {}) {
    if (lock.current) throw new Error('이전 작업이 끝날 때까지 잠시 기다려 주세요.');
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      if (['clear-data', 'delete-account'].includes(action)) await clearDrafts();
      if (action === 'delete-reflection') {
        const keys = (await AsyncStorage.getAllKeys()).filter(
          (k) => k.startsWith('readloop.draft.') && k.endsWith(`.${p.id}`),
        );
        if (keys.length) await AsyncStorage.multiRemove(keys);
      }
      if (!demo) {
        const result = await call<any>(action, p);
        if (action === 'delete-account') {
          await supabase!.auth.signOut({ scope: 'local' });
          setSignedIn(false);
          setSnapshot(blank());
        } else await loadLive();
        return result;
      }
      if (action === 'add-manual-book') {
        const info = p.book as { title: string; author: string };
        if (!info.title.trim() || !info.author.trim())
          throw new Error('책 제목과 저자를 입력해 주세요.');
        p = {
          book: {
            ...info,
            isbn: 'manual-' + Date.now(),
            publisher: '직접 등록',
            published: '',
            description: '',
            thumbnail: '',
            genre: '미분류',
            pages: null,
          },
        };
        action = 'add-book';
      }
      const next: Snapshot = JSON.parse(JSON.stringify(stateRef.current));
      let result: any;
      if (action === 'add-book') {
        const book = p.book as Book;
        let row = next.library.find((x) => x.book.isbn === book.isbn);
        if (!row) {
          row = {
            id: `shelf-${Date.now()}`,
            book,
            status: 'want',
            current_page: 0,
            total_pages: book.pages,
          };
          next.library.push(row);
        }
        result = row;
      } else if (action === 'save-reflection') {
        const row = next.library.find((b) => b.id === p.user_book_id);
        if (!row) throw new Error('책을 찾을 수 없어요.');
        const old = next.reflections.find((r) => r.id === p.id);
        if (old && ['completed', 'processing'].includes(old.status))
          throw new Error('분석이 시작된 기록은 수정할 수 없어요. 새 기록을 작성해 주세요.');
        const input = p as unknown as Reflection;
        const total = p.total_pages == null ? null : Number(p.total_pages);
        validateReflection(input, total);
        const reflection: Reflection = {
          id: old?.id || `reflection-${Date.now()}`,
          user_book_id: row.id,
          day: input.day,
          body: input.body.trim(),
          rating: input.rating,
          start_page: input.start_page,
          end_page: input.end_page,
          status: 'pending',
          analysis: null,
          error: null,
          version: (old?.version || 0) + 1,
          created_at: old ? old.created_at : new Date().toISOString(),
        };
        next.reflections = next.reflections
          .filter((r) => r.id !== reflection.id)
          .concat(reflection);
        if (p.genre) row.book.genre = String(p.genre);
        row.total_pages = total;
        row.current_page = Math.max(
          ...next.reflections.filter((r) => r.user_book_id === row.id).map((r) => r.end_page),
          0,
        );
        row.status = total && row.current_page >= total ? 'completed' : 'reading';
        result = reflection;
      } else if (action === 'analyze-window') {
        if (!next.profile.ai_consent) throw new Error('분석 이용 동의를 확인해 주세요.');
        const previous = p.retry_id
          ? (next.model_runs || []).find(
              (r) => r.id === p.retry_id && ['partial', 'failed'].includes(r.status),
            )
          : undefined;
        if (p.retry_id && !previous) throw new Error('다시 처리할 실행을 찾을 수 없어요.');
        const records = previous
          ? previous.input.reviews.map((source) => {
              const r = next.reflections.find((r) => r.id === source.review_id);
              if (
                !r ||
                r.body.trim() !== source.review ||
                r.rating !== source.rating ||
                r.day !== source.date ||
                Math.max(1, r.start_page) !== source.page_range.start ||
                r.end_page !== source.page_range.end ||
                r.status === 'processing' ||
                (r.status === 'completed' && r.analysis?.window_id !== previous.id)
              )
                throw new Error('원본이 변경됐어요. 새 묶음으로 분석해 주세요.');
              return r;
            })
          : next.reflections
              .filter((r) => ['pending', 'failed'].includes(r.status))
              .sort((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id))
              .slice(0, 7);
        const input: ModelInput = previous?.input || {
          user_id: 'demo-user',
          window_id: 'demo-window-' + Date.now(),
          reviews: records.map((r) => {
            const book = next.library.find((b) => b.id === r.user_book_id)!.book;
            return {
              review_id: r.id,
              title: book.title,
              author: book.author,
              book_id: book.isbn,
              user_id: 'demo-user',
              page_range: { start: Math.max(1, r.start_page), end: r.end_page },
              date: r.day,
              rating: r.rating,
              review: r.body.trim(),
            };
          }),
        };
        const output = mockRun(input, (p.scenario as MockScenario) || 'skipped');
        const run: ModelRun = {
          id: input.window_id,
          status: runStatus(output),
          mode: 'mock',
          input,
          output,
          created_at: new Date().toISOString(),
          error: null,
        };
        next.model_runs = [run, ...(next.model_runs || []).filter((r) => r.id !== run.id)];
        for (const r of records) {
          const item = output.review_results.find((x) => x.review_id === r.id)!;
          r.status = item.status === 'ok' ? 'completed' : 'failed';
          r.error = item.status === 'error' ? item.error.message : null;
          r.analysis =
            item.status === 'ok'
              ? {
                  summary: '모의 분석 결과입니다.',
                  preferred_genres: [],
                  evidence: '실제 모델은 실행하지 않았습니다.',
                  demo: true,
                  model_result: item.analysis,
                  window_id: run.id,
                }
              : null;
        }
        if (run.status === 'completed' && output.profile_status === 'ok' && next.recommendations.length) next.recommendation_prompt_job = run.id;
        result = run;
      } else if (action === 'review-recommendations') {
        if (!next.recommendation_prompt_job || p.analysis_job_id !== next.recommendation_prompt_job || !['keep', 'reset'].includes(String(p.decision))) throw new Error('취향 정보가 변경되었어요. 다시 확인해 주세요.');
        if (p.decision === 'reset') next.recommendations = [];
        next.recommendation_prompt_job = null;
      } else if (action === 'delete-book') {
        if (!next.library.some((b) => b.id === p.id)) throw new Error('책을 찾을 수 없어요.');
        next.library = next.library.filter((b) => b.id !== p.id);
        next.reflections = next.reflections.filter((r) => r.user_book_id !== p.id).map((r) => ({
          ...r, status: 'pending', analysis: null, error: null,
        }));
        next.model_runs = [];
        next.ai_jobs = [];
        next.ai_profile = null;
        next.recommendation_prompt_job = null;
        next.recommendations = [];
        result = { deleted: true };
      } else if (action === 'delete-reflection') {
        const r = next.reflections.find((r) => r.id === p.id);
        if (r?.analysis) next.ai_profile = null;
        next.reflections = next.reflections.filter((r) => r.id !== p.id);
        next.model_runs = (next.model_runs || []).filter(
          (run) => !run.input.reviews.some((r) => r.review_id === p.id),
        );
        const row = next.library.find((b) => b.id === r?.user_book_id);
        if (row) {
          row.current_page = Math.max(
            0,
            ...next.reflections.filter((r) => r.user_book_id === row.id).map((r) => r.end_page),
          );
          row.status =
            row.total_pages && row.current_page >= row.total_pages
              ? 'completed'
              : row.current_page
                ? 'reading'
                : 'want';
        }
      } else if (action === 'profile') {
        const profile = p.profile as Profile;
        if (next.profile.ai_consent && !profile.ai_consent) {
          next.ai_profile = null; next.ai_jobs = []; next.model_runs = [];
          next.recommendations = []; next.recommendation_prompt_job = null;
          next.reflections = next.reflections.map(r => ({ ...r, analysis: null, status: 'pending', error: null }));
        }
        next.profile = profile;
      } else if (action === 'recommend') {
        next.recommendation_prompt_job = null;
        next.recommendations = next.model_runs?.some((run) => run.id === 'demo-first-week')
          ? demoRecommendations(next.library, next.recommendations)
          : demoBooks
              .filter((book) => !next.library.some((row) => row.book.isbn === book.isbn))
              .slice(0, 3)
              .map((book) => ({ book, reason: book.description }));
      } else if (action === 'clear-data' || action === 'delete-account') {
        Object.assign(next, blank());
      }
      if (action === 'delete-reflection') {
        next.recommendations = []; next.recommendation_prompt_job = null;
      }
      await AsyncStorage.setItem(DEMO_KEY, JSON.stringify(next));
      setSnapshot(next);
      if (action === 'delete-account') {
        setSignedIn(false);
        setDemo(false);
      }
      return result;
    } catch (e) {
      setError((e as Error).message);
      throw e;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Context.Provider
      value={{
        snapshot,
        ready,
        demo,
        signedIn,
        requiresOnboarding: signedIn && !demo && onboardingPending,
        busy,
        error,
        clearError: () => setError(''),
        refresh,
        enterDemo,
        authenticate,
        logout,
        completeOnboarding,
        search,
        mutate,
      }}
    >
      {children}
    </Context.Provider>
  );
}
