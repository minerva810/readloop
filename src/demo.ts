import type { Book, Reflection, Recommendation, ShelfBook, Snapshot } from './domain.ts';
import { today } from './domain.ts';
import type { ModelInput, ModelOutput, ReviewAnalysis, RunOutput } from './model-contract.ts';

const prince = {
  isbn: '9788957361955',
  title: '어린 왕자',
  author: '앙투안 드 생텍쥐페리',
  publisher: '가나출판사',
  published: '2003',
  genre: '소설',
  pages: 128,
  thumbnail: 'https://image.aladin.co.kr/product/44/18/cover/8957361952_1.gif',
  color: '#557C90',
  description:
    '작은 별을 떠나온 왕자가 사막에 불시착한 조종사에게 장미와 여우 이야기를 들려줍니다.',
};
const cosmos = {
  isbn: '9788983711892',
  title: '코스모스',
  author: '칼 세이건',
  publisher: '사이언스북스',
  published: '2006',
  genre: '과학',
  pages: 736,
  thumbnail: 'https://image.aladin.co.kr/product/87/9/cover/8983711892_2.jpg',
  color: '#30385C',
  description:
    '별의 탄생에서 지구 생명의 진화까지, 우주를 이해하려 애쓴 사람들의 발자취를 따라갑니다.',
};

const picks: Recommendation[] = [
  {
    book: {
      isbn: '9791190090018',
      title: '우리가 빛의 속도로 갈 수 없다면',
      author: '김초엽',
      publisher: '허블',
      published: '2019',
      genre: '소설',
      pages: null,
      thumbnail: 'https://image.aladin.co.kr/product/19359/16/cover/s972635417_1.jpg',
      description: '과학이 바꾼 세상에서 사랑하는 사람에게 닿으려 애쓰는 이들의 이야기입니다.',
    },
    reason:
      '『어린 왕자』에서 여우가 약속을 기다리는 마음을, 『코스모스』에서 별빛이 건너온 시간을 기록했어요. 먼 행성의 가족을 만나기 위해 정거장을 지키는 안나의 이야기에 두 감상이 겹쳐요.',
  },
  {
    book: {
      isbn: '9791189327156',
      title: '물고기는 존재하지 않는다',
      author: '룰루 밀러',
      publisher: '곰출판',
      published: '2021',
      genre: '과학',
      pages: null,
      thumbnail: 'https://image.aladin.co.kr/product/28465/73/cover/k092835920_1.jpg',
      description: '한 분류학자의 생애를 좇으며 자연에 질서를 부여하는 방식에 의문을 던집니다.',
    },
    reason:
      '『코스모스』에서 그림자 하나로 지구의 크기를 알아낸 과정이 재미있었다고 했죠. 이 책에서도 물고기를 분류하는 과학자의 발자취를 따라가며 익숙한 상식이 뒤집히는 순간을 만날 수 있어요.',
  },
  {
    book: {
      isbn: '9791190090261',
      title: '천 개의 파랑',
      author: '천선란',
      publisher: '허블',
      published: '2020',
      genre: '소설',
      pages: null,
      thumbnail: 'https://image.aladin.co.kr/product/24895/69/cover/k882632470_2.jpg',
      description: '로봇 기수 콜리와 경주마 투데이, 그리고 둘을 돕는 자매가 함께 달립니다.',
    },
    reason:
      '『어린 왕자』에서 장미를 돌보는 작은 행동에 마음이 갔군요. 다친 경주마를 위해 속도를 늦추는 이들의 선택에서도 상대의 마음을 헤아리는 다정함을 발견할 수 있어요.',
  },
  {
    book: {
      isbn: '9791191824001',
      title: '지구 끝의 온실',
      author: '김초엽',
      publisher: '자이언트북스',
      published: '2021',
      genre: '소설',
      pages: null,
      thumbnail: 'https://image.aladin.co.kr/product/27692/63/cover/k082733434_1.jpg',
      description:
        '멸종 위기를 넘긴 세계에서 한 연구자가 정체를 알 수 없는 식물의 기원을 추적합니다.',
    },
    reason:
      '『코스모스』를 덮고 지구를 함께 돌보는 일을 떠올렸어요. 이 소설은 한 식물이 퍼진 경로를 따라가며 작은 돌봄이 어떻게 먼 미래까지 이어지는지 보여줘요.',
  },
  {
    book: {
      isbn: '9788972756194',
      title: '나미야 잡화점의 기적',
      author: '히가시노 게이고',
      publisher: '현대문학',
      published: '2012',
      genre: '소설',
      pages: null,
      thumbnail: 'https://image.aladin.co.kr/product/15848/6/cover/k622533431_1.jpg',
      description: '문을 닫은 잡화점에 오래전 누군가가 보낸 고민 상담 편지가 도착합니다.',
    },
    reason:
      '『어린 왕자』에서 그림을 보고도 서로 다른 생각을 하는 장면에 오래 머물렀어요. 편지 한 장에 담긴 낯선 사람의 고민을 찬찬히 읽고 답하는 과정도 잘 맞을 것 같아요.',
  },
];

