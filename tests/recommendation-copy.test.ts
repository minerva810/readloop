import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recommendationReason } from '../src/recommendation-copy.ts';

test('recommendation reasons display current and legacy aspect codes in Korean', () => {
  assert.equal(
    recommendationReason('‘TOPIC_IDEA’에 대한 흥미와 PERSON_CHARACTER에 대한 관심을 반영했어요.'),
    '‘주제와 아이디어’에 대한 흥미와 인물과 캐릭터에 대한 관심을 반영했어요.',
  );
  assert.equal(
    recommendationReason('EVENT_EXAMPLE, AUTHOR_STYLE, STYLE_EXPRESSION'),
    '사건과 사례, 작가의 문체, 문체와 표현',
  );
});

test('ordinary phrases and longer identifiers retain their original text', () => {
  const reason = 'AI를 다룬 책이에요. TOPIC_IDEA_EXT는 별도의 식별자예요.';
  assert.equal(recommendationReason(reason), reason);
  assert.equal(recommendationReason(''), '');
  assert.match(
    recommendationReason('임베딩 검색 점수에 따른 후보입니다. (LLM 추천 이유 없음)'),
    /상세 추천 이유는 아직 제공되지 않습니다/,
  );
});
