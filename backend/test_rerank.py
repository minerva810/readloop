"""Grounded recommendation reasons and the unchanged worker output contract."""
import json
import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch, Mock

import pandas as pd
from vendor import rerank_recommendations as rr
from worker import process_once
from vendor.recommend_books import InsufficientCandidatesError


def candidates(count=25):
    return pd.DataFrame([
        dict(candidate_rank=i, isbn13=f'test-{i}', title=f'테스트 도서 {i}',
             author='테스트 저자', category='소설',
             description='성장과 우정에 관한 이야기입니다.', retrieval_score=1-i/100)
        for i in range(1, count+1)
    ])


def selection(rank=1, **overrides):
    return dict(candidate_rank=rank, matched_preference='성장',
                book_evidence='성장과 우정', reason='성장에 대한 관심과 연결되는 이야기예요.', **overrides)


class GroundedRerankTests(unittest.TestCase):
    def test_rejects_invented_preferences_evidence_and_empty_reasons(self):
        book={'description':'성장과 우정에 관한 이야기입니다.', 'category':'소설'}
        valid=selection()
        self.assertEqual(rr.personalized_reason(valid, book, ['성장']), valid['reason'])
        for key, value in [('matched_preference','추리'),('book_evidence','없는 구절'),
                           ('book_evidence',''),('reason','')]:
            with self.subTest(key=key,value=value):
                self.assertIsNone(rr.personalized_reason({**valid,key:value},book,['성장']))
        reason=rr.personalized_reason({**valid,'reason':'우정을 다룬 이야기예요.'},book,['성장'])
        self.assertIn('‘성장’',reason)

    def test_category_evidence_only_when_description_absent(self):
        item={**selection(),'matched_preference':'소설','book_evidence':'소설'}
        self.assertIsNotNone(rr.personalized_reason(item,{'description':'','category':'한국 소설'},['소설']))
        self.assertIsNone(rr.personalized_reason(item,{'description':'우정 이야기','category':'소설'},['소설']))
        self.assertIsNone(rr.personalized_reason(selection(),{'category':'소설'},['성장']))

    def test_bad_ranks_and_unsupported_reasons_fall_back_without_duplicates(self):
        choices=[selection(2),selection(2),selection(True),selection(21),None,
                 {**selection(3),'matched_preference':'없는 취향'},
                 {**selection(4),'book_evidence':'없는 구절'}]
        with patch.object(rr,'call_openai_rerank',return_value=choices) as api:
            result=rr.rerank_recommendations({'preferred_topics':['성장']},candidates(),use_openai=True)
        self.assertEqual(len(api.call_args.args[0]['candidate_books']),20)
        self.assertEqual(result.iloc[0].candidate_rank,2)
        self.assertEqual(result.candidate_rank.nunique(),9)
        self.assertEqual((result.rerank_source=='openai').sum(),1)
        self.assertEqual((result.rerank_source=='retrieval_fallback_invalid_llm_output').sum(),8)
        self.assertEqual(list(result['rank']),list(range(1,10)))

    def test_evidence_must_be_in_description_actually_sent_to_api(self):
        frame=candidates(1)
        frame.loc[0,'description']='가'*710+'마지막 근거'
        response=[{**selection(),'book_evidence':'마지막 근거'}]
        with patch.object(rr,'call_openai_rerank',return_value=response) as api:
            result=rr.rerank_recommendations({'preferred_topics':['성장']},frame,use_openai=True)
        self.assertLessEqual(len(api.call_args.args[0]['candidate_books'][0]['description']),701)
        self.assertEqual(result.iloc[0].rerank_source,'retrieval_fallback_invalid_llm_output')

    def test_openai_schema_limits_preferences_and_excludes_identifiers(self):
        profile={'preferred_topics':['성장','성장'],'preferred_elements':['우정'],
                 'preferred_categories':['소설'],'disliked_elements':['폭력'],
                 'user_id':'private-id','email':'private@example.test','reviews':['private review']}
        data=rr.make_llm_input(profile,candidates(1),1)
        fake=Mock()
        fake.chat.completions.create.return_value=SimpleNamespace(choices=[
            SimpleNamespace(finish_reason='stop', message=SimpleNamespace(
                refusal=None,content=json.dumps({'recommendations':[selection()]})))])
        with patch.dict(os.environ,{'OPENAI_API_KEY':'test-only'}),patch('openai.OpenAI',return_value=fake):
            self.assertEqual(rr.call_openai_rerank(data,'test-model'),[selection()])
        request=fake.chat.completions.create.call_args.kwargs
        schema=request['response_format']['json_schema']
        item=schema['schema']['properties']['recommendations']['items']
        self.assertTrue(schema['strict'])
        self.assertEqual(item['properties']['matched_preference']['enum'],['우정','성장','소설'])
        self.assertEqual(set(item['required']),{'candidate_rank','matched_preference','book_evidence','reason'})
        self.assertEqual(request['max_tokens'],2400)
        self.assertNotIn('private',request['messages'][1]['content'])
        self.assertNotIn('test-only',request['messages'][1]['content'])

    def test_refusal_and_truncated_responses_are_rejected(self):
        data=rr.make_llm_input({'preferred_topics':['성장']},candidates(1),1)
        for finish,refusal,content in [('length',None,'{}'),('stop','refused','{}'),
                                       ('stop',None,None),('stop',None,'{"recommendations":{}}')]:
            fake=Mock()
            fake.chat.completions.create.return_value=SimpleNamespace(choices=[
                SimpleNamespace(finish_reason=finish,message=SimpleNamespace(refusal=refusal,content=content))])
            with self.subTest(finish=finish,refusal=refusal,content=content),patch.dict(os.environ,{'OPENAI_API_KEY':'test-only'}),patch('openai.OpenAI',return_value=fake):
                with self.assertRaises(ValueError): rr.call_openai_rerank(data,'test-model')

    def test_worker_sends_validated_reasons_in_existing_database_contract(self):
        calls=[]
        payload={'batches':[{'preferred_topics':['성장'],'preferred_aspects':[],
                            'disliked_aspects':[]}],'preferred_genres':['소설'],'read_books':[]}
        def rpc(name,payload):
            calls.append((name,payload))
            return {'id':'test-job','lease':'test-lease','kind':'recommendation','input':input_payload} if name=='readloop_claim_job' else {'accepted':True}
        input_payload=payload
        with patch('worker.load_environment'),patch.dict(os.environ,{
            'READLOOP_RECOMMENDER_MODE':'embedding','READLOOP_USE_OPENAI':'1','OPENAI_API_KEY':'test-only'}),patch('worker.rpc',side_effect=rpc),patch('recommendation.retrieve_candidates',return_value=candidates()),patch.object(rr,'call_openai_rerank',return_value=[selection(i) for i in range(1,10)]):
            self.assertTrue(process_once(['recommendation']))
        output=calls[-1][1]['p_output']
        self.assertEqual(output['mode'],'embedding')
        self.assertEqual(len(output['items']),9)
        for item in output['items']:
            self.assertEqual(set(item),{'isbn','reason','source','score'})
            self.assertEqual(item['source'],'openai')
            self.assertEqual(item['reason'],selection()['reason'])

    def test_below_threshold_candidates_never_reach_openai_or_fill_results(self):
        frame = candidates(3).assign(positive_similarity=[0.29, 0.45, 0.30])
        with patch.object(rr, 'call_openai_rerank', return_value=[selection(1), selection(2)]) as api:
            result = rr.rerank_recommendations({'preferred_topics': ['성장']}, frame,
                                               use_openai=True, min_similarity=0.30)
        self.assertEqual([book['candidate_rank'] for book in api.call_args.args[0]['candidate_books']], [2, 3])
        self.assertEqual(result.candidate_rank.tolist(), [2, 3])
        self.assertEqual(result.rerank_source.tolist(), ['openai', 'retrieval_fallback_invalid_llm_output'])

    def test_no_eligible_books_keeps_saved_recommendations(self):
        job = {'id': 'test-job', 'lease': 'test-lease', 'kind': 'recommendation',
               'input': {'batches': [{'preferred_topics': ['성장']}]}}
        with patch('worker.load_environment'), patch.dict(os.environ, {
            'READLOOP_RECOMMENDER_MODE': 'embedding', 'READLOOP_USE_OPENAI': '0'
        }), patch('worker.rpc', side_effect=[job, {'accepted': True}]) as rpc, patch(
            'recommendation.retrieve_candidates', side_effect=InsufficientCandidatesError('No matches')
        ):
            self.assertTrue(process_once(['recommendation']))
        finish = rpc.call_args_list[-1].args
        self.assertEqual(finish[0], 'readloop_finish_job')
        self.assertIn('충분히 비슷한 새 책', finish[1]['p_error'])
        self.assertNotIn('p_output', finish[1])

    def test_saved_metadata_uses_current_model_setting(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).parent) as directory:
            output=Path(directory)/'result.json'
            with patch.object(rr,'DEFAULT_OUTPUT_JSON',output),patch.object(rr,'call_openai_rerank',return_value=[selection()]),patch.dict(os.environ,{'OPENAI_RERANK_MODEL':'current-model'}):
                rr.rerank_recommendations({'preferred_topics':['성장']},candidates(1),use_openai=True,save_json=True)
            self.assertEqual(json.loads(output.read_text(encoding='utf-8'))['model'],'current-model')


if __name__=='__main__': unittest.main()