export const demoBooks: Book[] = [
  prince,
  cosmos,
  ...picks.map(({ book }) => book),
  {
    isbn: 'demo-gatsby',
    title: 'The Great Gatsby',
    author: 'F. Scott Fitzgerald',
    publisher: 'Scribner',
    published: '1925',
    description:
      '눈부신 파티의 뒤편, 개츠비가 끝내 놓지 못한 꿈과 사랑. 화려한 시대 속 인간의 갈망을 돌아보는 소설.',
    thumbnail: '',
    genre: '소설',
    pages: 180,
    color: '#183b4a',
  },
  {
    isbn: 'demo-sapiens',
    title: 'Sapiens',
    author: 'Yuval Noah Harari',
    publisher: 'Harper',
    published: '2015',
    description:
      '인류는 어떻게 지금의 모습에 이르렀을까요. 역사를 가로지르며 우리가 함께 믿어 온 이야기를 살펴봅니다.',
    thumbnail: '',
    genre: '인문',
    pages: 443,
    color: '#df8c35',
  },
  {
    isbn: 'demo-normal',
    title: 'Normal People',
    author: 'Sally Rooney',
    publisher: 'Faber',
    published: '2018',
    description:
      '가까워졌다 멀어지는 두 사람의 시간. 관계와 계급, 말로 표현하지 못한 마음을 따라갑니다.',
    thumbnail: '',
    genre: '소설',
    pages: 273,
    color: '#467b70',
  },
  {
    isbn: 'demo-educated',
    title: 'Educated',
    author: 'Tara Westover',
    publisher: 'Random House',
    published: '2018',
    description:
      '배움을 통해 자신의 세계를 넓혀가는 한 사람의 회고록. 가족, 기억, 그리고 스스로 선택하는 삶에 대한 이야기.',
    thumbnail: '',
    genre: '에세이',
    pages: 334,
    color: '#c6b88b',
  },
  {
    isbn: 'demo-midnight',
    title: 'The Midnight Library',
    author: 'Matt Haig',
    publisher: 'Canongate',
    published: '2020',
    description:
      '다른 선택을 했다면 삶은 어떻게 달라졌을까요. 가능성의 도서관에서 지금의 삶을 다시 바라보는 이야기.',
    thumbnail: '',
    genre: '소설',
    pages: 288,
    color: '#26364f',
  },
  {
    isbn: 'demo-atomic',
    title: 'Atomic Habits',
    author: 'James Clear',
    publisher: 'Avery',
    published: '2018',
    description:
      '작은 행동을 꾸준히 이어가는 방법. 일상의 환경과 습관을 바꾸는 실용적인 관점을 소개합니다.',
    thumbnail: '',
    genre: '자기계발',
    pages: 320,
    color: '#c57d64',
  },
  {
    isbn: 'demo-dune',
    title: 'Dune',
    author: 'Frank Herbert',
    publisher: 'Chilton Books',
    published: '1965',
    description: '사막 행성 아라키스를 무대로 펼쳐지는 권력과 생태, 운명의 이야기.',
    thumbnail: '',
    genre: '소설',
    pages: 604,
    color: '#b95732',
  },
  {
    isbn: 'demo-norwegian',
    title: 'Norwegian Wood',
    author: 'Haruki Murakami',
    publisher: 'Kodansha',
    published: '1987',
    description: '청춘의 기억과 상실, 조용히 마음에 남는 만남들을 돌아보는 이야기.',
    thumbnail: '',
    genre: '소설',
    pages: 300,
    color: '#984b3c',
  },
];

