import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateReflection } from '../src/domain.ts';
import { buildQaBody, parseQaBody, QA_QUESTIONS, validateQaAnswers } from '../src/reading-qa.ts';

test('Q&A records fit the existing reflection contract and preserve skipped questions on edit', () => {
  const answers = [' 첫 장면에서 선택의 무게를 느꼈어요. ', '', '같은 선택을 했을지 생각해 보았어요.', ''];
  validateQaAnswers(answers);
  const body = buildQaBody(answers);
  validateReflection({ day: '2026-01-01', body, rating: 4, start_page: 1, end_page: 8 }, 100);
  assert.ok(body.includes(`Q1. ${QA_QUESTIONS[0]}`));
  assert.ok(!body.includes(QA_QUESTIONS[1]));
  assert.deepEqual(parseQaBody(body), answers.map((answer) => answer.trim()));
});

test('free records and question-like lines inside a Q&A answer are preserved', () => {
  assert.equal(parseQaBody('일반 독서 기록입니다.'), null);
  assert.equal(parseQaBody('[ReadLoop Q&A]\n\n내가 쓴 일반 독서 기록입니다.'), null);
  const answers = ['첫 문단입니다.\n\nQ2. 다른 메모\nA2. 메모의 내용', '마지막 답변입니다.', '', ''];
  assert.deepEqual(parseQaBody(buildQaBody(answers)), answers);
});

test('blank and oversized Q&A records cannot be submitted', () => {
  assert.throws(() => validateQaAnswers(['', '짧음', ' ', '']), /10자/);
  assert.throws(() => validateQaAnswers(['가'.repeat(5000), '', '', '']), /5,000자/);
});
