"""Exact-match metrics; no fuzzy aspect matching or LLM judge."""
from ..schemas.output_schema import get_schemas


def prf(tp, fp, fn):
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * tp / (2 * tp + fp + fn) if 2 * tp + fp + fn else 0.0
    return {"precision": precision, "recall": recall, "f1": f1}


def multilabel(gold, predicted, labels):
    per_label = {}
    total = [0, 0, 0]
    for label in labels:
        counts = [sum(label in g and label in p for g, p in zip(gold, predicted)),
                  sum(label not in g and label in p for g, p in zip(gold, predicted)),
                  sum(label in g and label not in p for g, p in zip(gold, predicted))]
        per_label[label] = {**prf(*counts), "support": counts[0] + counts[2]}
        total = [a + b for a, b in zip(total, counts)]
    return {"micro": prf(*total), "macro_f1": sum(x["f1"] for x in per_label.values()) / len(labels),
            "per_label": per_label}


def score_reviews(gold, predicted, version=1):
    taxonomy = get_schemas(version).taxonomy
    Sentiment, Emotion, ReaderResponse = taxonomy.Sentiment, taxonomy.Emotion, taxonomy.ReaderResponse
    if not gold or len(gold) != len(predicted):
        raise ValueError("Need equal, non-empty aligned review lists")
    result = {
        "reviews": len(gold),
        "sentiment": multilabel([{r.sentiment} for r in gold], [{r.sentiment} for r in predicted], list(Sentiment)),
        "emotion": multilabel([set(r.emotions) for r in gold], [set(r.emotions) for r in predicted], list(Emotion)),
        "reader_response": multilabel([{x.category for x in r.reader_responses} for r in gold],
                                      [{x.category for x in r.reader_responses} for r in predicted], list(ReaderResponse)),
    }
    result["sentiment"]["accuracy"] = sum(g.sentiment == p.sentiment for g, p in zip(gold, predicted)) / len(gold)
    result["emotion"]["exact_match"] = sum(set(g.emotions) == set(p.emotions) for g, p in zip(gold, predicted)) / len(gold)
    for name, fields in (("aspect_target", ("category", "target")),
                         ("aspect_sentiment", ("category", "target", "sentiment")),
                         ("aspect_evidence", ("category", "target", "sentiment", "evidence"))):
        totals = [0, 0, 0]
        for g, p in zip(gold, predicted):
            gs = {tuple(getattr(a, field) for field in fields) for a in g.aspects}
            ps = {tuple(getattr(a, field) for field in fields) for a in p.aspects}
            totals = [a + b for a, b in zip(totals, (len(gs & ps), len(ps - gs), len(gs - ps)))]
        result[name] = prf(*totals)
    totals = [0, 0, 0]
    for g, p in zip(gold, predicted):
        gs = {(r.category, r.evidence) for r in g.reader_responses}
        ps = {(r.category, r.evidence) for r in p.reader_responses}
        totals = [a + b for a, b in zip(totals, (len(gs & ps), len(ps - gs), len(gs - ps)))]
    result["reader_response_evidence"] = prf(*totals)
    return result
