import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoRecommendations, initialDemo } from '../src/demo.ts';
import { readingStats, validateReflection, type Snapshot } from '../src/domain.ts';
import { validateRunOutput } from '../src/model-contract.ts';

test('체험 서재에 완독한 두 권과 날짜별 독서 기록 3편, 4편이 연결된다', () => {
  const demo = initialDemo();
  assert.deepEqual(
    demo.library.map((r) => r.book.title),
    ['어린 왕자', '코스모스'],
  );
  assert.equal(new Set(demo.reflections.map((r) => r.day)).size, 7);
  assert.equal(readingStats(demo).analyzed, 7);
  for (const row of demo.library) {
    const records = demo.reflections.filter((r) => r.user_book_id === row.id);
    assert.equal(records.length, row.book.title === '어린 왕자' ? 3 : 4);
    let last = 0;
    for (const r of records) {
      validateReflection(r, row.total_pages);
      assert.equal(r.start_page, last + 1);
      assert.equal(r.status, 'completed');
      assert.ok(r.analysis?.summary);
      assert.deepEqual(r.analysis.preferred_genres, [row.book.genre]);
      last = r.end_page;
    }
    assert.equal(last, row.total_pages);
    assert.equal(row.current_page, last);
  }
});

test('기기 저장 후에도 분석 한 회의 원문, 개별 요약과 취향이 일치한다', () => {
  const demo: Snapshot = JSON.parse(JSON.stringify(initialDemo()));
  assert.equal(demo.model_runs?.length, 1);
  const run = demo.model_runs![0];
  assert.equal(run.status, 'completed');
  assert.equal(run.mode, 'mock');
  const result = validateRunOutput(run.input, run.output);
  const profile = result.output!.preference_profile;
  assert.equal(profile.summary, demo.ai_profile?.summary);
  assert.ok(profile.preferred_aspects.length && profile.disliked_aspects.length);
  for (const record of demo.reflections) {
    assert.equal(record.analysis?.window_id, run.id);
    assert.equal(run.input.reviews.find((r) => r.review_id === record.id)?.review, record.body);
    assert.deepEqual(
      result.output!.review_analyses.find((r) => r.review_id === record.id),
      record.analysis?.model_result,
    );
  }
  assert.ok(!demo.recommendation_prompt_job);
});

test('추천 이유가 기록한 책과 연결되고 새 추천에서는 서재에 담은 책을 제외한다', () => {
  const { recommendations, library } = initialDemo();
  assert.equal(recommendations.length, 3);
  const saved = recommendations[0].book;
  const next = demoRecommendations([...library, { ...library[0], book: saved }], recommendations);
  assert.equal(next.length, 3);
  assert.ok(!next.some((r) => r.book.isbn === saved.isbn));
  assert.ok(next.some((r) => !recommendations.some((old) => old.book.isbn === r.book.isbn)));
  for (const group of [recommendations, next]) {
    assert.equal(new Set(group.map((r) => r.book.isbn)).size, group.length);
    for (const { book, reason } of group) {
      assert.match(reason, /어린 왕자|코스모스/);
      assert.ok(!library.some((row) => row.book.isbn === book.isbn));
    }
  }
});
