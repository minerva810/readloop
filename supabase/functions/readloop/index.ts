import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

const allowedGenres = [
  '소설',
  '에세이',
  '인문',
  '과학',
  '자기계발',
  '역사',
  '경제',
  '에세이·수필',
  '시·희곡',
  '경제·경영',
  '인문·철학',
  '심리',
  '사회·정치',
  '역사·문화',
  '건강·의학',
  '육아·생활',
  '예술·취미',
  '미분류',
] as const;
const bookSchema = z.object({
  isbn: z.string().min(1).max(32),
  title: z.string().max(300),
  author: z.string().max(300),
  publisher: z.string().max(200),
  published: z.string().max(40),
  description: z.string().max(5000),
  thumbnail: z.string().max(2000),
  genre: z.string().max(60),
  pages: z.number().int().min(1).max(100000).nullable(),
});
const profileSchema = z
  .object({
    name: z.string().max(30),
    age_range: z.enum(['', '10대', '20대', '30대', '40대', '50대', '60대 이상']),
    gender: z.enum(['', '여성', '남성', '직접 구분하지 않음']),
    favorite_genres: z.array(z.enum(allowedGenres)).max(12),
    ai_consent: z.boolean(),
  })
  .strict();
const recordSchema = z
  .object({
    id: z.string().uuid().optional(),
    user_book_id: z.string().uuid(),
    day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    body: z.string().trim().min(10).max(5000),
    rating: z.number().int().min(1).max(5),
    start_page: z.number().int().min(0).max(100000),
    end_page: z.number().int().min(0).max(100000),
    total_pages: z.number().int().min(1).max(100000).nullable(),
    genre: z.enum(allowedGenres).optional(),
  })
  .strict();
const analysisSchema = z
  .object({
    summary: z.string().min(1).max(1200),
    preferred_genres: z.array(z.enum(allowedGenres)).max(3),
    evidence: z.string().min(1).max(600),
  })
  .strict();
