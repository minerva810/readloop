"""Metric primitives; undefined divisions are represented by JSON null."""

from collections import Counter


def ratio(numerator, denominator):
    return numerator / denominator if denominator else None


def counts(tp, fp, fn):
    return dict(tp=tp, fp=fp, fn=fn, support=tp + fn,
                precision=ratio(tp, tp + fp), recall=ratio(tp, tp + fn),
                f1=ratio(2 * tp, 2 * tp + fp + fn))


def labels(gold, predicted):
    gold, predicted = set(gold), set(predicted)
    return len(gold & predicted), len(predicted - gold), len(gold - predicted)


def multiset_labels(gold, predicted):
    gold, predicted = Counter(gold), Counter(predicted)
    return (sum((gold & predicted).values()), sum((predicted - gold).values()),
            sum((gold - predicted).values()))


def macro_f1(per_class):
    """Keep undefined classes visible rather than silently dropping them."""
    values = [item["f1"] for item in per_class.values()]
    return sum(values) / len(values) if values and all(v is not None for v in values) else None
