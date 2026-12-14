import json
from pathlib import Path
from ai.analysis.schemas.input_schema import AnalysisInput


def read_jsonl(path):
    rows = []
    for number, line in enumerate(Path(path).read_text(encoding="utf-8-sig").splitlines(), 1):
        if not line.strip():
            continue
        try:
            rows.append(json.loads(line))
        except json.JSONDecodeError as exc:
            raise ValueError(f"{path}:{number}: invalid JSONL: {exc.msg}") from exc
    if not rows:
        raise ValueError(f"{path}: no records")
    return rows


def load_windows(path):
    windows = [AnalysisInput.model_validate(row) for row in read_jsonl(path)]
    keys, reviews = set(), set()
    for window in windows:
        key = (window.user_id, window.window_id)
        if key in keys:
            raise ValueError(f"Duplicate window: {key}")
        keys.add(key)
        for review in window.reviews:
            review_key = (window.user_id, review.review_id)
            if review_key in reviews:
                raise ValueError(f"Review reused across windows: {review_key}")
            reviews.add(review_key)
    return windows


def load_reviews(path):
    """Load standalone review/text JSONL. Rating is never a sentiment gold label."""
    from ai.analysis.schemas.input_schema import DatasetReview
    reviews, seen = [], set()
    for number, row in enumerate(read_jsonl(path), 1):
        if not isinstance(row, dict):
            raise ValueError(f"Review row {number} must be an object")
        body = row.get("review", row.get("text"))
        if body is None and row.get("input_type", "review") == "review":
            raise ValueError(f"Review row {number} needs review or text")
        item = DatasetReview(review_id=row.get("review_id", f"row-{number:06d}"), review=body,
                             rating=row.get("rating"), input_type=row.get("input_type", "review"),
                             qna=row.get("qna"))
        if item.review_id in seen:
            raise ValueError(f"Duplicate review_id: {item.review_id}")
        seen.add(item.review_id)
        reviews.append(item)
    return reviews