type Book = z.infer<typeof bookSchema>;
type Snapshot = {
  revision: number;
  profile: z.infer<typeof profileSchema>;
  library: { id: string; book: Book; status: string }[];
  reflections: {
    id: string;
    user_book_id: string;
    body: string;
    rating: number;
    analysis: z.infer<typeof analysisSchema> | null;
  }[];
};
class PublicError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
const origin = Deno.env.get('ALLOWED_ORIGIN') || 'http://localhost:8081';
const headers = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
  Vary: 'Origin',
};
function reply(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers });
}
function env(name: string) {
  const value = Deno.env.get(name);
  if (!value)
    throw new PublicError(
      name === 'KAKAO_REST_API_KEY'
        ? '도서 검색 연결을 준비 중이에요. 카카오 API 키 설정이 필요합니다.'
        : name === 'OPENAI_API_KEY' || name === 'OPENAI_MODEL'
          ? 'AI 분석 연결을 준비 중이에요. AI API 키와 모델 설정이 필요합니다.'
          : '서버 연결 설정이 아직 완료되지 않았어요. 운영자에게 문의해 주세요.',
      503,
    );
  return value;
}
function plain(t: string) {
  return t
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}
async function searchBooks(query: string): Promise<Book[]> {
  const endpoint = new URL('https://dapi.kakao.com/v3/search/book');
  endpoint.searchParams.set('query', query);
  endpoint.searchParams.set('size', '30');
  const response = await fetch(endpoint, {
    headers: { Authorization: `KakaoAK ${env('KAKAO_REST_API_KEY')}` },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok)
    throw new PublicError('도서 검색 서비스에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.', 502);
  const data = await response.json();
  return (data.documents || [])
    .map((b: any) => {
      const isbn =
        String(b.isbn || '')
          .split(' ')
          .find((v: string) => /^\d{13}$/.test(v)) ||
        String(b.isbn || '')
          .split(' ')
          .find((v: string) => /^[0-9X]{10}$/.test(v));
      return isbn
        ? {
            isbn,
            title: plain(b.title || ''),
            author: (b.authors || []).join(', '),
            publisher: plain(b.publisher || ''),
            published: b.datetime || '',
            description: plain(b.contents || ''),
            thumbnail: String(b.thumbnail || '').replace(/^http:/, 'https:'),
            genre: '미분류',
            pages: null,
          }
        : null;
    })
    .filter(Boolean);
}
export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return reply({ error: 'POST 요청만 지원합니다.' }, 405);
  try {
    if (req.headers.get('origin') && req.headers.get('origin') !== origin)
      throw new PublicError('허용되지 않은 웹 주소입니다.', 403);
    const auth = req.headers.get('Authorization') || '';
    if (!auth.startsWith('Bearer ')) throw new PublicError('로그인이 필요합니다.', 401);
    const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const {
      data: { user },
      error: authError,
    } = await admin.auth.getUser(auth.slice(7));
    if (authError || !user)
      throw new PublicError('로그인이 만료됐어요. 다시 로그인해 주세요.', 401);
    const raw = await req.text();
    if (raw.length > 24000) throw new PublicError('입력 내용이 너무 깁니다.', 413);
    let body: any;
    try {
      body = JSON.parse(raw);
    } catch {
      throw new PublicError('잘못된 요청입니다.');
    }
    const action = z.string().parse(body.action);
    async function rpc(action: string, payload: unknown = {}) {
      const { data, error } = await admin.rpc('readloop_mutate', {
        p_user: user!.id,
        p_action: action,
        p_payload: payload,
      });
      if (error)
        throw new PublicError(
          /[가-힣]/.test(error.message)
            ? error.message
            : '데이터 처리에 실패했어요. 입력값을 확인하고 다시 시도해 주세요.',
        );
      return data;
    }
    const limit =
      action === 'search'
        ? 120
        : ['analyze-window', 'analyze', 'recommend'].includes(action)
          ? 30
          : 300;
    await rpc('rate-limit', {
      bucket: ['analyze-window', 'analyze', 'recommend'].includes(action) ? 'ai' : action,
      limit,
    });
    if (action === 'snapshot') {
      const snapshot = await rpc('snapshot');
      const { data, error } = await admin
        .from('model_runs')
        .select('id,status,mode,input,output,error,created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(20);
      if (error) throw new PublicError('분석 이력을 불러오지 못했어요.', 503);
      return reply({ ...snapshot, model_runs: data });
    }
    if (action === 'analyze-window' || action === 'recommend') {
      const { data, error } = await admin.rpc('readloop_enqueue', {
        p_user: user.id,
        p_kind: action === 'recommend' ? 'recommendation' : 'analysis',
      });
      if (error)
        throw new PublicError(
          /[가-힣]/.test(error.message) ? error.message : '요청을 저장하지 못했어요.',
        );
      return reply(data);
    }
    if (action === 'add-manual-book') {
      const input = z
        .object({
          title: z.string().trim().min(1).max(300),
          author: z.string().trim().min(1).max(300),
        })
        .strict()
        .parse(body.book);
      return reply(
        await rpc('add-book', {
          book: {
            ...input,
            isbn: `manual-${crypto.randomUUID()}`,
            publisher: '직접 등록',
            published: '',
            description: '사용자가 직접 등록한 도서입니다.',
            thumbnail: '',
            genre: '미분류',
            pages: null,
          },
        }),
      );
    }
    if (action === 'analyze')
      throw new PublicError('분석 화면에서 새 기록 7개를 묶어 분석해 주세요.');
    if (action === 'search') {
      const query = z.string().trim().min(1).max(100).parse(body.query);
      const { data, error } = await admin.rpc('readloop_search_catalog', { p_query: query });
      if (error) throw new PublicError('도서 목록을 불러오지 못했어요.', 503);
      const local = (data || []) as Book[];
      if (!Deno.env.get('KAKAO_REST_API_KEY')) return reply(local);
      try {
        const external = await searchBooks(query);
        return reply(
          [...local, ...external.filter((b) => !local.some((c) => c.isbn === b.isbn))].slice(0, 30),
        );
      } catch (e) {
        if (local.length) return reply(local);
        throw e;
      }
    }
    if (action === 'review-recommendations') {
      const input = z.object({ analysis_job_id: z.string().uuid(), decision: z.enum(['keep', 'reset']) }).strict().parse({ analysis_job_id: body.analysis_job_id, decision: body.decision });
      return reply(await rpc(action, input));
    }
    if (action === 'profile') return reply(await rpc('profile', profileSchema.parse(body.profile)));
    if (action === 'add-book') {
      const isbn = z
        .string()
        .regex(/^(\d{13}|[\dX]{10})$/)
        .parse(body.book?.isbn);
      const { data: cached, error } = await admin
        .from('catalog')
        .select('book')
        .eq('isbn', isbn)
        .maybeSingle();
      if (error) throw new Error('catalog');
      const book: Book | undefined =
        cached?.book || (await searchBooks(isbn)).find((b) => b.isbn === isbn);
      if (!book) throw new PublicError('도서 정보를 다시 찾을 수 없어요. 검색 후 추가해 주세요.');
      return reply(await rpc('add-book', { book: bookSchema.parse(book) }));
    }
    if (action === 'save-reflection') {
      const { action: _, ...rest } = body;
      const input = recordSchema.parse(rest);
      const d = new Date(input.day);
      if (
        Number.isNaN(d.getTime()) ||
        d.toISOString().slice(0, 10) !== input.day ||
        input.end_page < input.start_page ||
        (input.total_pages !== null && input.end_page > input.total_pages)
      )
        throw new PublicError('날짜 또는 페이지 범위를 확인해 주세요.');
      return reply(await rpc(action, input));
    }
    if (action === 'delete-book') {
      const id = z.string().uuid().parse(body.id);
      const { data, error } = await admin.rpc('readloop_delete_book', { p_user: user.id, p_book: id });
      if (error) throw new PublicError('책을 삭제하지 못했어요. 서재를 새로고침한 뒤 다시 시도해 주세요.');
      return reply(data);
    }
    if (action === 'delete-reflection')
      return reply(await rpc(action, { id: z.string().uuid().parse(body.id) }));
    if (action === 'clear-data') return reply(await rpc(action));
    if (action === 'delete-account') {
      const { error: signoutError } = await admin.auth.admin.signOut(auth.slice(7), 'global');
      if (signoutError) throw new PublicError('세션 종료에 실패했어요. 다시 시도해 주세요.');
      const { error } = await admin.auth.admin.deleteUser(user.id);
      if (error) throw new PublicError('회원 탈퇴에 실패했어요. 다시 로그인 후 시도해 주세요.');
      return reply({ deleted: true });
    }
    throw new PublicError('지원하지 않는 요청입니다.');
  } catch (e) {
    if (e instanceof PublicError) return reply({ error: e.message }, e.status);
    if (e instanceof z.ZodError)
      return reply(
        { error: '입력값 또는 분석 응답을 확인하지 못했어요. 다시 시도해 주세요.' },
        400,
      );
    if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError'))
      return reply({ error: '응답이 늦어지고 있어요. 잠시 후 다시 시도해 주세요.' }, 504);
    // Deliberately never log request text, tokens, provider responses or private records.
    return reply({ error: '요청을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.' }, 500);
  }
}
if (import.meta.main) Deno.serve(handler);
