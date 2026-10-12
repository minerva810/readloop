"""Run from the repository root: python -m uvicorn ai.api.app:app."""
import logging
import os
from pathlib import Path
from threading import BoundedSemaphore
from urllib.error import URLError

from fastapi import Depends, FastAPI, HTTPException

from ai.analysis.analyzer import LLMAnalyzer
from ai.analysis.clients.json_client import JSONClient
from ai.analysis.config import ExperimentConfig
from ai.analysis.profile_summary import update_profile
from ai.analysis.schemas.output_schema import ProfileUpdateInput
from ai.analysis.scripts import aggregate
from .schemas import (AnalyzeRequest, AnalyzeResponse, AnalyzedReview, ModelInfo,
                      ProfileRequest, ProfileResponse, schemas)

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
        return ModelInfo(model=self.config.llm.model)

    def analyze(self, review):
        return AnalyzedReview(review_id=review.review_id, book_id=review.book_id,
                              analysis=self.analyzer.analyze(review.review, review.rating))

    def profile(self, request):
        results = [self.analyze(review) for review in request.reviews]
        analyses = [schemas.ReviewAnalysis(review_id=row.review_id,
                                          **row.analysis.model_dump()) for row in results]
        summary = aggregate(request, analyses, self.client, self.config.prompt_language,
                            schema=schemas.BatchSummary, prompt_name="batch",
                            max_retries=self.config.max_retries)
        profile = update_profile(ProfileUpdateInput(user_id=request.user_id,
                                 existing_profile=request.existing_profile, batch_summary=summary),
                                 self.client, self.config.prompt_language, self.config.max_retries)
        return ProfileResponse(user_id=request.user_id, review_analyses=results,
                               batch_summary=summary, profile=profile, metadata=self.metadata)


def create_app(config=None, client_factory=JSONClient):
    if config is None:
        path = Path(os.environ.get("READLOOP_CONFIG", str(DEFAULT_CONFIG)))
        config = ExperimentConfig.model_validate_json(path.read_text(encoding="utf-8-sig"))
        overrides = {}
        if endpoint := os.environ.get("READLOOP_OLLAMA_ENDPOINT"):
            overrides["endpoint"] = endpoint
        if timeout := os.environ.get("READLOOP_LLM_TIMEOUT_SECONDS"):
            overrides["timeout_seconds"] = float(timeout)
        config = ExperimentConfig.model_validate({**config.model_dump(),
                    "llm": {**config.llm.model_dump(), **overrides}})
    if config.llm.provider != "ollama" or config.version != 2:
        raise ValueError("The REST API requires Ollama and taxonomy version 2")
    app = FastAPI(title="ReadLoop AI API", version="1.0.0")
    gate = BoundedSemaphore(1)

    def service():
        if not gate.acquire(blocking=False):
            raise HTTPException(503, detail={"code": "MODEL_BUSY", "message": "Retry later"},
                                headers={"Retry-After": "5"})
        try:
            yield AnalysisService(config, client_factory(config.llm))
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
        # Liveness only: no inference and no assertion of Ollama availability.
        return {"status": "ok", "model": config.llm.model}

    @app.post("/v1/reviews/analyze", response_model=AnalyzeResponse)
    def analyze(request: AnalyzeRequest, worker: AnalysisService = Depends(service)):
        result = worker.analyze(request)
        return AnalyzeResponse(user_id=request.user_id, **result.model_dump(), metadata=worker.metadata)

    @app.post("/v1/profiles/generate", response_model=ProfileResponse)
    def profile(request: ProfileRequest, worker: AnalysisService = Depends(service)):
        return worker.profile(request)

    return app


app = create_app()
