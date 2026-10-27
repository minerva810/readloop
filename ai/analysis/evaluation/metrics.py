"""Metric primitives; undefined divisions are represented by JSON null."""


def ratio(numerator, denominator):
    return numerator / denominator if denominator else None


def counts(tp, fp, fn):
    return dict(tp=tp, fp=fp, fn=fn, support=tp + fn,
                precision=ratio(tp, tp + fp), recall=ratio(tp, tp + fn),
                f1=ratio(2 * tp, 2 * tp + fp + fn))


def labels(gold, predicted):
    gold, predicted = set(gold), set(predicted)
    return len(gold & predicted), len(predicted - gold), len(gold - predicted)
