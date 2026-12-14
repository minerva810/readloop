"""Run from the repository root: python -m uvicorn ai.api.app:app."""
import logging
import os
from pathlib import Path
from threading import BoundedSemaphore
from urllib.error import URLError

from fastapi import Depends, FastAPI, HTTPException

from ai.analysis.core.analyzer import LLMAnalyzer
from ai.analysis.clients.json_client import JSONClient, ModelHTTPError
from ai.analysis.schemas.config import ExperimentConfig
from ai.analysis.schemas.output_schema import NaturalLanguageProfile
from ai.analysis.core.analyzer import WindowAnalyzer
from .schemas import (AnalyzeRequest, AnalyzeResponse, AnalyzedReview, ModelInfo,
                      ProfileRequest, ProfileResponse)

logger = logging.getLogger(__name__)
DEFAULT_CONFIG = Path(__file__).resolve().parents[1] / "analysis/configs/qwen3-8b.json"


class AnalysisService:
    def __init__(self, config, client):
        self.config = config
        self.client = client
        self.analyzer = LLMAnalyzer(client, language=config.prompt_language, version=2,
                                    input_policy="review_rating", batch_analysis=True,
                                    max_retries=config.max_retries)

    @property
    def metadata(self):
        return ModelInfo(provider=self.config.llm.provider, model=self.config.llm.model)

    def analyze(self, review):
        return AnalyzedReview(review_id=review.review_id, book_id=review.book_id,
                              input_type=review.input_type,
                              analysis=self.analyzer.analyze(review.review, review.rating,
                                                             input_type=review.input_type, qna=review.qna))

    def profile(self, request):
        worker = WindowAnalyzer(self.client, self.config.prompt_language, version=2,
                                input_policy="review_rating", max_retries=self.config.max_retries)
        # Only request-local IDs reach the external model. WindowAnalyzer validates
        # the returned IDs and their order before we restore the real IDs below.
        reviews = request.reviews
        if self.config.llm.provider == "chat_completions":
            reviews = [r.model_copy(update={"review_id": f"R{i}", "book_id": None})
                       for i, r in enumerate(reviews, 1)]
        result = worker.analyze(request.user_id, reviews, request.existing_profile)
        results = []
        for source, row in zip(request.reviews, result.review_analyses):
            results.append(AnalyzedReview(review_id=source.review_id, book_id=source.book_id,
                                          input_type=source.input_type,
                                          analysis=row.analysis))
        profile = NaturalLanguageProfile(user_id=request.user_id, summary=result.profile.summary)
        return ProfileResponse(user_id=request.user_id, review_analyses=results,
                               batch_summary=result.batch_summary, profile=profile, metadata=self.metadata)


def create_app(config=None, client_factory=JSONClient):
    if config is None:
        path = Path(os.environ.get("READLOOP_CONFIG", str(DEFAULT_CONFIG)))
        config = ExperimentConfig.model_validate_json(path.read_text(encoding="utf-8-sig"))
        overrides = {}
        if config.llm.provider == "ollama":
            if endpoint := os.environ.get("READLOOP_OLLAMA_ENDPOINT"):
                overrides["endpoint"] = endpoint
        if timeout := os.environ.get("READLOOP_LLM_TIMEOUT_SECONDS"):
            overrides["timeout_seconds"] = float(timeout)
        config = ExperimentConfig.model_validate({**config.model_dump(),
                    "llm": {**config.llm.model_dump(), **overrides}})
    if config.version != 2:
        raise ValueError("The REST API requires taxonomy version 2")
    app = FastAPI(title="ReadLoop AI API", version="1.0.0")
    gate = BoundedSemaphore(1)

    def service():
        if not gate.acquire(blocking=False):
            raise HTTPException(503, detail={"code": "MODEL_BUSY", "message": "Retry later"},
                                headers={"Retry-After": "5"})
        try:
            yield AnalysisService(config, client_factory(config.llm))
        except ModelHTTPError as exc:
            code = {401: "MODEL_AUTH", 403: "MODEL_ACCESS", 404: "MODEL_ACCESS",
                    429: "MODEL_LIMIT"}.get(exc.status, "MODEL_PROVIDER_ERROR")
            raise HTTPException(502, detail={"code": code, "message": "Model request failed"}) from None
        except TimeoutError:
            raise HTTPException(504, detail={"code": "MODEL_TIMEOUT", "message": "Model request timed out"}) from None
        except URLError as exc:
            status = 504 if isinstance(exc.reason, TimeoutError) else 503
            code = "MODEL_TIMEOUT" if status == 504 else "MODEL_UNAVAILABLE"
            raise HTTPException(status, detail={"code": code, "message": "Cannot reach model server"}) from None
        except OSError:
            raise HTTPException(503, detail={"code": "MODEL_UNAVAILABLE",
                                           "message": "Model connection failed"}) from None
        except (ValueError, RuntimeError, KeyError, TypeError) as exc:
            logger.warning("Model inference failed: %s", type(exc).__name__)
            raise HTTPException(502, detail={"code": "MODEL_INVALID_RESPONSE",
                                           "message": "Model inference failed; no result saved"}) from None
        finally:
            gate.release()

    @app.get("/health")
    def health():
        # Liveness only: no inference and no assertion of provider availability.
        return {"status": "ok", "provider": config.llm.provider, "model": config.llm.model, "analysis_contract": "2.1", "analysis_revision": "0276ea0"}

    @app.post("/v1/reviews/analyze", response_model=AnalyzeResponse)
    def analyze(request: AnalyzeRequest, worker: AnalysisService = Depends(service)):
        result = worker.analyze(request)
        return AnalyzeResponse(user_id=request.user_id, **result.model_dump(), metadata=worker.metadata)

    @app.post("/v1/profiles/generate", response_model=ProfileResponse)
    def profile(request: ProfileRequest, worker: AnalysisService = Depends(service)):
        return worker.profile(request)

    return app


app = create_app()
