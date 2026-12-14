"""Offline checks for the integrated analysis launcher. No real credentials or requests."""
import json
import os
import sys
import unittest
from unittest.mock import patch

import launch
import runtime_config as config

sys.path.insert(0, str(config.ANALYSIS_ROOT))
from ai.api.app import AnalysisService
from ai.api.schemas import ProfileRequest
from ai.analysis.clients.json_client import JSONClient
from ai.analysis.schemas.config import ExperimentConfig


class OpenAIAnalysisTests(unittest.TestCase):
    def setUp(self):
        env = patch.dict(os.environ, {"OPENAI_API_KEY": "test-only",
                                    "READLOOP_USE_OPENAI": "0",
                                    "READLOOP_CONFIG": "ai/analysis/configs/openai.json"})
        env.start()
        self.addCleanup(env.stop)
        self.options = config.analysis_settings()

    def test_api_requires_key_independently_of_reranking(self):
        self.assertEqual(self.options["provider"], "chat_completions")
        os.environ["OPENAI_API_KEY"] = ""
        with self.assertRaisesRegex(RuntimeError, 'OPENAI_API_KEY'):
            config.analysis_settings()
        os.environ["READLOOP_CONFIG"] = "ai/analysis/configs/qwen3-8b.json"
        self.assertEqual(config.analysis_settings()["provider"], "ollama")

    def test_launcher_skips_ollama_and_rejects_stale_server(self):
        health = dict(provider="chat_completions", model=self.options["model"],
                      analysis_contract="2.1", analysis_revision="0276ea0")
        with patch.object(launch, "alive", side_effect=[None, health]), \
             patch.object(launch, "ensure_ollama") as local, \
             patch.object(launch, "start") as start, patch.object(launch, "wait_ready"):
            launch.ensure_analysis_server(self.options)
            local.assert_not_called()
            self.assertEqual(start.call_args.args[3]["READLOOP_CONFIG"], self.options["config"])
        with self.assertRaisesRegex(RuntimeError, "mismatch"):
            launch.check_analysis_server(dict(health, provider="ollama"), self.options)

    def test_external_request_uses_only_temporary_ids(self):
        with open(self.options["config"],encoding="utf-8-sig") as f:
            cfg = ExperimentConfig.model_validate(json.load(f))
        model = JSONClient(cfg.llm)
        req = ProfileRequest(user_id="private-user",
            reviews=[dict(review_id=f"private-id-{i}",book_id="private-book",rating=4,
                          review="별에 대한 이야기가 좋았다.") for i in range(7)],
            existing_profile=dict(user_id="private-user",summary="우주 이야기"))
        class StopBeforeNetwork(Exception):
            pass
        def inspect(system, payload, schema):
            body = model.build_body(system, payload, schema)
            self.assertIs(body["store"], False)
            self.assertNotIn("private-", json.dumps(body))
            self.assertEqual([r["review_id"] for r in payload["reviews"]],
                             [f"R{i}" for i in range(1, 8)])
            raise StopBeforeNetwork()
        with patch.object(model, "generate", side_effect=inspect), self.assertRaises(StopBeforeNetwork):
            AnalysisService(cfg,model).profile(req)
        self.assertEqual(req.reviews[0].review_id, "private-id-0")
