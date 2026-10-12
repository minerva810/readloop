"""Run from the repository root: python -m uvicorn ai.api.app:app."""
import logging
import os
from pathlib import Path
from threading import BoundedSemaphore
from urllib.error import URLError

from fastapi import Depends, FastAPI, HTTPException

from ai.analysis.analyzer import LLMAnalyzer, PROMPTS
from ai.analysis.clients.json_client import JSONClient
from ai.analysis.config import ExperimentConfig
from ai.analysis.schemas.output_schema import NaturalLanguageProfile
from .schemas import (AnalyzeRequest, AnalyzeResponse, AnalyzedReview, ModelInfo,
                      ProfileRequest, ProfileResponse, WindowInference)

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
        language = self.config.prompt_language
        system = self.analyzer.system + "\n\n" + (
            "Analyze the complete window of seven reviews together in ONE response. "
            "The review-level instructions above apply separately to each review. "
            "Return review_analyses in input order, each with its exact review_id and analysis. "
            "Copy evidence only from that review, never from another review in the window. "
            "Also return batch_summary using all seven reviews and profile using that summary "
            "and existing_profile. These are fields of the same response, not separate responses.\n"
            "Rules for batch_summary:\n"
        ) + (PROMPTS / f"batch_{language}.txt").read_text(encoding="utf-8")
        system += "\nRules for profile:\n" + (PROMPTS / f"profile_{language}.txt").read_text(encoding="utf-8")
        system += "\nThe final output MUST match the complete window JSON Schema."
        payload = {"reviews": [review.model_dump(mode="json") for review in request.reviews],
                   "existing_profile": request.existing_profile.summary if request.existing_profile else None}
        # One window = exactly one model call. Invalid output fails without regeneration.
        result = self.client.generate(system, payload, WindowInference)
        if [row.review_id for row in result.review_analyses] != [row.review_id for row in request.reviews]:
            raise ValueError("Window output review IDs must match input order exactly")
        results = []
        for source, row in zip(request.reviews, result.review_analyses):
            LLMAnalyzer.validate_result(row.analysis, source.review)
            results.append(AnalyzedReview(review_id=source.review_id, book_id=source.book_id,
                                          analysis=row.analysis))
        profile = NaturalLanguageProfile(user_id=request.user_id, summary=result.profile.summary)
        return ProfileResponse(user_id=request.user_id, review_analyses=results,
                               batch_summary=result.batch_summary, profile=profile, metadata=self.metadata)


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
