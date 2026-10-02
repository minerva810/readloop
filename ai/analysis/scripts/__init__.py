"""Stable imports for numbered processing modules; load only on first use."""
from importlib import import_module

_EXPORTS = {
    "AnalysisPipeline": ("01_analysis", "AnalysisPipeline"),
    "error_detail": ("01_analysis", "error_detail"),
    "aggregate": ("02_aggregate", "aggregate"),
    "score_reviews": ("03_metrics", "score_reviews"),
    "compare": ("04_evaluate", "compare"),
    "evaluate": ("04_evaluate", "evaluate"),
    "evaluation_main": ("04_evaluate", "main"),
}
__all__ = list(_EXPORTS)


def __getattr__(name):
    if name not in _EXPORTS:
        raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
    module_name, attribute = _EXPORTS[name]
    value = getattr(import_module(f".{module_name}", __name__), attribute)
    globals()[name] = value
    return value
