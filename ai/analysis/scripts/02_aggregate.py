from ..analyzer import PROMPTS
from ..schemas.output_schema import PreferenceProfile


def aggregate(window, reviews, client, language):
    if [r.review_id for r in reviews] != [r.review_id for r in window.reviews]:
        raise ValueError("Aggregation requires all seven reviews in input order")
    system = (PROMPTS / f"aggregate_{language}.txt").read_text(encoding="utf-8")
    payload = {"reviews": [
        {"review_id": source.review_id, "review": source.review, "analysis": analysis.model_dump(mode="json")}
        for source, analysis in zip(window.reviews, reviews)
    ]}
    return client.generate(system, payload, PreferenceProfile)
