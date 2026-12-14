"""ReadLoop 추천 공통 입력 검증.

initial_recommendation / recommend_books / rerank_recommendations에서
추천 개수(k) 파라미터를 같은 규칙으로 검사하기 위해 사용합니다.
"""

import numbers


# 한 번에 요청할 수 있는 추천 개수 상한 (화면 노출 / LLM 비용 보호용)
MAX_TOP_K = 20


def validate_top_k(value, name="top_k", min_value=1, max_value=MAX_TOP_K):
    """추천 개수 파라미터를 검증하고 파이썬 int로 반환합니다.

    허용: 1 이상 max_value 이하의 정수 (numpy 정수 포함)
    거부: bool, 실수(9.0 포함), 문자열("9"), None, 0 이하, 상한 초과

    기존 코드와 동일하게 잘못된 입력은 ValueError로 알립니다.
    """
    # bool은 int의 하위 클래스라 True가 1로 통과하는 것을 막습니다.
    if isinstance(value, bool) or not isinstance(value, numbers.Integral):
        raise ValueError(
            f"{name}는 정수여야 합니다. "
            f"(입력값: {value!r}, 타입: {type(value).__name__})"
        )

    value = int(value)

    if value < min_value:
        raise ValueError(
            f"{name}는 {min_value} 이상이어야 합니다. (입력값: {value})"
        )

    if max_value is not None and value > max_value:
        raise ValueError(
            f"{name}는 {max_value} 이하여야 합니다. (입력값: {value})"
        )

    return value
