import copy
import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from ai.qa import qa_question_generator as qa
from ai.qa.question_bank import QUESTION_TYPES, RULE_QUESTIONS, USER_GENRES


def question(text, kind="aspect"):
    return {"question": text, "question_type": kind}


A = question("어떤 감정을 느꼈나요?", "emotion")
B = question("가장 마음에 든 요소는 무엇인가요?", "aspect")
C = question("어떤 부분이 아쉬웠나요?", "evaluation")
D = question("책을 읽고 생각이 달라졌나요?", "reflection")


class FakeClient:
    def __init__(self, items):
        self.items = items
        self.calls = []
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self.create))

    def create(self, **kwargs):
        self.calls.append(kwargs)
        message = SimpleNamespace(content=json.dumps({"questions": self.items}), refusal=None)
        return SimpleNamespace(choices=[SimpleNamespace(finish_reason="stop", message=message)])


class QuestionTests(unittest.TestCase):
    def assert_distinct(self, items):
        self.assertEqual(len(items), 3)
        self.assertTrue(all(q["question_type"] in QUESTION_TYPES for q in items))
        for index, item in enumerate(items):
            for other in items[:index]:
                self.assertFalse(qa._near_duplicate(item["question"], other["question"]))

    def test_fresh_questions_are_preferred_to_history(self):
        result = qa._select_questions([A, B, C, D], [A], [])
        self.assertEqual(result, [B, C, D])

    def test_oldest_questions_fill_shortfall(self):
        self.assertEqual(qa._select_questions([D], [B, A, C], [], reuse_pool=[B, A, C]), [D, B, A])
        self.assertEqual(qa._select_questions([A, B, C], [C, A, B], []), [C, A, B])

    def test_common_questions_fill_after_history(self):
        self.assertEqual(qa._select_questions([A], [B, C, D], [C, D], reuse_pool=[B]), [A, B, C])

    def test_similarity_is_forbidden_within_set_even_across_types(self):
        same = question(A["question"].replace("?", "？"), "reflection")
        selected = qa._select_questions([A, same, B], [same], [C])
        self.assertEqual(selected[:2], [B, C])
        self.assert_distinct(selected)
        with self.assertRaises(qa.QuestionGenerationError):
            qa._validate_questions([A, same, B])

    def test_error_only_when_all_pools_cannot_supply_three(self):
        with self.assertRaises(qa.QuestionGenerationError):
            qa._select_questions([A], [copy.deepcopy(A)], [B, A])
        # Invalid templates do not prevent later valid fallback questions.
        self.assertEqual(qa._select_questions([question("bad")], [A], [B, C], reuse_pool=[A]), [B, C, A])

    def test_repeated_history_uses_last_usage_for_age(self):
        history = qa._prepare_history([A, B, C, copy.deepcopy(A)], {"title": "Book"})
        self.assertEqual(history, [B, C, A])

    def test_history_older_than_fifteen_is_still_avoided(self):
        history = [A] + [question(f"주제 {index:03d}에 대해 어떻게 해석했나요?", "reflection")
                         for index in range(20)]
        prepared = qa._prepare_history(history, {"title": "Book"})
        result = qa._select_questions([A, B, C, D], prepared, [])
        self.assertEqual(result, [B, C, D])

    def test_all_genres_survive_question_exhaustion(self):
        for genre in (*USER_GENRES, "other"):
            for answer_type in qa.ANSWER_TYPES:
                with self.subTest(genre=genre, answer_type=answer_type):
                    book = {"title": "Book", "user_genre": genre}
                    history = []
                    for _ in range(10):
                        result = qa.generate_reading_questions(
                            book, previous_questions=history, answer_type=answer_type)
                        self.assert_distinct(result["questions"])
                        self.assertEqual(result["source"], "rule_based")
                        history.extend(result["questions"])

    def test_bank_labels_and_lengths(self):
        for genre in RULE_QUESTIONS.values():
            for items in genre.values():
                for item in items:
                    qa._checked_question({**item, "question": item["question"].format(title="Book")})

    def test_catalog_categories_select_genres_without_recommendation_dependencies(self):
        categories = {
            "문학 > 한국문학 > 소설": "소설",
            "문학 > 수필": "에세이·수필",
            "문학 > 시": "시·희곡",
            "사회과학 > 경제학 > 금융": "경제·경영",
            "철학 > 심리학": "심리",
            "철학 > 윤리학": "인문·철학",
            "사회과학 > 정치학": "사회·정치",
            "역사 > 세계사": "역사·문화",
            "자연과학 > 물리학": "과학",
            "기술과학 > 의학": "건강·의학",
            "기술과학 > 가정학 > 육아": "육아·생활",
            "예술 > 미술": "예술·취미",
            "미등록 분류": "기타",
            "": "기타",
        }
        for category, genre in categories.items():
            with self.subTest(category=category):
                self.assertEqual(qa._category_group(category), genre)
                result = qa.generate_reading_questions({"title": "Book", "category": category})
                self.assert_distinct(result["questions"])
        self.assertEqual(qa._category_group("자연과학 > 물리학", "소설"), "소설")

    def test_legacy_strings_remain_accepted(self):
        result = qa.generate_reading_questions(
            {"title": "Book", "user_genre": USER_GENRES[0]},
            previous_questions=[q["question"] for q in (A, B, C)])
        self.assert_distinct(result["questions"])

    def test_llm_schema_and_returned_labels(self):
        client = FakeClient([A, B, C])
        result = qa.generate_reading_questions(
            {"title": "Book"}, {"preferred_topics": ["growth"]}, client=client,
            has_cumulative_profile=True)
        self.assertEqual(result["source"], "openai")
        self.assertEqual([q["question_type"] for q in result["questions"]],
                         ["emotion", "aspect", "evaluation"])
        items = client.calls[0]["response_format"]["json_schema"]["schema"]["properties"]["questions"]
        self.assertEqual(items["minItems"], 3)
        self.assertEqual(set(items["items"]["properties"]["question_type"]["enum"]), set(QUESTION_TYPES))

    def test_llm_historical_overlap_is_allowed_after_fresh_candidates(self):
        client = FakeClient([A, B, D])
        with patch.object(qa, "_question_pools", return_value=([B, A], [])):
            result = qa.generate_reading_questions(
                {"title": "Book"}, {"preferred_topics": ["growth"]},
                previous_questions=[B, C, A], client=client, has_cumulative_profile=True)
        self.assertEqual([q["question"] for q in result["questions"]],
                         [q["question"] for q in (D, B, A)])
        self.assertEqual(len(client.calls), 1)

    def test_invalid_llm_label_falls_back_to_typed_rules(self):
        client = FakeClient([A, B, question(C["question"], "invalid")])
        with self.assertLogs(qa.LOGGER, level="WARNING"):
            result = qa.generate_reading_questions(
                {"title": "Book"}, {"preferred_topics": ["growth"]}, client=client,
                has_cumulative_profile=True)
        self.assertEqual(result["source"], "rule_based_fallback")
        self.assertEqual(len(client.calls), 2)
        self.assert_distinct(result["questions"])

    def test_labelled_questions_still_convert_answers_in_stored_order(self):
        result = qa.generate_reading_questions({"title": "Book"})
        questions = result["questions"]
        answers = [{"question_id": q["question_id"], "answer": f"response {i}"}
                   for i, q in enumerate(questions)]
        text = qa.qa_answers_to_review_text(questions, list(reversed(answers)))
        self.assertLess(text.index("response 0"), text.index("response 1"))
        self.assertLess(text.index("response 1"), text.index("response 2"))

    def test_all_twenty_six_combinations_have_three_purposes(self):
        for genre in (*USER_GENRES, "other"):
            for answer_type in qa.ANSWER_TYPES:
                with self.subTest(genre=genre, answer_type=answer_type):
                    result = qa.generate_reading_questions(
                        {"title": "Book", "user_genre": genre}, answer_type=answer_type)
                    self.assertEqual(len({q["question_type"] for q in result["questions"]}), 3)

    def test_fewer_available_types_still_return_three_questions(self):
        same_type = [{**q, "question_type": "aspect"} for q in (A, B, C)]
        self.assert_distinct(qa._select_questions(same_type, [], []))

    def test_balance_prefers_less_used_types_without_reusing_history(self):
        same_type = [{**q, "question_type": "aspect"} for q in (A, B, C)]
        result = qa._select_questions(same_type, [], [D])
        self.assertEqual(result[1], D)
        self.assertEqual(len({q["question_type"] for q in result}), 2)

    def test_oldest_unrelated_genre_is_not_reused(self):
        self.assertEqual(qa._select_questions([A, B], [D, B, C], [C]), [A, B, C])
        # Exhausted common pool is reused instead of historical unrelated text.
        self.assertEqual(qa._select_questions([], [D, B, C, A], [A, B, C]), [B, C, A])

    def test_profile_needs_explicit_backend_confirmation(self):
        for options in ({}, {"has_cumulative_profile": False}):
            client = FakeClient([A, B, C])
            result = qa.generate_reading_questions(
                {"title": "Book"}, {"preferred_topics": ["growth"]}, client=client, **options)
            self.assertEqual(result["source"], "rule_based")
            self.assertEqual(client.calls, [])
        client = FakeClient([A, B, C])
        result = qa.generate_reading_questions(
            {"title": "Book"}, {}, client=client, has_cumulative_profile=True)
        self.assertEqual(result["source"], "rule_based")
        self.assertEqual(client.calls, [])

    def test_similar_wording_from_another_genre_is_not_eligible(self):
        current = question("가장 흥미로웠던 과학 개념은 무엇인가요?")
        foreign = question("가장 흥미로웠던 심리 개념은 무엇인가요?")
        self.assertTrue(qa._near_duplicate(current["question"], foreign["question"]))
        result = qa._select_questions([current], [foreign], [B, C])
        self.assertNotIn(foreign, result)
        self.assertIn(current, result)

    def test_profile_confirmation_rejects_non_boolean_values(self):
        for value in (None, 0, 1, "true"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                qa.generate_reading_questions({"title": "Book"}, has_cumulative_profile=value)

    def test_same_type_llm_output_gets_diverse_common_questions(self):
        client = FakeClient([{**q, "question_type": "aspect"} for q in (A, B, C)])
        result = qa.generate_reading_questions(
            {"title": "Book"}, {"preferred_topics": ["growth"]},
            client=client, has_cumulative_profile=True)
        self.assertEqual(result["source"], "openai")
        self.assertEqual(len({q["question_type"] for q in result["questions"]}), 3)
