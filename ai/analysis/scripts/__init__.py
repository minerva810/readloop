"""Command entry points, with lazy compatibility exports."""
from importlib import import_module

_EXPORTS = {
    "AnalysisPipeline": ("ai.analysis.core.pipeline", "AnalysisPipeline"),
    "error_detail": ("ai.analysis.core.pipeline", "error_detail"),
    "aggregate": ("ai.analysis.scripts.profile_summary", "aggregate"),
    "score_reviews": ("ai.analysis.scripts.evaluate", "score_reviews"),
    "compare": ("ai.analysis.scripts.evaluate", "compare"),
    "evaluate": ("ai.analysis.scripts.evaluate", "evaluate"),
    "evaluation_main": ("ai.analysis.scripts.evaluate", "main"),
}
__all__ = list(_EXPORTS)


def __getattr__(name):
    if name not in _EXPORTS:
        raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
    module, attribute = _EXPORTS[name]
    value = getattr(import_module(module), attribute)
    globals()[name] = value
    return value