export function demoRecommendations(library: ShelfBook[], previous: Recommendation[] = []) {
  const saved = new Set(library.map(({ book }) => book.isbn));
  const shown = new Set(previous.map(({ book }) => book.isbn));
  return picks
    .filter(({ book }) => !saved.has(book.isbn))
    .sort((a, b) => Number(shown.has(a.book.isbn)) - Number(shown.has(b.book.isbn)))
    .slice(0, 3);
}

type Entry = {
  book: typeof prince;
  pages: [number, number];
  rating: number;
  body: string;
  summary: string;
  aspect: ReviewAnalysis['aspects'][number]['category'];
  target: string;
  emotion: ReviewAnalysis['emotions'][number];
  response: ReviewAnalysis['reader_responses'][number]['category'];
  reservation?: boolean;
};

const entries: Entry[] = [
  {
    book: prince,
    pages: [1, 40],
    rating: 4,
    body: '모자처럼 보이던 그림 속에 코끼리가 들어 있었다. 나도 조카가 그린 그림을 보고 먼저 정답부터 말하곤 했다. 다음에는 무슨 이야기를 그렸는지 물어봐야겠다.',
    summary: '보아뱀 그림을 보고 아이의 상상에 귀 기울이는 대화법을 떠올렸어요.',
    aspect: 'STYLE_EXPRESSION',
    target: '보아뱀 그림',
    emotion: 'Surprise',
    response: 'APPLICATION_INTENTION',
  },
  {
    book: prince,
    pages: [41, 82],
    rating: 5,
    body: '장미가 까다롭다고만 생각했는데 떠나는 왕자 앞에서 기침을 참는 모습이 마음에 걸렸다. 헤어질 때 괜히 씩씩한 척하던 내 모습이 겹쳤다.',
    summary: '장미가 감춘 서운함을 자신의 이별 경험과 연결했어요.',
    aspect: 'PERSON_CHARACTER',
    target: '장미의 속마음',
    emotion: 'Empathy',
    response: 'SELF_REFLECTION',
  },
  {
    book: cosmos,
    pages: [1, 168],
    rating: 5,
    body: '막대기 그림자로 지구의 둘레를 알아내다니 놀랍다. 두 도시에서 같은 시각에 드리운 그림자를 노트에 그려 보니 각도를 비교한 이유가 단번에 이해됐다.',
    summary: '에라토스테네스의 측정 과정을 직접 그려 보며 원리를 이해했어요.',
    aspect: 'EVENT_EXAMPLE',
    target: '그림자로 지구 재기',
    emotion: 'Surprise',
    response: 'INSIGHT_LEARNING',
  },
  {
    book: prince,
    pages: [83, 128],
    rating: 5,
    body: '여우가 왕자를 기다리며 약속 시간 전부터 행복해하는 장면이 참 좋았다. 매주 일요일에 친구와 걷는 길도 그래서 특별한가 보다. 장미에 물을 주던 시간도 이제 다르게 보인다.',
    summary: '여우의 기다림과 장미를 돌본 시간을 일상의 작은 약속에 비춰 봤어요.',
    aspect: 'PERSON_CHARACTER',
    target: '여우의 기다림',
    emotion: 'Joy',
    response: 'SELF_REFLECTION',
  },
  {
    book: cosmos,
    pages: [169, 346],
    rating: 4,
    body: '행성의 수치와 낯선 용어가 한꺼번에 나오는 대목은 따라가기 버거웠다. 금성의 두꺼운 대기가 열을 붙잡는다는 설명을 읽고 나서야 숫자들이 조금씩 와닿았다.',
    summary: '수치와 용어가 이어지면 읽기 어렵지만 구체적인 설명이 이해를 도왔어요.',
    aspect: 'DIFFICULTY',
    target: '낯선 용어와 수치',
    emotion: 'Interest',
    response: 'INSIGHT_LEARNING',
    reservation: true,
  },
  {
    book: cosmos,
    pages: [347, 532],
    rating: 5,
    body: '밤하늘을 올려다보는 일이 과거를 보는 일이라는 말에 한참 멈췄다. 오늘 본 별빛이 내가 태어나기도 전에 출발했을지 모른다고 생각하니 집으로 돌아가는 길이 짧게 느껴졌다.',
    summary: '별빛이 도착하기까지 걸리는 시간을 상상하며 익숙한 밤하늘을 새롭게 봤어요.',
    aspect: 'TOPIC_IDEA',
    target: '별빛과 시간',
    emotion: 'Interest',
    response: 'SELF_REFLECTION',
  },
  {
    book: cosmos,
    pages: [533, 736],
    rating: 5,
    body: '우주를 여행하는 기분으로 펼친 책인데 덮고 나니 우리 지구가 제일 궁금해졌다. 작은 별을 가꾸던 어린 왕자가 떠올랐다. 내가 사는 이 동네부터 조금 더 잘 돌보고 싶다.',
    summary: '지구를 함께 돌볼 책임을 어린 왕자가 자기 별을 가꾸는 모습과 연결했어요.',
    aspect: 'TOPIC_IDEA',
    target: '지구를 돌보는 책임',
    emotion: 'Empathy',
    response: 'APPLICATION_INTENTION',
  },
];

