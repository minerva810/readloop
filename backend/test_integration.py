import copy
import os
import unittest
import io
import json
from urllib.error import HTTPError
from unittest.mock import patch
from contracts import validate_response
from recommendation import recommend, preference_profile
from worker import process_once, analyze, ServiceError

def fixture():
    request={'user_id':'test-only','reviews':[{'review_id':str(i),'book_id':'isbn','review':'문장이 아름다웠다.','rating':4} for i in range(7)],'existing_profile':None}
    analysis=dict(sentiment='positive',emotions=['Interest'],aspects=[],reader_responses=[],preferred_elements=[{'element':'아름다운 문장','evidence':'문장이 아름다웠다.'}],disliked_elements=[],preferred_themes=[],summary='테스트 요약')
    output={'user_id':'test-only','review_analyses':[{'review_id':str(i),'book_id':'isbn','analysis':copy.deepcopy(analysis)} for i in range(7)],
            'batch_summary':dict(preferred_aspects=['아름다운 문장'],disliked_aspects=[],preferred_topics=[],preferred_emotions=['Interest'],summary='테스트'),
            'profile':{'user_id':'test-only','summary':'테스트 프로필'},'metadata':{'provider':'ollama','model':'test-fixture','taxonomy_version':2}}
    return request,output
class IntegrationTests(unittest.TestCase):
    def test_analysis_errors_are_specific_without_private_response(self):
        request,_=fixture()
        for code,expected in [('MODEL_EVIDENCE_MISMATCH','원문과 다른 근거'),('MODEL_OUTPUT_INCOMPLETE','출력 한도'),('UNKNOWN','모델 출력 검증')]:
            body=json.dumps({'detail':{'code':code,'message':'private review'}}).encode()
            error=HTTPError('http://localhost',502,'invalid',{},io.BytesIO(body))
            with patch('worker.http_json',side_effect=error):
                with self.assertRaises(ServiceError) as raised: analyze(request)
            self.assertIn(expected,str(raised.exception))
            self.assertNotIn('private review',str(raised.exception))
    def test_current_contract_without_evidence(self):
        request, output = fixture()
        for row in output['review_analyses']:
            row['input_type'] = 'review'
            for item in row['analysis']['preferred_elements']:
                item.pop('evidence')
        self.assertIs(validate_response(request, output), output)
        wrong = copy.deepcopy(output)
        wrong['review_analyses'][0]['input_type'] = 'qna'
        with self.assertRaisesRegex(ValueError, 'input type mismatch'):
            validate_response(request, wrong)
        wrong = copy.deepcopy(output)
        wrong['review_analyses'][0]['analysis']['preferred_elements'][0]['evidence'] = 'invented'
        with self.assertRaises(ValueError):
            validate_response(request, wrong)

    def test_contract_and_evidence(self):
        request,out=fixture()
        self.assertIs(validate_response(request,out),out)
        for modify in [lambda o:o.update(user_id='other'),lambda o:o['review_analyses'].reverse(),
                       lambda o:o['review_analyses'][0]['analysis']['preferred_elements'][0].update(evidence='없는 문장'),
                       lambda o:o['metadata'].update(taxonomy_version=1),lambda o:o.update(window_id='legacy')]:
            wrong=copy.deepcopy(out);modify(wrong)
            with self.assertRaises(ValueError):validate_response(request,wrong)
    def test_real_catalog_score_no_api(self):
        payload=dict(age_group='20대',preferred_genres=['소설'],read_books=[],batches=[])
        with patch.dict(os.environ,{'READLOOP_RECOMMENDER_MODE':'score','READLOOP_USE_OPENAI':'0'}):
            result=recommend(payload)
            self.assertEqual(len(result['items']),9)
            self.assertEqual(len({r['isbn'] for r in result['items']}),9)
            self.assertTrue(all(r['source']=='catalog_score' for r in result['items']))
            excluded=result['items'][0]['isbn']
            payload['read_books']=[{'isbn13':excluded,'title':''}]
            self.assertNotIn(excluded,[r['isbn'] for r in recommend(payload)['items']])
            payload.update(age_group='',preferred_genres=[])
            self.assertEqual(len(recommend(payload)['items']),9)
    def test_worker_delivers_exact_response(self):
        request,out=fixture();calls=[]
        job={'id':'test-job','lease':'test-lease','kind':'analysis','input':request}
        def rpc(name,payload):
            calls.append((name,payload))
            return job if name=='readloop_claim_job' else {'accepted':True}
        with patch('worker.rpc',rpc),patch('worker.analyze',return_value=out):
            self.assertTrue(process_once(['analysis']))
        self.assertEqual(calls[-1][1]['p_output'],out)
    def test_profile_adapter(self):
        _,out=fixture()
        result=preference_profile({'batches':[out['batch_summary']],'preferred_genres':['인문']})
        self.assertEqual(result['preferred_elements'],['아름다운 문장'])
        self.assertEqual(result['preferred_categories'],['인문·철학'])
if __name__=='__main__': unittest.main()
