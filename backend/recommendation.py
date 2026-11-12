"""Bridge the supplied initial/retrieval/rerank modules without fabricating AI output."""
import json
import os
from vendor.initial_recommendation import recommend_initial_books, USER_GENRES
from vendor.recommend_books import retrieve_candidates
from vendor.rerank_recommendations import rerank_recommendations
from runtime_config import openai_enabled

ALIASES = {'에세이':'에세이·수필','인문':'인문·철학','역사':'역사·문화','경제':'경제·경영'}
def genres(values):
    return list(dict.fromkeys(ALIASES.get(v,v) for v in values if ALIASES.get(v,v) in USER_GENRES))

def preference_profile(payload):
    # Batch arrays are concrete preferences; taxonomy labels and prose are not embeddings.
    mapping={'preferred_topics':'preferred_topics','preferred_elements':'preferred_aspects','disliked_elements':'disliked_aspects'}
    result={target:list(dict.fromkeys(x for batch in payload.get('batches',[]) for x in batch.get(source,[]) if isinstance(x,str) and x.strip()))
            for target,source in mapping.items()}
    result['preferred_categories']=genres(payload.get('preferred_genres',[]))
    return result

def recommend(payload):
    profile=preference_profile(payload)
    mode=os.getenv('READLOOP_RECOMMENDER_MODE','score')
    if mode not in ('score','embedding'):
        raise ValueError('READLOOP_RECOMMENDER_MODE must be score or embedding')
    personalized=bool(profile['preferred_topics'] or profile['preferred_elements'])
    if mode=='embedding' and personalized:
        candidates=retrieve_candidates(profile,read_books=payload.get('read_books',[]),candidate_k=50,save_csv=False)
        if candidates.empty:
            return {'items':[], 'mode':'embedding'}
        ranked=rerank_recommendations(profile,candidates,final_k=9,
            use_openai=openai_enabled(),save_json=False,save_debug_input=False)
        rows=json.loads(ranked.to_json(orient='records',force_ascii=False))
        items=[{'isbn':r['isbn13'],'reason':r['recommendation_reason'],'source':r['rerank_source'],
                'score':r['retrieval_score']} for r in rows]
        return {'items':items,'mode':'embedding'}
    preferred=genres(payload.get('preferred_genres',[])) or genres(payload.get('reading_genres',[]))
    ranked=recommend_initial_books(payload.get('age_group',''),preferred,top_k=9,read_books=payload.get('read_books',[]))
    rows=json.loads(ranked.to_json(orient='records',force_ascii=False))
    items=[]
    for row in rows:
        factors=[]
        if row['user_genre'] in preferred:
            factors.append(f"관심·독서 장르인 {row['user_genre']}")
        age=payload.get('age_group','')
        if age in ('20대','30대','40대','50대') and age in row.get('age_groups',''):
            factors.append(f'{age} 대출 집계 포함')
        factors.append('제공된 데이터의 대출량·순위')
        items.append({'isbn':row['isbn13'],'reason':' · '.join(factors)+'를 기준으로 골랐어요. (점수 기반 추천)',
                      'source':'catalog_score','score':row.get('adult_loan_count',0)})
    return {'items':items,'mode':'score'}