export function initialDemo(): Snapshot {
  const now = new Date();
  const user_id = 'demo-user';
  const window_id = 'demo-first-week';
  const summary =
    '우주처럼 큰 주제도 가까운 사람과의 약속이나 매일 걷는 길에 비춰 읽는 걸 좋아해요. 장미와 여우의 마음을 짚는 장면, 그림자와 별빛으로 과학을 풀어낸 이야기에 특히 오래 머물렀어요. 낯선 용어가 이어질 때는 구체적인 예시가 도움이 됐어요.';
  const library: ShelfBook[] = [prince, cosmos].map((book) => ({
    id: 'demo-' + book.isbn,
    book,
    status: 'completed',
    current_page: book.pages,
    total_pages: book.pages,
  }));
  const reflections: Reflection[] = entries.map((entry, index) => {
    const date = new Date(today() + 'T12:00:00Z');
    date.setUTCDate(date.getUTCDate() - entries.length + 1 + index);
    const day = date.toISOString().slice(0, 10);
    const id = 'demo-review-' + (index + 1);
    const [evidence, ...response] = entry.body.split('. ');
    const model_result: ReviewAnalysis = {
      review_id: id,
      sentiment: entry.reservation ? 'mixed' : 'positive',
      emotions: [entry.emotion],
      aspects: [
        {
          category: entry.aspect,
          target: entry.target,
          sentiment: entry.reservation ? 'negative' : 'positive',
          evidence,
        },
      ],
      reader_responses: [{ category: entry.response, evidence: response.join('. ') }],
    };
    return {
      id,
      user_book_id: 'demo-' + entry.book.isbn,
      day,
      body: entry.body,
      rating: entry.rating,
      start_page: entry.pages[0],
      end_page: entry.pages[1],
      status: 'completed',
      error: null,
      version: 1,
      analysis: {
        summary: entry.summary,
        preferred_genres: [entry.book.genre],
        evidence,
        demo: true,
        window_id,
        model_result,
      },
    };
  });
  const input: ModelInput = {
    user_id,
    window_id,
    reviews: reflections.map((r, i) => ({
      review_id: r.id,
      title: entries[i].book.title,
      author: entries[i].book.author,
      book_id: entries[i].book.isbn,
      user_id,
      page_range: { start: r.start_page, end: r.end_page },
      date: r.day,
      rating: r.rating,
      review: r.body,
    })),
  };
  const output: ModelOutput = {
    user_id,
    window_id,
    review_analyses: reflections.map((r) => r.analysis!.model_result!),
    preference_profile: {
      preferred_aspects: ['인물의 숨은 마음', '일상과 이어지는 과학', '그림과 비유로 풀어낸 설명'],
      disliked_aspects: ['설명 없이 이어지는 전문 용어와 수치'],
      preferred_topics: ['관계와 돌봄', '우주와 시간'],
      preferred_emotions: ['Empathy', 'Interest'],
      summary,
    },
  };
  const run: RunOutput = {
    user_id,
    window_id,
    metadata: { format_version: 2, demo: true },
    status: 'ok',
    review_results: output.review_analyses.map((analysis) => ({
      review_id: analysis.review_id,
      status: 'ok',
      analysis,
    })),
    profile_status: 'ok',
    latency_seconds: 0,
    llm_calls: [],
    output,
  };
  return {
    profile: {
      name: '별하',
      age_range: '',
      gender: '',
      favorite_genres: ['소설', '과학'],
      ai_consent: true,
    },
    library,
    reflections,
    ai_profile: { user_id, summary },
    model_runs: [
      {
        id: window_id,
        status: 'completed',
        mode: 'mock',
        input,
        output: run,
        created_at: now.toISOString(),
        error: null,
      },
    ],
    recommendations: demoRecommendations(library),
  };
}
