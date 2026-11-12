"""Regression coverage for stale settings and silent recommendation fallback."""
import json
import os
import socket
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import pandas as pd
import runtime_config as config
import worker
from recommendation import recommend
from vendor.rerank_recommendations import rerank_recommendations


def candidates():
    return pd.DataFrame([dict(candidate_rank=i, isbn13=f'test-{i}', title=f'Test {i}',
        author='Test', category='소설', description='성장과 관계를 돌아보는 Test description', retrieval_score=1-i/100)
        for i in range(1, 11)])


class RuntimeTests(unittest.TestCase):
    def test_file_overrides_inherited_settings_and_updates_before_claim(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as directory, patch.object(config, 'ROOT', Path(directory)), patch.dict(os.environ):
            path=Path(directory)/'.env'
            os.environ['READLOOP_USE_OPENAI']='0'
            path.write_text('READLOOP_USE_OPENAI=1\nOPENAI_API_KEY=test-only\nREADLOOP_RECOMMENDER_MODE=embedding\n', encoding='utf-8')
            def claim(*args):
                self.assertTrue(config.openai_enabled())
                return None
            with patch('worker.rpc', side_effect=claim):
                self.assertFalse(worker.process_once(['recommendation']))
            path.write_text('READLOOP_USE_OPENAI=0\n', encoding='utf-8')
            config.load_environment()
            self.assertFalse(config.openai_enabled())

    def test_missing_key_and_invalid_flags_fail_before_claim(self):
        with patch.dict(os.environ, {'READLOOP_USE_OPENAI':'1','OPENAI_API_KEY':''}):
            with self.assertRaisesRegex(RuntimeError, 'missing'): config.settings()
        with patch.dict(os.environ, {'READLOOP_USE_OPENAI':'typo'}):
            with self.assertRaises(RuntimeError): config.settings()

    def test_duplicate_process_rejected_and_lock_released(self):
        probe=socket.socket()
        probe.bind(('127.0.0.1',0))
        port=probe.getsockname()[1]
        probe.close()
        script=f'from runtime_config import single_instance\nwith single_instance({port}, "test"): pass'
        with config.single_instance(port,'test'):
            result=subprocess.run([sys.executable,'-c',script],cwd=Path(__file__).parent,capture_output=True)
            self.assertNotEqual(result.returncode,0)
            self.assertIn(b'already running',result.stderr)
        with config.single_instance(port,'test'): pass

    def test_real_adapter_uses_dynamic_model_and_preserves_reasons(self):
        selected=[{'candidate_rank':i,'matched_preference':'성장','book_evidence':'성장과 관계','reason':f'성장에 대한 관심을 반영한 추천 {i}'} for i in range(1,10)]
        payload={'batches':[{'preferred_topics':['성장'],'preferred_aspects':['따뜻한 문체'],'disliked_aspects':['느린 전개']}], 'preferred_genres':['소설']}
        with patch.dict(os.environ, {'READLOOP_RECOMMENDER_MODE':'embedding','READLOOP_USE_OPENAI':'true','OPENAI_RERANK_MODEL':'test-model'}), patch('recommendation.retrieve_candidates',return_value=candidates()), patch('vendor.rerank_recommendations.call_openai_rerank',return_value=selected) as api:
            result=recommend(payload)
        self.assertEqual(api.call_args.args[1],'test-model')
        self.assertEqual(api.call_args.args[0]['user_profile']['preferred_elements'],['따뜻한 문체'])
        self.assertEqual(len(result['items']),9)
        self.assertTrue(all(item['source']=='openai' for item in result['items']))
        self.assertEqual(result['items'][0]['reason'],selected[0]['reason'])

    def test_fallback_explains_disabled_error_and_partial_output(self):
        with patch('vendor.rerank_recommendations.call_openai_rerank') as api:
            disabled=rerank_recommendations({},candidates(),use_openai=False)
            api.assert_not_called()
        self.assertEqual(set(disabled.rerank_source),{'retrieval_fallback_no_api'})
        self.assertIn('독서 취향',disabled.iloc[0].recommendation_reason)
        with patch('vendor.rerank_recommendations.call_openai_rerank',side_effect=RuntimeError('private token and text')):
            with self.assertWarns(UserWarning) as warning:
                failed=rerank_recommendations({},candidates(),use_openai=True)
        self.assertNotIn('private',str(warning.warning))
        self.assertEqual(set(failed.rerank_source),{'retrieval_fallback_api_error'})
        with patch('vendor.rerank_recommendations.call_openai_rerank',return_value=[{'candidate_rank':1,'matched_preference':'성장','book_evidence':'성장과 관계','reason':'성장 이야기'},{'candidate_rank':1,'reason':'duplicate'},{'candidate_rank':99,'reason':'unknown'}]):
            partial=rerank_recommendations({'preferred_topics':['성장']},candidates(),use_openai=True)
        self.assertEqual(partial.candidate_rank.nunique(),9)
        self.assertEqual((partial.rerank_source=='openai').sum(),1)
        self.assertEqual((partial.rerank_source=='retrieval_fallback_invalid_llm_output').sum(),8)


if __name__=='__main__': unittest.main()
