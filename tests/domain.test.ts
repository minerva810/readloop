import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateReflection, readingStats, today } from '../src/domain.ts';
import { initialDemo } from '../src/demo.ts';
const valid = {
  day: today(),
  body: '오늘 읽은 책에서 관계에 대한 생각을 남깁니다.',
  rating: 4,
  start_page: 0,
  end_page: 10,
};
test('valid record works with known or unknown total pages', () => {
  validateReflection(valid, 180);
  validateReflection(valid, null);
});
test('reject impossible date, future date, invalid range and missing rating', () => {
  for (const bad of [
    { day: '2026-02-30' },
    { day: '2999-01-01' },
    { rating: 0 },
    { start_page: 20 },
    { end_page: 181 },
    { body: '짧다' },
    { end_page: 1.5 },
  ])
    assert.throws(() => validateReflection({ ...valid, ...bad }, 180));
});
test('frequently read genres exclude wishlist and analyzed count ignores drafts', () => {
  const s = initialDemo();
  const stats = readingStats(s);
  assert.equal(stats.analyzed, 1);
  assert.equal(stats.completed, 2);
  assert.equal(
    stats.counts.find(([g]) => g === '에세이'),
    undefined,
  );
  assert.ok(stats.liked.includes('소설'));
});
