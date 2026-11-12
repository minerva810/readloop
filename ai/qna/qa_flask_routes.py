
"""ReadLoop 문답형 독후감 Flask API."""

from uuid import uuid4

from flask import (
    Blueprint,
    current_app,
    jsonify,
    request,
    session,
)

from .qa_question_generator import (
    QuestionGenerationError,
    generate_reading_questions,
    qa_answers_to_review_text,
    ANSWER_TYPES,
)


def create_qa_blueprint(
    get_context,
    save_questions,
    get_questions,
    save_review,
):
    """
    Backend DB 연결 함수 계약

    get_context(user_id, book_id)
        -> {
            "book": {...},
            "preference_profile": dict 또는 None,
            "has_cumulative_profile": bool,
            "previous_questions": [...]
        }

    save_questions(
        user_id, book_id, question_set_id, questions
    )

    get_questions(
        user_id, book_id, question_set_id
    )
        -> 저장된 질문 리스트

    save_review(
        user_id, book_id, question_set_id,
        answers, review_text
    )
        -> review_id
    """

    bp = Blueprint(
        "readloop_qa",
        __name__,
        url_prefix="/api/qa"
    )

    def get_user_id():
        return session.get("user_id")

    def get_book_id(data):
        value = data.get("book_id")

        if (
            isinstance(value, bool)
            or not isinstance(value, (str, int))
        ):
            return None

        return str(value).strip()[:100] or None

    # ========================================================
    # 1. 질문 생성
    # POST /api/qa/questions
    # ========================================================

    @bp.post("/questions")
    def generate_questions():

        uid = get_user_id()

        if uid is None:
            return jsonify({
                "error": "로그인이 필요합니다."
            }), 401

        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({
                "error": "JSON 요청이 필요합니다."
            }), 400

        book_id = get_book_id(data)
        answer_type = data.get("answer_type")

        if not book_id:
            return jsonify({
                "error": "book_id가 필요합니다."
            }), 400

        if (
            not isinstance(answer_type, str)
            or answer_type not in ANSWER_TYPES
        ):
            return jsonify({
                "error": (
                    "answer_type은 short 또는 "
                    "descriptive여야 합니다."
                )
            }), 400

        try:
            # 실제 DB에서 도서·프로필·이전 질문 조회
            context = get_context(
                uid,
                book_id
            )

            if (
                not isinstance(context, dict)
                or not context.get("book")
            ):
                return jsonify({
                    "error": "도서 정보를 찾지 못했습니다."
                }), 404

            result = generate_reading_questions(
                book=context["book"],

                preference_profile=context.get(
                    "preference_profile"
                ),

                previous_questions=context.get(
                    "previous_questions", []
                ),

                answer_type=answer_type,

                has_cumulative_profile=context.get(
                    "has_cumulative_profile",
                    False
                ),
            )

            question_set_id = str(uuid4())

            # answer_type이 포함된 질문 원본 저장
            save_questions(
                uid,
                book_id,
                question_set_id,
                result["questions"]
            )

            return jsonify({
                "question_set_id": question_set_id,
                "book_id": book_id,
                "answer_type": result["answer_type"],
                "questions": result["questions"],
                "source": result["source"],
            }), 200

        except QuestionGenerationError:

            current_app.logger.exception(
                "ReadLoop 질문 생성 실패"
            )

            return jsonify({
                "error": (
                    "질문 생성에 실패했습니다. "
                    "다시 시도해 주세요."
                )
            }), 503

    # ========================================================
    # 2. Q&A 답변 저장
    # POST /api/qa/reviews
    # ========================================================

    @bp.post("/reviews")
    def save_answers():

        uid = get_user_id()

        if uid is None:
            return jsonify({
                "error": "로그인이 필요합니다."
            }), 401

        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({
                "error": "JSON 요청이 필요합니다."
            }), 400

        book_id = get_book_id(data)

        question_set_id = data.get(
            "question_set_id"
        )

        if (
            not book_id
            or not isinstance(
                question_set_id, str
            )
            or not question_set_id.strip()
        ):
            return jsonify({
                "error": (
                    "book_id와 question_set_id가 "
                    "필요합니다."
                )
            }), 400

        # 클라이언트가 전달한 질문 대신
        # 서버 DB에 저장된 질문 원본 사용
        questions = get_questions(
            uid,
            book_id,
            question_set_id
        )

        if not questions:
            return jsonify({
                "error": "저장된 질문을 찾을 수 없습니다."
            }), 404

        try:
            review_text = qa_answers_to_review_text(
                questions,
                data.get("answers")
            )

        except (TypeError, ValueError) as exc:
            return jsonify({
                "error": str(exc)
            }), 400

        review_id = save_review(
            uid,
            book_id,
            question_set_id,
            data["answers"],
            review_text
        )

        answer_type = questions[0].get(
            "answer_type",
            "descriptive"
        )

        return jsonify({
            "review_id": review_id,
            "review_type": "qa",
            "answer_type": answer_type,
            "status": "saved",
        }), 201

    return bp